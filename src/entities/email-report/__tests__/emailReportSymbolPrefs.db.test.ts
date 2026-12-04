import { drizzle } from 'drizzle-orm/postgres-js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as schema from '@/shared/db/schema';
import { describeTarget } from '../../../../db/scripts/lib/dbTarget';
import {
    DrizzleEmailReportExclusionRepository,
    DrizzleEmailReportSymbolPrefRepository,
} from '../api';
import { EMAIL_REPORT_MAX_SYMBOLS } from '../lib/emailReportConstants';
import { selectReportSymbols } from '../lib/selectReportSymbols';

vi.mock('server-only', () => ({}));

/**
 * 정기 리포트의 종목별 상세·요약 선택(`email_report_symbol_prefs`)을 진짜 Postgres에서 본다(TESTING.md#TE-55).
 * 모킹된 DB로는 "보기가 바뀔 때만 고른 시각을 다시 찍는" 충돌 갱신, CHECK, 회원 행 잠금 아래의 상한이 보이지 않는다.
 * `TEST_DATABASE_URL`이 없으면 건너뛴다(실행법은 `emailReportConsent.db.test.ts`와 같다). 접속 대상이 로컬이
 * 아니면 거부하고, 임시 스키마에 `0045_email_report_excluded_symbols.sql`과 `0069_email_report_symbol_prefs.sql`을
 * 적용한 뒤 끝나면 스키마를 지운다. `users`는 FK에 필요한 열만 둔 최소 테이블이다.
 */
const URL = process.env.TEST_DATABASE_URL;
const SCHEMA = `email_report_symbol_prefs_test_${process.pid}`;
const MAX_DETAIL = 2;

/**
 * 호출자가 목록을 읽기 시작한 시각을 "지금까지의 모든 선택보다 뒤"로 둔다. 저장소는 이 시각에서 시계 여유(5초)를
 * 뺀 때보다 먼저 고른 선택만 정리하므로, 방금 고른 선택도 정리 대상이 되게 여유보다 넉넉히 앞당긴다.
 */
const afterAllPicks = (): Date => new Date(Date.now() + 60_000);

const migration = (file: string): string[] =>
    readFileSync(path.join(process.cwd(), 'drizzle', file), 'utf8')
        .split('--> statement-breakpoint')
        .map(statement => statement.replace('"public"."users"', '"users"'));

