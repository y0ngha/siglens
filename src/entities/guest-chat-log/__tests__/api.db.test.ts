import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { GUEST_CHAT_LOG_RETENTION_SECONDS } from '@/shared/config/guestChatLog';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_SECOND } from '@/shared/config/time';
import * as schema from '@/shared/db/schema';
import { readMigrationStatements } from '@/shared/test-utils/readMigrationStatements';
import { describeTarget } from '../../../../db/scripts/lib/dbTarget';
import { DrizzleGuestChatLogRepository } from '../api';
import type { NewGuestChatTurn } from '../model';

vi.mock('server-only', () => ({}));

/**
 * 비회원 대화 기록의 SQL(이어 붙는 seq, 보존 경계, 기간 집계)을 진짜 Postgres에서 본다(TESTING.md#TE-55).
 * 모킹된 DB로는 `max(seq)` 이어 붙이기, `created_at < cutoff` 경계, jsonb 꺼내기 집계가 맞는지 보이지 않는다.
 * `TEST_DATABASE_URL`이 없으면 건너뛴다. 접속 대상이 로컬이 아니면 거부하고, 임시 스키마에 실제 마이그레이션
 * (`0074_guest_chat_turns.sql`)을 적용한 뒤 끝나면 스키마를 지운다.
 */
const URL = process.env.TEST_DATABASE_URL;
const SCHEMA = `guest_chat_log_test_${process.pid}`;

const row = (
    role: NewGuestChatTurn['role'],
    content: string,
    overrides: Partial<NewGuestChatTurn> = {}
): NewGuestChatTurn => ({
    role,
    content,
    toolCalls: null,
    toolResultSummary: null,
    model: null,
    usage: null,
    status: 'complete',
    locale: 'ko',
    ...overrides,
});

const toolRow = (name: string, status: 'ok' | 'error'): NewGuestChatTurn =>
    row('tool', '', {
        toolResultSummary: {
            name,
            status,
            ms: 5,
            summary: `${name} ${status}`,
        },
    });

