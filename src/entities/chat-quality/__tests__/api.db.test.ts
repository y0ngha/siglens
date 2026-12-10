import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import {
    afterAll,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { DrizzleFeedbackRepository } from '@/entities/feedback/api';
import type { CreateFeedbackRecord } from '@/entities/feedback/lib/types';
import { DrizzleGuestChatLogRepository } from '@/entities/guest-chat-log/api';
import type { NewGuestChatTurn } from '@/entities/guest-chat-log/model';
import * as schema from '@/shared/db/schema';
import { readMigrationStatements } from '@/shared/test-utils/readMigrationStatements';
import { describeTarget } from '../../../../db/scripts/lib/dbTarget';
import { DrizzleChatQualityRepository } from '../api';

vi.mock('server-only', () => ({}));

/**
 * 주간 품질 점검의 읽기 SQL(기간 경계, 정렬과 상한, 👎 개수 조건)을 진짜 Postgres에서 본다(TESTING.md#TE-55).
 * 모킹된 DB로는 `created_at >= since AND < until` 경계와 `LIMIT`가 실제로 어느 행을 남기는지 보이지 않는다. 행은 실제 쓰기
 * 경로(`DrizzleGuestChatLogRepository.insertTurns`, `DrizzleFeedbackRepository.create`)로 넣고, 경계를 만들 때만
 * `created_at`을 직접 옮긴다. `TEST_DATABASE_URL`이 없으면 건너뛰고, 로컬이 아닌 대상은 거부한다. 임시 스키마에 실제
 * 마이그레이션을 적용하고 끝나면 지운다(`users`·`chat_conversations`를 가리키는 FK만 뺀다 — 이 테스트가 보는 열이 아니다).
 */
const URL = process.env.TEST_DATABASE_URL;
const SCHEMA = `chat_quality_test_${process.pid}`;

const SINCE = new Date('2026-12-07T00:00:00.000Z');
const UNTIL = new Date('2026-12-14T00:00:00.000Z');
const MS = 1;

const turn = (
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

const vote = (
    overrides: Partial<CreateFeedbackRecord> = {}
): CreateFeedbackRecord => ({
    kind: 'ai_response',
    surface: 'siglens_ai',
    rating: null,
    vote: 'down',
    reasons: null,
    comment: null,
    targetType: 'agent_message',
    symbol: null,
    context: {},
    snapshot: null,
    userId: null,
    conversationId: null,
    pagePath: null,
    locale: 'ko',
    ...overrides,
});

describe.skipIf(!URL)(
    '주간 대화 품질 저장소가 진짜 Postgres에서 동작한다',
    () => {
        const admin = postgres(URL as string, { max: 1 });
        const client = postgres(URL as string, {
            max: 4,
            connection: { search_path: SCHEMA },
        });
        const db = drizzle(client, { schema });
        const guestLog = new DrizzleGuestChatLogRepository(db);
        const feedbackRepo = new DrizzleFeedbackRepository(db);
        const quality = new DrizzleChatQualityRepository(db);

        const setGuestTime = async (key: string, at: Date): Promise<void> => {
            await client`UPDATE guest_chat_turns SET created_at = ${at.toISOString()}::timestamptz
            WHERE conversation_key = ${key}`;
        };
        const setFeedbackTime = async (id: string, at: Date): Promise<void> => {
            await client`UPDATE feedback SET created_at = ${at.toISOString()}::timestamptz WHERE id = ${id}`;
        };
        const shift = (base: Date, ms: number): Date =>
            new Date(base.getTime() + ms);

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
            const statements = [
                ...readMigrationStatements('0055_feedback.sql'),
                ...readMigrationStatements('0074_guest_chat_turns.sql'),
            ].filter(statement => !statement.includes('FOREIGN KEY'));
            await statements.reduce(
                (previous, statement) =>
                    previous.then(() =>
                        client.unsafe(statement).then(() => {})
                    ),
                Promise.resolve()
            );
        });

        beforeEach(async () => {
            await client`TRUNCATE guest_chat_turns, feedback`;
        });

        afterAll(async () => {
            await admin.unsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
            await client.end();
            await admin.end();
        });

        it('시작 시각 정각의 행은 넣고 끝 시각 정각의 행은 뺀다', async () => {
            const times: [string, Date][] = [
                ['before', shift(SINCE, -MS)],
                ['at-since', SINCE],
                ['inside', shift(SINCE, 3 * 24 * 3_600_000)],
                ['last-ms', shift(UNTIL, -MS)],
                ['at-until', UNTIL],
            ];
            await times.reduce(
                (previous, [key, at]) =>
                    previous.then(async () => {
                        await guestLog.insertTurns(key, [turn('user', key)]);
                        await setGuestTime(key, at);
                    }),
                Promise.resolve()
            );

            const { rows } = await quality.loadWindow(SINCE, UNTIL);

            expect(rows.map(r => r.conversationRef)).toEqual([
                'at-since',
                'inside',
                'last-ms',
            ]);
        });

        it('created_at 순으로 읽고, 같은 시각이면 대화 키와 seq 순이다', async () => {
            await guestLog.insertTurns('b', [
                turn('user', 'q'),
                turn('assistant', 'a'),
            ]);
            await guestLog.insertTurns('a', [turn('user', 'q')]);
            await guestLog.insertTurns('late', [turn('user', 'q')]);
            await setGuestTime('b', shift(SINCE, 2000));
            await setGuestTime('a', shift(SINCE, 2000));
            await setGuestTime('late', shift(SINCE, 1000));

            const { rows } = await quality.loadWindow(SINCE, UNTIL);

            expect(rows.map(r => [r.conversationRef, r.seq])).toEqual([
                ['late', 0],
                ['a', 0],
                ['b', 0],
                ['b', 1],
            ]);
        });

        it('상한에 닿으면 truncated이고 기간 앞쪽 행이 남는다', async () => {
            await ['k1', 'k2', 'k3'].reduce(
                (previous, key, index) =>
                    previous.then(async () => {
                        await guestLog.insertTurns(key, [turn('user', key)]);
                        await setGuestTime(
                            key,
                            shift(SINCE, (index + 1) * 1000)
                        );
                    }),
                Promise.resolve()
            );

            const limited = await new DrizzleChatQualityRepository(
                db,
                2
            ).loadWindow(SINCE, UNTIL);
            const roomy = await new DrizzleChatQualityRepository(
                db,
                3
            ).loadWindow(SINCE, UNTIL);
            const larger = await new DrizzleChatQualityRepository(
                db,
                4
            ).loadWindow(SINCE, UNTIL);

            expect(limited.rows.map(r => r.conversationRef)).toEqual([
                'k1',
                'k2',
            ]);
            expect(limited.truncated).toBe(true);
            expect(roomy.rows).toHaveLength(3);
            expect(roomy.truncated).toBe(true);
            expect(larger.rows).toHaveLength(3);
            expect(larger.truncated).toBe(false);
        });

        it('저장된 jsonb 열을 도구 호출과 도구 판정으로 읽는다', async () => {
            await guestLog.insertTurns('shape', [
                turn('user', '질문'),
                turn('assistant', '', {
                    toolCalls: [{ name: 'get_news', args: {} }],
                }),
                turn('tool', '', {
                    toolResultSummary: {
                        name: 'get_news',
                        status: 'error',
                        ms: 5,
                        summary: 'boom',
                    },
                }),
                turn('assistant', '답이에요', { usage: { ms: 1200 } }),
            ]);
            await setGuestTime('shape', shift(SINCE, 1000));

            const { rows } = await quality.loadWindow(SINCE, UNTIL);

            expect(rows.map(r => [r.role, r.hasToolCalls])).toEqual([
                ['user', false],
                ['assistant', true],
                ['tool', false],
                ['assistant', false],
            ]);
            expect(rows[2].tool).toMatchObject({
                name: 'get_news',
                outcome: 'error',
            });
            expect(rows[3].usage).toEqual({ ms: 1200 });
        });

        it('기간 안에 행이 없으면 빈 결과다', async () => {
            const data = await quality.loadWindow(SINCE, UNTIL);

            expect(data).toEqual({ rows: [], truncated: false, dislikes: 0 });
        });

        it('싫어요는 시그렌즈 AI 답변의 down 평가만 기간 경계를 지켜 센다', async () => {
            const cases: [CreateFeedbackRecord, Date][] = [
                [vote(), SINCE],
                [vote(), shift(SINCE, 1000)],
                [vote(), shift(UNTIL, -MS)],
                [vote(), shift(SINCE, -MS)],
                [vote(), UNTIL],
                [vote({ vote: 'up' }), shift(SINCE, 1000)],
                [vote({ surface: 'siglens' }), shift(SINCE, 1000)],
                [
                    vote({ kind: 'voc', vote: null, rating: 2 }),
                    shift(SINCE, 1000),
                ],
            ];
            await cases.reduce(
                (previous, [record, at]) =>
                    previous.then(async () => {
                        const id = await feedbackRepo.create(record);
                        await setFeedbackTime(id, at);
                    }),
                Promise.resolve()
            );

            const { dislikes } = await quality.loadWindow(SINCE, UNTIL);

            expect(dislikes).toBe(3);
        });
    }
);