describe.skipIf(!URL)(
    '정기 리포트 종목별 보기가 진짜 Postgres에서 규칙대로 저장된다',
    () => {
        const admin = postgres(URL as string, { max: 1 });
        const client = postgres(URL as string, {
            max: 4,
            connection: { search_path: SCHEMA },
        });
        const db = drizzle(client, { schema });
        const repo = new DrizzleEmailReportSymbolPrefRepository(db);
        const exclusions = new DrizzleEmailReportExclusionRepository(db);

        async function createMember(): Promise<string> {
            const [row] = await client<{ id: string }[]>`
                INSERT INTO users DEFAULT VALUES RETURNING id`;
            return row.id;
        }

        const detail = (
            userId: string,
            symbol: string,
            activeSymbols: readonly string[]
        ) =>
            repo.setMode(userId, symbol, 'detail', {
                maxDetail: MAX_DETAIL,
                snapshotAt: afterAllPicks(),
                activeSymbols,
            });

        beforeAll(async () => {
            const target = describeTarget(URL as string);
            if (!target.isLocal || target.viaTunnel) {
                throw new Error(
                    `refusing to run against a non-local database: ${target.host}`
                );
            }
            await admin.unsafe(`CREATE SCHEMA "${SCHEMA}"`);
            await client.unsafe(
                'CREATE TABLE "users" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL)'
            );
            await [
                ...migration('0045_email_report_excluded_symbols.sql'),
                ...migration('0069_email_report_symbol_prefs.sql'),
            ].reduce(
                (previous, statement) =>
                    previous.then(() =>
                        client.unsafe(statement).then(() => {})
                    ),
                Promise.resolve()
            );
        });

        afterAll(async () => {
            await admin?.unsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
            await client?.end();
            await admin?.end();
        });

        it('직접 고른 상세는 상한까지만 저장되고 그다음은 거절된다', async () => {
            const userId = await createMember();
            const active = ['AAA', 'BBB', 'CCC'];

            await expect(detail(userId, 'AAA', active)).resolves.toBe('saved');
            await expect(detail(userId, 'BBB', active)).resolves.toBe('saved');
            await expect(detail(userId, 'CCC', active)).resolves.toBe(
                'detail_limit_reached'
            );

            const rows = await repo.findByUser(userId);
            expect(rows.map(row => row.symbol).toSorted()).toEqual([
                'AAA',
                'BBB',
            ]);
        });

        it('이미 상세인 종목을 다시 상세로 저장하는 것은 상한이어도 성공이고 고른 시각을 옮기지 않는다', async () => {
            const userId = await createMember();
            const active = ['AAA', 'BBB'];
            await detail(userId, 'AAA', active);
            await detail(userId, 'BBB', active);
            const [before] = (await repo.findByUser(userId)).filter(
                row => row.symbol === 'AAA'
            );

            await expect(detail(userId, 'AAA', active)).resolves.toBe('saved');

            const [after] = (await repo.findByUser(userId)).filter(
                row => row.symbol === 'AAA'
            );
            expect(after?.createdAt.getTime()).toBe(
                before?.createdAt.getTime()
            );
        });

        it('보기를 바꾸면 값이 바뀌고 고른 시각을 다시 찍는다', async () => {
            const userId = await createMember();
            await detail(userId, 'AAA', ['AAA']);
            // 고른 시각을 과거로 돌려 두면 "다시 찍었다"가 시계 해상도와 무관하게 보인다.
            await client`UPDATE email_report_symbol_prefs
                SET created_at = now() - interval '1 day'
                WHERE user_id = ${userId}`;

            await repo.setMode(userId, 'AAA', 'summary', {
                maxDetail: MAX_DETAIL,
                snapshotAt: afterAllPicks(),
                activeSymbols: ['AAA'],
            });

            const [row] = await client<
                { mode: string; fresh: boolean }[]
            >`SELECT mode, created_at > now() - interval '1 hour' AS fresh
              FROM email_report_symbol_prefs WHERE user_id = ${userId}`;
            expect(row).toEqual({ mode: 'summary', fresh: true });
        });

        it('요약으로 내리면 상세 자리가 비어 다른 종목을 상세로 고를 수 있다', async () => {
            const userId = await createMember();
            const active = ['AAA', 'BBB', 'CCC'];
            await detail(userId, 'AAA', active);
            await detail(userId, 'BBB', active);

            await repo.setMode(userId, 'AAA', 'summary', {
                maxDetail: MAX_DETAIL,
                snapshotAt: afterAllPicks(),
                activeSymbols: active,
            });

            await expect(detail(userId, 'CCC', active)).resolves.toBe('saved');
        });

        it('지금 리포트에 담길 수 없는 종목의 옛 상세 선택은 상한에 세지 않는다', async () => {
            const userId = await createMember();
            await detail(userId, 'OLD1', ['OLD1', 'OLD2']);
            await detail(userId, 'OLD2', ['OLD1', 'OLD2']);

            // OLD1·OLD2는 보유·관심종목에서 지워졌다.
            await expect(detail(userId, 'NEW', ['NEW'])).resolves.toBe('saved');
        });

        it('지금 담길 수 없는 종목의 옛 선택은 다음 저장 때 지워진다(나중에 다시 담아도 되살아나지 않는다)', async () => {
            const userId = await createMember();
            await detail(userId, 'OLD1', ['OLD1', 'NEW']);

            await repo.setMode(userId, 'NEW', 'summary', {
                maxDetail: MAX_DETAIL,
                snapshotAt: afterAllPicks(),
                activeSymbols: ['NEW'],
            });

            expect(
                (await repo.findByUser(userId)).map(row => row.symbol)
            ).toEqual(['NEW']);
        });

        it('리포트에서 뺀 종목의 선택은 함께 지워진다', async () => {
            const userId = await createMember();
            await detail(userId, 'AAA', ['AAA', 'BBB']);
            await detail(userId, 'BBB', ['AAA', 'BBB']);

            await expect(
                exclusions.excludeSymbol(userId, 'AAA', 200)
            ).resolves.toBe('excluded');

            expect(
                (await repo.findByUser(userId)).map(row => row.symbol)
            ).toEqual(['BBB']);
        });

        it('지금 담길 수 있는 종목의 선택만 돌려주고, 목록에서 사라진 종목의 옛 선택은 그때 지운다', async () => {
            const userId = await createMember();
            await detail(userId, 'AAA', ['AAA', 'BBB']);
            await detail(userId, 'BBB', ['AAA', 'BBB']);

            // AAA는 보유·관심종목에서 사라졌다(메일 설정을 열거나 리포트를 만들 때의 읽기).
            const active = await repo.findActiveByUser(
                userId,
                ['BBB'],
                afterAllPicks()
            );

            expect(active.map(row => row.symbol)).toEqual(['BBB']);
            expect(
                (await repo.findByUser(userId)).map(row => row.symbol)
            ).toEqual(['BBB']);
        });

        it('목록을 읽기 시작한 뒤에 고른 선택은 그 목록에 없어도 지우지 않는다', async () => {
            const userId = await createMember();
            const snapshotAt = new Date(Date.now() - 60_000);
            // 호출자가 목록을 읽은 뒤에 새로 담고 바로 고른 종목.
            await detail(userId, 'NEW', ['NEW']);

            await expect(
                repo.findActiveByUser(userId, [], snapshotAt)
            ).resolves.toEqual([]);
            expect(
                (await repo.findByUser(userId)).map(row => row.symbol)
            ).toEqual(['NEW']);
        });

        it('A~F: 상세 다섯(A~E) 중 A를 빼고 F를 상세로 고른 뒤 A를 다시 넣어도 F가 밀려나지 않고 상세는 다섯을 넘지 않는다', async () => {
            const userId = await createMember();
            const all = ['A', 'B', 'C', 'D', 'E', 'F'];
            const pick = (symbol: string, active: readonly string[]) =>
                repo.setMode(userId, symbol, 'detail', {
                    maxDetail: EMAIL_REPORT_MAX_SYMBOLS,
                    snapshotAt: afterAllPicks(),
                    activeSymbols: active,
                });
            for (const symbol of ['A', 'B', 'C', 'D', 'E']) {
                // 고른 순서가 시각으로 갈리게 한 번에 하나씩 저장한다.
                await expect(pick(symbol, all)).resolves.toBe('saved');
            }
            await expect(pick('F', all)).resolves.toBe('detail_limit_reached');

            await exclusions.excludeSymbol(userId, 'A', 200);
            await expect(pick('F', all.slice(1))).resolves.toBe('saved');
            await expect(exclusions.includeSymbol(userId, 'A')).resolves.toBe(
                true
            );

            const prefs = await repo.findByUser(userId);
            expect(prefs.filter(pref => pref.mode === 'detail')).toHaveLength(
                EMAIL_REPORT_MAX_SYMBOLS
            );
            const selection = selectReportSymbols({
                holdings: [],
                // A가 가장 최근에 담긴 관심종목이라 기본 순서로는 맨 앞이다.
                watchlist: all.map((symbol, index) => ({
                    symbol,
                    createdAt: new Date(Date.UTC(2026, 0, 10 - index)),
                })),
                excluded: await exclusions.findExcludedSymbols(userId),
                prefs,
            });
            expect(selection.full).toEqual(['B', 'C', 'D', 'E', 'F']);
            expect(selection.brief).toEqual(['A']);
        });

        it('A~F: 관심종목에서 A를 지운 뒤 다음 읽기(메일 설정·리포트)가 A의 옛 선택을 지워, 다시 담아도 되살아나지 않는다', async () => {
            const userId = await createMember();
            const all = ['A', 'B', 'C', 'D', 'E', 'F'];
            const pick = (symbol: string, active: readonly string[]) =>
                repo.setMode(userId, symbol, 'detail', {
                    maxDetail: EMAIL_REPORT_MAX_SYMBOLS,
                    snapshotAt: afterAllPicks(),
                    activeSymbols: active,
                });
            for (const symbol of ['A', 'B', 'C', 'D', 'E']) {
                await pick(symbol, all);
            }

            // A를 관심종목에서 지웠다. 관심종목 삭제는 이 표를 건드리지 않아 A의 선택은 아직 남아 있다.
            expect(await repo.findByUser(userId)).toHaveLength(5);
            // 다음에 메일 설정을 열거나 리포트를 만들 때 지금 목록(B~F)으로 읽으며 A를 지운다.
            await repo.findActiveByUser(userId, all.slice(1), afterAllPicks());
            await expect(pick('F', all.slice(1))).resolves.toBe('saved');

            // A를 다시 담아도 A의 옛 상세 선택은 없다.
            const prefs = await repo.findActiveByUser(
                userId,
                all,
                afterAllPicks()
            );
            expect(prefs.map(pref => pref.symbol).toSorted()).toEqual([
                'B',
                'C',
                'D',
                'E',
                'F',
            ]);
        });

        it('같은 회원의 동시 저장은 상한을 넘기지 못한다', async () => {
            const userId = await createMember();
            const active = ['AAA', 'BBB', 'CCC', 'DDD'];

            const outcomes = await Promise.all(
                active.map(symbol => detail(userId, symbol, active))
            );

            expect(
                outcomes.filter(outcome => outcome === 'saved')
            ).toHaveLength(MAX_DETAIL);
            const rows = await repo.findByUser(userId);
            expect(rows.filter(row => row.mode === 'detail')).toHaveLength(
                MAX_DETAIL
            );
        });

        it('다른 회원의 선택은 상한에도 조회에도 섞이지 않는다', async () => {
            const [first, second] = await Promise.all([
                createMember(),
                createMember(),
            ]);
            const active = ['AAA', 'BBB', 'CCC'];
            await detail(first, 'AAA', active);
            await detail(first, 'BBB', active);

            await expect(detail(second, 'CCC', active)).resolves.toBe('saved');
            expect(
                (await repo.findByUser(second)).map(row => row.symbol)
            ).toEqual(['CCC']);
        });

        it('CHECK는 두 보기 밖의 값을 막고, 회원이 지워지면 선택도 사라진다', async () => {
            const userId = await createMember();
            await detail(userId, 'AAA', ['AAA']);

            await expect(
                client`INSERT INTO email_report_symbol_prefs (user_id, symbol, mode)
                       VALUES (${userId}, 'BBB', 'full')`
            ).rejects.toThrow(/email_report_symbol_prefs_mode_check/);

            await client`DELETE FROM users WHERE id = ${userId}`;
            await expect(repo.findByUser(userId)).resolves.toEqual([]);
        });
    }
);