describe.skipIf(!URL)(
    '비회원 대화 기록 저장소가 진짜 Postgres에서 동작한다',
    () => {
        const admin = postgres(URL as string, { max: 1 });
        const client = postgres(URL as string, {
            max: 4,
            connection: { search_path: SCHEMA },
        });
        const repo = new DrizzleGuestChatLogRepository(
            drizzle(client, { schema })
        );

        const seqsOf = async (key: string): Promise<number[]> =>
            (
                await client<{ seq: number }[]>`
                SELECT seq FROM guest_chat_turns
                WHERE conversation_key = ${key} ORDER BY seq`
            ).map(r => r.seq);

        const ageRowsOf = async (key: string, ageMs: number): Promise<void> => {
            await client`UPDATE guest_chat_turns
            SET created_at = now() - make_interval(secs => ${ageMs / 1000})
            WHERE conversation_key = ${key}`;
        };

        beforeAll(async () => {
            const target = describeTarget(URL as string);
            if (!target.isLocal || target.viaTunnel) {
                throw new Error(
                    `refusing to run against a non-local database: ${target.host}`
                );
            }
            await admin.unsafe(`CREATE SCHEMA "${SCHEMA}"`);
            await client.unsafe(
                `CREATE TYPE "content_locale" AS ENUM ('ko','en','ja','zh')`
            );
            await readMigrationStatements('0074_guest_chat_turns.sql').reduce(
                (previous, statement) =>
                    previous.then(() =>
                        client.unsafe(statement).then(() => {})
                    ),
                Promise.resolve()
            );
        });

        afterAll(async () => {
            await admin.unsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
            await client.end();
            await admin.end();
        });

        it('insertTurns: seq는 0부터 이어 붙고, 대화 키마다 따로 센다', async () => {
            await repo.insertTurns('key-a', [
                row('user', 'q1'),
                row('assistant', 'a1'),
            ]);
            await repo.insertTurns('key-b', [row('user', 'other')]);
            await repo.insertTurns('key-a', [
                row('user', 'q2'),
                row('assistant', 'a2'),
            ]);

            expect(await seqsOf('key-a')).toEqual([0, 1, 2, 3]);
            expect(await seqsOf('key-b')).toEqual([0]);
        });

        it('listConversation: 그 키의 질문과 답만 seq 순으로, 최근 limit개만 읽는다', async () => {
            const key = 'list-key';
            await repo.insertTurns(key, [
                row('user', 'q1'),
                row('assistant', '', {
                    toolCalls: [
                        { name: 'get_quote', args: { symbol: 'AAPL' } },
                    ],
                }),
                toolRow('get_quote', 'ok'),
                row('assistant', 'a1'),
                row('user', 'q2'),
                row('assistant', 'a2', { status: 'aborted' }),
            ]);
            await repo.insertTurns('other-key', [row('user', 'x')]);

            const all = await repo.listConversation(key, 10);
            expect(all.map(r => [r.seq, r.role, r.content, r.status])).toEqual([
                [0, 'user', 'q1', 'complete'],
                [1, 'assistant', '', 'complete'],
                [3, 'assistant', 'a1', 'complete'],
                [4, 'user', 'q2', 'complete'],
                [5, 'assistant', 'a2', 'aborted'],
            ]);
            expect(all[1]?.toolCalls).toEqual([
                { name: 'get_quote', args: { symbol: 'AAPL' } },
            ]);
            expect(
                (await repo.listConversation(key, 2)).map(r => r.seq)
            ).toEqual([4, 5]);
            expect(await repo.listConversation('missing-key', 10)).toEqual([]);
        });

        it('insertTurns: 빈 목록은 아무것도 쓰지 않는다', async () => {
            await repo.insertTurns('key-empty', []);
            expect(await seqsOf('key-empty')).toEqual([]);
        });

        it('insertTurns: 열이 그대로 왕복한다(jsonb·status·locale)', async () => {
            await repo.insertTurns('key-shape', [
                row('assistant', '', {
                    toolCalls: [
                        { name: 'get_quote', args: { symbol: 'AAPL' } },
                    ],
                    model: 'm-1',
                    usage: { steps: 2 },
                    status: 'aborted',
                    locale: 'ja',
                }),
                toolRow('get_quote', 'ok'),
            ]);

            const [a, b] = await client<
                {
                    tool_calls: unknown;
                    model: string;
                    usage: unknown;
                    status: string;
                    locale: string;
                    tool_result_summary: { name: string } | null;
                }[]
            >`SELECT tool_calls, model, usage, status, locale, tool_result_summary
          FROM guest_chat_turns WHERE conversation_key = 'key-shape' ORDER BY seq`;
            expect(a).toMatchObject({
                tool_calls: [{ name: 'get_quote', args: { symbol: 'AAPL' } }],
                model: 'm-1',
                usage: { steps: 2 },
                status: 'aborted',
                locale: 'ja',
            });
            expect(b?.tool_result_summary?.name).toBe('get_quote');
        });

        it('insertTurns: 허용 밖 role·status는 CHECK가 막는다', async () => {
            await expect(
                client`INSERT INTO guest_chat_turns (conversation_key, seq, role, content, status, locale)
                   VALUES ('bad', 0, 'system', '', 'complete', 'ko')`
            ).rejects.toThrow();
            await expect(
                client`INSERT INTO guest_chat_turns (conversation_key, seq, role, content, status, locale)
                   VALUES ('bad', 0, 'user', '', 'weird', 'ko')`
            ).rejects.toThrow();
        });

        it('pruneBefore: 보관 경계 안쪽은 남기고 바깥쪽만 지운다(비대칭 경계)', async () => {
            const retentionMs =
                GUEST_CHAT_LOG_RETENTION_SECONDS * MS_PER_SECOND;
            // 안쪽 둘(경계 1시간 전, 방금), 바깥 둘(경계 + 1시간, 경계 + 100일).
            await repo.insertTurns('prune-inside-edge', [row('user', 'x')]);
            await ageRowsOf('prune-inside-edge', retentionMs - MS_PER_HOUR);
            await repo.insertTurns('prune-fresh', [row('user', 'x')]);
            await repo.insertTurns('prune-outside-edge', [
                row('user', 'x'),
                row('assistant', 'y'),
            ]);
            await ageRowsOf('prune-outside-edge', retentionMs + MS_PER_HOUR);
            await repo.insertTurns('prune-ancient', [row('user', 'x')]);
            await ageRowsOf('prune-ancient', retentionMs + 100 * MS_PER_DAY);

            const deleted = await repo.pruneBefore(
                new Date(Date.now() - retentionMs)
            );

            expect(deleted).toBe(3);
            expect(await seqsOf('prune-inside-edge')).toEqual([0]);
            expect(await seqsOf('prune-fresh')).toEqual([0]);
            expect(await seqsOf('prune-outside-edge')).toEqual([]);
            expect(await seqsOf('prune-ancient')).toEqual([]);
        });

        it('volumeBetween·toolStatsBetween: 기간 안의 행만 센다', async () => {
            await client`DELETE FROM guest_chat_turns`;
            await repo.insertTurns('agg-1', [
                row('user', 'q'),
                row('assistant', '', {
                    toolCalls: [{ name: 'get_quote', args: {} }],
                }),
                toolRow('get_quote', 'ok'),
                toolRow('get_quote', 'error'),
                toolRow('web_search', 'ok'),
                row('assistant', 'a'),
            ]);
            await repo.insertTurns('agg-2', [
                row('user', 'q2'),
                row('assistant', '', { status: 'error' }),
            ]);
            // 기간 밖: 이틀 전 대화.
            await repo.insertTurns('agg-old', [
                row('user', 'old'),
                toolRow('get_quote', 'error'),
            ]);
            await ageRowsOf('agg-old', 2 * MS_PER_DAY);

            const since = new Date(Date.now() - MS_PER_DAY);
            const until = new Date(Date.now() + MS_PER_HOUR);

            expect(await repo.volumeBetween(since, until)).toEqual({
                questions: 2,
                conversations: 2,
                answersByStatus: { complete: 2, aborted: 0, error: 1 },
            });
            expect(await repo.toolStatsBetween(since, until)).toEqual([
                { name: 'get_quote', calls: 2, errors: 1 },
                { name: 'web_search', calls: 1, errors: 0 },
            ]);
        });
    }
);
