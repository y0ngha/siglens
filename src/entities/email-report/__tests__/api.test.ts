// withRetry 내부 sleep을 즉시 resolve로 stubbing해 transient retry 대기를 없앤다.
vi.mock('@/shared/lib/sleep', () => ({
    sleep: vi.fn().mockResolvedValue(undefined),
}));

import { is, SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { createSqlCaptureDb } from '@/__tests__/utils/drizzleSqlCapture';
import {
    DrizzleEmailReportDeliveryRepository,
    DrizzleEmailReportExclusionRepository,
    DrizzleEmailReportSubscriptionRepository,
    DrizzleEmailReportSymbolPrefRepository,
    DrizzleEmailReportWelcomeRepository,
} from '@/entities/email-report/api';
import { WELCOME_WINDOW_MS } from '@/entities/email-report/lib/emailReportConstants';
import { MS_PER_HOUR, MS_PER_MINUTE } from '@/shared/config/time';
import {
    emailReportDeliveries,
    emailReportSubscriptions,
    emailReportWelcomes,
} from '@/shared/db/schema';
import type {
    SiglensDatabase,
    UpsertEmailReportSubscriptionInput,
} from '@/shared/db/types';
import { defined } from '@/shared/test-utils/defined';

const subscriptionRow = {
    userId: 'user-1',
    enabled: true,
    daysOfWeek: 0b0000010,
    sendHour: 8,
    timezone: 'Asia/Seoul',
    locale: 'ko',
    consentedAt: new Date('2026-10-01T00:00:00.000Z'),
    consentSource: 'settings',
    createdAt: new Date('2026-10-01T00:00:00.000Z'),
    updatedAt: new Date('2026-10-01T00:00:01.000Z'),
};

const UPSERT_INPUT: UpsertEmailReportSubscriptionInput = {
    userId: 'user-1',
    enabled: true,
    daysOfWeek: 0b0100010,
    sendHour: 21,
    timezone: 'America/New_York',
    locale: 'en',
    consentSource: 'signup_email',
};

const dialect = new PgDialect();
const toSqlText = (value: unknown): string =>
    dialect.sqlToQuery(value as SQL).sql;

/** 주어진 SQL 문장과 바인딩 값으로 렌더되는 Drizzle `SQL` 조각만 맞는 비대칭 매처. */
function sqlMatching(text: string, params: unknown[]) {
    return {
        asymmetricMatch: (value: unknown): boolean => {
            if (!is(value, SQL)) return false;
            const query = dialect.sqlToQuery(value);
            return (
                query.sql === text &&
                JSON.stringify(query.params) === JSON.stringify(params)
            );
        },
    };
}

function makeUpsertDb(rows: unknown[]) {
    const returning = vi.fn().mockResolvedValue(rows);
    const onConflictDoUpdate = vi.fn(() => ({ returning }));
    const values = vi.fn(() => ({ onConflictDoUpdate }));
    const insert = vi.fn(() => ({ values }));
    return {
        db: { insert } as unknown as SiglensDatabase,
        values,
        onConflictDoUpdate,
    };
}

function makeFindDb(rows: unknown[]) {
    const limit = vi.fn().mockResolvedValue(rows);
    const where = vi.fn(() => ({ limit }));
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));
    return { db: { select } as unknown as SiglensDatabase, from, limit };
}

describe('DrizzleEmailReportSubscriptionRepository.findByUser', () => {
    it('행이 있으면 그 행을 돌려준다', async () => {
        const { db, from, limit } = makeFindDb([subscriptionRow]);
        const repo = new DrizzleEmailReportSubscriptionRepository(db);

        await expect(repo.findByUser('user-1')).resolves.toEqual(
            subscriptionRow
        );
        expect(from).toHaveBeenCalledWith(emailReportSubscriptions);
        expect(limit).toHaveBeenCalledWith(1);
    });

    it('행이 없으면 null이다', async () => {
        const { db } = makeFindDb([]);
        const repo = new DrizzleEmailReportSubscriptionRepository(db);

        await expect(repo.findByUser('user-1')).resolves.toBeNull();
    });
});

describe('DrizzleEmailReportSubscriptionRepository.upsert', () => {
    it('user_id 충돌 시 입력 필드를 덮어쓰고 저장된 행을 돌려준다', async () => {
        const { db, values, onConflictDoUpdate } = makeUpsertDb([
            subscriptionRow,
        ]);
        const repo = new DrizzleEmailReportSubscriptionRepository(db);

        await expect(repo.upsert(UPSERT_INPUT)).resolves.toEqual(
            subscriptionRow
        );

        expect(values).toHaveBeenCalledWith(
            expect.objectContaining({
                userId: 'user-1',
                enabled: true,
                daysOfWeek: 0b0100010,
                sendHour: 21,
                timezone: 'America/New_York',
                locale: 'en',
            })
        );
        const [conflictArgs] = onConflictDoUpdate.mock.calls[0] as unknown as [
            unknown,
        ];
        expect(conflictArgs).toMatchObject({
            target: emailReportSubscriptions.userId,
            set: {
                enabled: true,
                daysOfWeek: 0b0100010,
                sendHour: 21,
                timezone: 'America/New_York',
                locale: 'en',
            },
        });
    });

    it('켜는 저장은 신규 행에 now()를, 기존 행에는 이미 켜져 있을 때만 기존 동의 시각을 유지한다', async () => {
        const { db, values, onConflictDoUpdate } = makeUpsertDb([
            subscriptionRow,
        ]);
        await new DrizzleEmailReportSubscriptionRepository(db).upsert(
            UPSERT_INPUT
        );

        const [inserted] = values.mock.calls[0] as unknown as [
            { consentedAt: unknown },
        ];
        expect(toSqlText(inserted.consentedAt)).toBe('now()');

        const [conflictArgs] = onConflictDoUpdate.mock.calls[0] as unknown as [
            { set: { consentedAt: unknown } },
        ];
        expect(is(conflictArgs.set.consentedAt, SQL)).toBe(true);
        expect(toSqlText(conflictArgs.set.consentedAt)).toBe(
            'case when "email_report_subscriptions"."enabled" then "email_report_subscriptions"."consented_at" else now() end'
        );
    });

    it('켜는 저장은 수신을 켠 화면을 신규 행에 넣고, 기존 행에는 꺼져 있을 때만 바꾼다', async () => {
        const { db, values, onConflictDoUpdate } = makeUpsertDb([
            subscriptionRow,
        ]);
        await new DrizzleEmailReportSubscriptionRepository(db).upsert(
            UPSERT_INPUT
        );

        expect(values).toHaveBeenCalledWith(
            expect.objectContaining({ consentSource: 'signup_email' })
        );
        expect(onConflictDoUpdate).toHaveBeenCalledWith(
            expect.objectContaining({
                set: expect.objectContaining({
                    consentSource: sqlMatching(
                        'case when "email_report_subscriptions"."enabled" then "email_report_subscriptions"."consent_source" else $1 end',
                        ['signup_email']
                    ),
                }),
            })
        );
    });

    it('끄는 저장은 수신을 켠 화면을 신규 행에 남기지 않고, 기존 행의 값은 보존한다', async () => {
        const { db, values, onConflictDoUpdate } = makeUpsertDb([
            subscriptionRow,
        ]);
        await new DrizzleEmailReportSubscriptionRepository(db).upsert({
            ...UPSERT_INPUT,
            enabled: false,
        });

        expect(values).toHaveBeenCalledWith(
            expect.objectContaining({ consentSource: null })
        );
        expect(onConflictDoUpdate).toHaveBeenCalledWith(
            expect.objectContaining({
                set: expect.objectContaining({
                    consentSource: sqlMatching(
                        '"email_report_subscriptions"."consent_source"',
                        []
                    ),
                }),
            })
        );
    });

    it('끄는 저장은 신규 행에 동의 시각을 남기지 않고, 기존 행의 동의 시각은 보존한다', async () => {
        const { db, values, onConflictDoUpdate } = makeUpsertDb([
            subscriptionRow,
        ]);
        await new DrizzleEmailReportSubscriptionRepository(db).upsert({
            ...UPSERT_INPUT,
            enabled: false,
        });

        const [inserted] = values.mock.calls[0] as unknown as [
            { consentedAt: unknown },
        ];
        expect(inserted.consentedAt).toBeNull();

        const [conflictArgs] = onConflictDoUpdate.mock.calls[0] as unknown as [
            { set: { consentedAt: unknown } },
        ];
        expect(toSqlText(conflictArgs.set.consentedAt)).toBe(
            '"email_report_subscriptions"."consented_at"'
        );
    });

    it('DB가 행을 돌려주지 않으면 던진다', async () => {
        const { db } = makeUpsertDb([]);
        await expect(
            new DrizzleEmailReportSubscriptionRepository(db).upsert(
                UPSERT_INPUT
            )
        ).rejects.toThrow('Failed to upsert email report subscription');
    });

    it('일시적 DB 오류는 한 번 재시도해 성공한다', async () => {
        const transient = Object.assign(
            new Error('write CONNECTION_CLOSED db.example:5432'),
            { code: 'CONNECTION_CLOSED' }
        );
        const returning = vi
            .fn()
            .mockRejectedValueOnce(transient)
            .mockResolvedValueOnce([subscriptionRow]);
        const onConflictDoUpdate = vi.fn(() => ({ returning }));
        const values = vi.fn(() => ({ onConflictDoUpdate }));
        const insert = vi.fn(() => ({ values }));
        const db = { insert } as unknown as SiglensDatabase;

        await expect(
            new DrizzleEmailReportSubscriptionRepository(db).upsert(
                UPSERT_INPUT
            )
        ).resolves.toEqual(subscriptionRow);
        expect(returning).toHaveBeenCalledTimes(2);
    });
});

describe('DrizzleEmailReportSubscriptionRepository.findEnabledRecipients', () => {
    it('구독과 회원을 조인해 켜진·인증된·회원 등급 행만 조회한다', async () => {
        const rows = [{ userId: 'user-1', email: 'a@x.com' }];
        const where = vi.fn().mockResolvedValue(rows);
        const innerJoin = vi.fn(() => ({ where }));
        const from = vi.fn(() => ({ innerJoin }));
        const select = vi.fn(() => ({ from }));
        const db = { select } as unknown as SiglensDatabase;

        await expect(
            new DrizzleEmailReportSubscriptionRepository(
                db
            ).findEnabledRecipients()
        ).resolves.toEqual(rows);

        expect(from).toHaveBeenCalledWith(emailReportSubscriptions);
        const sqlText = dialect.sqlToQuery(
            (where.mock.calls[0] as unknown as [SQL])[0]
        );
        expect(sqlText.sql).toBe(
            '("email_report_subscriptions"."enabled" = $1 and "users"."email_verified" = $2 and "users"."tier" in ($3, $4))'
        );
        expect(sqlText.params).toEqual([true, true, 'member', 'pro']);
    });
});

describe('DrizzleEmailReportSubscriptionRepository.disable', () => {
    function makeUpdateDb(rows: unknown[]) {
        const returning = vi.fn().mockResolvedValue(rows);
        const where = vi.fn(() => ({ returning }));
        const set = vi.fn(() => ({ where }));
        const update = vi.fn(() => ({ set }));
        return { db: { update } as unknown as SiglensDatabase, set };
    }

    it('행이 있으면 enabled를 끄고 true', async () => {
        const { db, set } = makeUpdateDb([{ userId: 'user-1' }]);

        await expect(
            new DrizzleEmailReportSubscriptionRepository(db).disable('user-1')
        ).resolves.toBe(true);
        expect(set).toHaveBeenCalledWith(
            expect.objectContaining({ enabled: false })
        );
    });

    it('행이 없으면 false', async () => {
        const { db } = makeUpdateDb([]);

        await expect(
            new DrizzleEmailReportSubscriptionRepository(db).disable('user-1')
        ).resolves.toBe(false);
    });
});

describe('DrizzleEmailReportDeliveryRepository', () => {
    it('claim: 새 행이면 id를, 충돌이면 null을 돌려준다', async () => {
        const returning = vi
            .fn()
            .mockResolvedValueOnce([{ id: 'd-1' }])
            .mockResolvedValueOnce([]);
        const onConflictDoNothing = vi.fn(() => ({ returning }));
        const values = vi.fn(() => ({ onConflictDoNothing }));
        const insert = vi.fn(() => ({ values }));
        const repo = new DrizzleEmailReportDeliveryRepository({
            insert,
        } as unknown as SiglensDatabase);

        await expect(repo.claim('user-1', '2026-10-08')).resolves.toBe('d-1');
        await expect(repo.claim('user-1', '2026-10-08')).resolves.toBeNull();
        expect(values).toHaveBeenCalledWith({
            userId: 'user-1',
            localDate: '2026-10-08',
            status: 'pending',
        });
        expect(onConflictDoNothing).toHaveBeenCalledWith({
            target: [
                emailReportDeliveries.userId,
                emailReportDeliveries.localDate,
            ],
        });
    });

    it('finish: 결과·종목·오류를 기록한다', async () => {
        const where = vi.fn().mockResolvedValue(undefined);
        const set = vi.fn(() => ({ where }));
        const update = vi.fn(() => ({ set }));
        const repo = new DrizzleEmailReportDeliveryRepository({
            update,
        } as unknown as SiglensDatabase);

        await repo.finish('d-1', 'failed', ['AAPL'], 'boom');

        expect(set).toHaveBeenCalledWith(
            expect.objectContaining({
                status: 'failed',
                symbols: ['AAPL'],
                error: 'boom',
            })
        );
    });

    it('pruneOlderThan: 지운 행 수를 돌려준다', async () => {
        const returning = vi.fn().mockResolvedValue([{ id: 'a' }, { id: 'b' }]);
        const where = vi.fn(() => ({ returning }));
        const del = vi.fn(() => ({ where }));
        const repo = new DrizzleEmailReportDeliveryRepository({
            delete: del,
        } as unknown as SiglensDatabase);

        await expect(
            repo.pruneOlderThan(new Date('2026-07-01T00:00:00Z'))
        ).resolves.toBe(2);
        expect(del).toHaveBeenCalledWith(emailReportDeliveries);
    });
});

describe('DrizzleEmailReportExclusionRepository', () => {
    /** 트랜잭션 콜백에 실제 Drizzle SQL 캡처 DB를 넘기고, 쿼리 순서대로 결과를 준다. */
    function txDb(results: unknown[][]) {
        const { db: tx, captured } = createSqlCaptureDb(
            (_query, index) => results[index] ?? []
        );
        const db = {
            transaction: (cb: (t: SiglensDatabase) => Promise<unknown>) =>
                cb(tx),
        } as unknown as SiglensDatabase;
        return { db, captured };
    }

    it('findExcludedSymbols는 회원의 행만 읽어 심볼 배열로 돌려준다', async () => {
        const { db, captured } = createSqlCaptureDb(() => [
            { symbol: 'AAPL' },
            { symbol: 'TSLA' },
        ]);

        const symbols = await new DrizzleEmailReportExclusionRepository(
            db
        ).findExcludedSymbols('user-1');

        expect(symbols).toEqual(['AAPL', 'TSLA']);
        expect(captured).toEqual([
            {
                sql: 'select "symbol" from "email_report_excluded_symbols" where "email_report_excluded_symbols"."user_id" = $1',
                params: ['user-1'],
            },
        ]);
    });

    it('excludeSymbol은 회원 행을 FOR NO KEY UPDATE로 잠근 뒤 개수를 읽고 충돌 무시로 삽입한다', async () => {
        const { db, captured } = txDb([
            [{ id: 'user-1' }],
            [{ symbol: 'MSFT' }],
            [],
        ]);

        const outcome = await new DrizzleEmailReportExclusionRepository(
            db
        ).excludeSymbol('user-1', 'AAPL', 200);

        expect(outcome).toBe('excluded');
        expect(captured).toHaveLength(4);
        // 상한 판정용 개수 조회는 이 회원의 행만 읽는다.
        expect(captured[1]).toEqual({
            sql: 'select "symbol" from "email_report_excluded_symbols" where "email_report_excluded_symbols"."user_id" = $1',
            params: ['user-1'],
        });
        expect(captured[0]).toEqual({
            sql: 'select "id" from "users" where "users"."id" = $1 for no key update',
            params: ['user-1'],
        });
        expect(captured[2].sql).toBe(
            'insert into "email_report_excluded_symbols" ("user_id", "symbol", "created_at") values ($1, $2, default) on conflict ("user_id","symbol") do nothing'
        );
        expect(captured[2].params).toEqual(['user-1', 'AAPL']);
        // 뺀 종목의 보기 선택은 같은 트랜잭션에서 지운다(다시 넣으면 고르지 않은 상태에서 시작한다).
        expect(captured[3]).toEqual({
            sql: 'delete from "email_report_symbol_prefs" where ("email_report_symbol_prefs"."user_id" = $1 and "email_report_symbol_prefs"."symbol" = $2)',
            params: ['user-1', 'AAPL'],
        });
    });

    it('새 심볼이고 이미 상한이면 삽입하지 않고 limit_reached', async () => {
        const { db, captured } = txDb([
            [{ id: 'user-1' }],
            [{ symbol: 'MSFT' }, { symbol: 'NVDA' }],
        ]);

        const outcome = await new DrizzleEmailReportExclusionRepository(
            db
        ).excludeSymbol('user-1', 'AAPL', 2);

        expect(outcome).toBe('limit_reached');
        expect(captured.some(q => q.sql.startsWith('insert'))).toBe(false);
    });

    it('이미 뺀 심볼은 상한이어도 멱등 성공이다', async () => {
        const { db, captured } = txDb([
            [{ id: 'user-1' }],
            [{ symbol: 'MSFT' }, { symbol: 'AAPL' }],
            [],
        ]);

        await expect(
            new DrizzleEmailReportExclusionRepository(db).excludeSymbol(
                'user-1',
                'AAPL',
                2
            )
        ).resolves.toBe('excluded');
        // 삽입은 여전히 나가지만 충돌 무시라 행이 늘지 않는다.
        expect(captured[2].sql).toBe(
            'insert into "email_report_excluded_symbols" ("user_id", "symbol", "created_at") values ($1, $2, default) on conflict ("user_id","symbol") do nothing'
        );
    });

    it('includeSymbol은 (회원, 심볼) 행만 지우고 지웠는지를 돌려준다', async () => {
        const removed = createSqlCaptureDb(() => [{ symbol: 'AAPL' }]);
        await expect(
            new DrizzleEmailReportExclusionRepository(removed.db).includeSymbol(
                'user-1',
                'AAPL'
            )
        ).resolves.toBe(true);
        expect(removed.captured[0]).toEqual({
            sql: 'delete from "email_report_excluded_symbols" where ("email_report_excluded_symbols"."user_id" = $1 and "email_report_excluded_symbols"."symbol" = $2) returning "symbol"',
            params: ['user-1', 'AAPL'],
        });

        const none = createSqlCaptureDb(() => []);
        await expect(
            new DrizzleEmailReportExclusionRepository(none.db).includeSymbol(
                'user-1',
                'AAPL'
            )
        ).resolves.toBe(false);
    });
});

describe('DrizzleEmailReportSymbolPrefRepository', () => {
    /** 트랜잭션 콜백에 실제 Drizzle SQL 캡처 DB를 넘기고, 쿼리 순서대로 결과를 준다. */
    function txDb(results: unknown[][]) {
        const { db: tx, captured } = createSqlCaptureDb(
            (_query, index) => results[index] ?? []
        );
        const db = {
            transaction: (cb: (t: SiglensDatabase) => Promise<unknown>) =>
                cb(tx),
        } as unknown as SiglensDatabase;
        return { db, captured };
    }
    /** 호출자가 목록을 읽기 시작한 시각과, 저장소가 시계 여유(5초)를 빼 정리 기준으로 쓰는 시각. */
    const SNAPSHOT_AT = new Date('2026-11-25T00:00:10Z');
    const CLEANUP_CUTOFF = '2026-11-25T00:00:05.000Z';
    const PRUNE_INACTIVE = (count: number) =>
        `delete from "email_report_symbol_prefs" where ("email_report_symbol_prefs"."user_id" = $1 and "email_report_symbol_prefs"."symbol" not in (${Array.from({ length: count }, (_, i) => `$${i + 2}`).join(', ')}) and "email_report_symbol_prefs"."created_at" < $${count + 2})`;
    const UPSERT =
        'insert into "email_report_symbol_prefs" ("user_id", "symbol", "mode", "created_at") values ($1, $2, $3, default) on conflict ("user_id","symbol") do update set "mode" = $4, "created_at" = now() where "email_report_symbol_prefs"."mode" <> $5';

    it('findByUser는 회원의 행만 읽어 종목·보기·고른 시각을 돌려준다', async () => {
        const rows = [
            {
                symbol: 'NVDA',
                mode: 'detail',
                createdAt: new Date('2026-11-21T00:00:00Z'),
            },
        ];
        const { db, captured } = createSqlCaptureDb(() => rows);

        await expect(
            new DrizzleEmailReportSymbolPrefRepository(db).findByUser('user-3')
        ).resolves.toEqual(rows);
        expect(captured).toEqual([
            {
                sql: 'select "symbol", "mode", "created_at" from "email_report_symbol_prefs" where "email_report_symbol_prefs"."user_id" = $1',
                params: ['user-3'],
            },
        ]);
    });

    describe('findActiveByUser', () => {
        const SNAPSHOT = new Date('2026-11-25T00:00:00Z');
        const row = (symbol: string, createdAt: string) => ({
            symbol,
            mode: 'detail',
            createdAt: new Date(createdAt),
        });

        it('지금 담길 수 있는 종목의 선택만 돌려주고, 목록 밖의 옛 선택(읽기 시작 전에 고른 것)만 지운다', async () => {
            const { db, captured } = createSqlCaptureDb((_query, index) =>
                index === 0
                    ? [
                          row('AAPL', '2026-11-20T00:00:00Z'),
                          row('GONE', '2026-11-20T00:00:00Z'),
                          // 읽기 시작한 뒤에 고른 선택 — 목록에 없어도 지우지 않는다.
                          row('NEW', '2026-11-26T00:00:00Z'),
                          // 읽기 시작 2초 전 — 앱과 DB 시계 차이(여유 5초) 안이라 지우지 않는다.
                          row('SKEW', '2026-11-24T23:59:58Z'),
                      ]
                    : []
            );

            const active = await new DrizzleEmailReportSymbolPrefRepository(
                db
            ).findActiveByUser('user-3', ['AAPL'], SNAPSHOT);

            expect(active.map(pref => pref.symbol)).toEqual(['AAPL']);
            expect(captured).toHaveLength(2);
            expect(captured[1]).toEqual({
                sql: 'delete from "email_report_symbol_prefs" where ("email_report_symbol_prefs"."user_id" = $1 and "email_report_symbol_prefs"."symbol" in ($2) and "email_report_symbol_prefs"."created_at" < $3)',
                // 기준은 읽기 시작 시각에서 시계 여유 5초를 뺀 때다.
                params: ['user-3', 'GONE', '2026-11-24T23:59:55.000Z'],
            });
        });

        it('지울 것이 없으면 읽기만 한다', async () => {
            const { db, captured } = createSqlCaptureDb(() => [
                row('AAPL', '2026-11-20T00:00:00Z'),
            ]);

            await new DrizzleEmailReportSymbolPrefRepository(
                db
            ).findActiveByUser('user-3', ['AAPL'], SNAPSHOT);

            expect(captured).toHaveLength(1);
        });
    });

    it('상세 저장은 회원 행을 잠근 뒤 직접 고른 상세를 읽고, 보기가 바뀔 때만 고른 시각을 다시 찍는다', async () => {
        const { db, captured } = txDb([
            [{ id: 'user-3' }],
            [],
            [{ symbol: 'AAPL' }],
            [],
        ]);

        await expect(
            new DrizzleEmailReportSymbolPrefRepository(db).setMode(
                'user-3',
                'NVDA',
                'detail',
                {
                    maxDetail: 5,
                    activeSymbols: ['AAPL', 'NVDA'],
                    snapshotAt: SNAPSHOT_AT,
                }
            )
        ).resolves.toBe('saved');

        expect(captured[0]).toEqual({
            sql: 'select "id" from "users" where "users"."id" = $1 for no key update',
            params: ['user-3'],
        });
        // 지금 담길 수 없는 종목의 옛 선택은 먼저 지운다 — 저장 뒤의 선택은 모두 담길 수 있는 종목의 것이다.
        expect(captured[1]).toEqual({
            sql: PRUNE_INACTIVE(3),
            params: ['user-3', 'AAPL', 'NVDA', 'NVDA', CLEANUP_CUTOFF],
        });
        expect(captured[2]).toEqual({
            sql: 'select "symbol" from "email_report_symbol_prefs" where ("email_report_symbol_prefs"."user_id" = $1 and "email_report_symbol_prefs"."mode" = $2)',
            params: ['user-3', 'detail'],
        });
        expect(captured[3]).toEqual({
            sql: UPSERT,
            params: ['user-3', 'NVDA', 'detail', 'detail', 'detail'],
        });
    });

    it('다른 종목 가운데 직접 고른 상세가 이미 상한이면 저장하지 않고 detail_limit_reached다', async () => {
        const { db, captured } = txDb([
            [{ id: 'user-3' }],
            [],
            [{ symbol: 'AAPL' }, { symbol: 'MSFT' }],
        ]);

        await expect(
            new DrizzleEmailReportSymbolPrefRepository(db).setMode(
                'user-3',
                'NVDA',
                'detail',
                {
                    maxDetail: 2,
                    activeSymbols: ['AAPL', 'MSFT', 'NVDA'],
                    snapshotAt: SNAPSHOT_AT,
                }
            )
        ).resolves.toBe('detail_limit_reached');
        expect(captured.some(q => q.sql.startsWith('insert'))).toBe(false);
    });

    it('목록에서 지운 종목의 옛 상세 선택과 자기 자신은 상한에 세지 않는다', async () => {
        const { db, captured } = txDb([
            [{ id: 'user-3' }],
            [],
            // GONE은 지금 담길 수 없는 종목, NVDA는 저장하려는 종목 자신이다.
            [{ symbol: 'AAPL' }, { symbol: 'GONE' }, { symbol: 'NVDA' }],
            [],
        ]);

        await expect(
            new DrizzleEmailReportSymbolPrefRepository(db).setMode(
                'user-3',
                'NVDA',
                'detail',
                {
                    maxDetail: 2,
                    activeSymbols: ['AAPL', 'NVDA'],
                    snapshotAt: SNAPSHOT_AT,
                }
            )
        ).resolves.toBe('saved');
        expect(captured[3]?.sql).toBe(UPSERT);
    });

    it('요약 저장은 상한을 읽지 않고 바로 저장한다', async () => {
        const { db, captured } = txDb([[{ id: 'user-3' }], [], []]);

        await expect(
            new DrizzleEmailReportSymbolPrefRepository(db).setMode(
                'user-3',
                'NVDA',
                'summary',
                { maxDetail: 0, activeSymbols: [], snapshotAt: SNAPSHOT_AT }
            )
        ).resolves.toBe('saved');
        expect(captured).toHaveLength(3);
        expect(captured[1]?.sql).toBe(PRUNE_INACTIVE(1));
        expect(captured[2]).toEqual({
            sql: UPSERT,
            params: ['user-3', 'NVDA', 'summary', 'summary', 'summary'],
        });
    });
});

describe('DrizzleEmailReportWelcomeRepository', () => {
    const NOW = new Date('2026-11-21T01:00:00.000Z');

    /** 트랜잭션 콜백에 실제 Drizzle SQL 캡처 DB를 넘기고, 쿼리 순서대로 결과를 준다. */
    function txDb(results: unknown[][]) {
        const { db: tx, captured } = createSqlCaptureDb(
            (_query, index) => results[index] ?? []
        );
        const db = {
            transaction: (cb: (t: SiglensDatabase) => Promise<unknown>) =>
                cb(tx),
        } as unknown as SiglensDatabase;
        return { db, captured };
    }

    const recipientRow = {
        userId: 'u-1',
        email: 'one@example.com',
        daysOfWeek: 0b0000010,
        sendHour: 8,
        timezone: 'Asia/Seoul',
        locale: 'ko',
        consentedAt: new Date('2026-11-21T00:30:00.000Z'),
        attempts: 1,
    };

    it('claimDue: 대상 조회, 새 대상 삽입, 재시도 갱신, 수신자 조회를 한 트랜잭션에서 순서대로 한다', async () => {
        const { db, captured } = txDb([
            [{ userId: 'u-1' }, { userId: 'u-2' }],
            [{ userId: 'u-1' }],
            [{ userId: 'u-2' }],
            [recipientRow, { ...recipientRow, userId: 'u-2', attempts: 2 }],
        ]);

        const claimed = await new DrizzleEmailReportWelcomeRepository(
            db
        ).claimDue(NOW);

        expect(claimed.map(r => [r.userId, r.attempts])).toEqual([
            ['u-1', 1],
            ['u-2', 2],
        ]);
        expect(captured).toHaveLength(4);
        const [eligible, insert, update, select] = captured;
        // 가입 화면에서 고른, 켜져 있고, 창 안에 동의했고, 인증된 회원 등급만. 동의 뒤 정기 리포트가
        // 이미 나간 회원은 제외한다(`not exists`).
        expect(eligible?.sql).toBe(
            'select "email_report_subscriptions"."user_id" from "email_report_subscriptions" inner join "users" on "users"."id" = "email_report_subscriptions"."user_id" where ("email_report_subscriptions"."enabled" = $1 and "email_report_subscriptions"."consent_source" in ($2, $3) and "email_report_subscriptions"."consented_at" > $4 and "users"."email_verified" = $5 and "users"."tier" in ($6, $7) and not exists (select 1 from "email_report_deliveries" where ("email_report_deliveries"."user_id" = "email_report_subscriptions"."user_id" and "email_report_deliveries"."status" = $8 and "email_report_deliveries"."updated_at" > "email_report_subscriptions"."consented_at")))'
        );
        expect(eligible?.params).toEqual(
            expect.arrayContaining([
                'signup_email',
                'signup_oauth',
                new Date(NOW.getTime() - 23 * MS_PER_HOUR).toISOString(),
                'member',
                'pro',
            ])
        );
        // 충돌하면 건너뛰므로 두 번째 cron은 이미 잡힌 회원을 다시 얻지 못한다.
        expect(insert?.sql).toBe(
            'insert into "email_report_welcomes" ("user_id", "status", "attempts", "error", "sent_at", "created_at", "updated_at") values ($1, $2, $3, default, default, default, default), ($4, $5, $6, default, default, default, default) on conflict ("user_id") do nothing returning "user_id"'
        );
        expect(insert?.params).toEqual(
            expect.arrayContaining(['u-1', 'u-2', 'sending', 1])
        );
        // 방금 삽입한 행(u-1)은 같은 트랜잭션의 재시도 갱신에서 제외한다(`"user_id" not in`).
        expect(update?.sql).toBe(
            'update "email_report_welcomes" set "status" = $1, "attempts" = "email_report_welcomes"."attempts" + 1, "updated_at" = now() where ("email_report_welcomes"."user_id" in ($2, $3) and "email_report_welcomes"."user_id" not in ($4) and "email_report_welcomes"."attempts" < $5 and ("email_report_welcomes"."status" = $6 or ("email_report_welcomes"."status" = $7 and "email_report_welcomes"."updated_at" < $8))) returning "user_id"'
        );
        expect(update?.params).toEqual(
            expect.arrayContaining([
                'sending',
                3,
                'failed',
                new Date(NOW.getTime() - 30 * MS_PER_MINUTE).toISOString(),
                'u-1',
                'u-2',
            ])
        );
        expect(select?.sql).toBe(
            'select "email_report_subscriptions"."user_id", "users"."email", "email_report_subscriptions"."days_of_week", "email_report_subscriptions"."send_hour", "email_report_subscriptions"."timezone", "email_report_subscriptions"."locale", "email_report_subscriptions"."consented_at", "email_report_welcomes"."attempts" from "email_report_welcomes" inner join "email_report_subscriptions" on "email_report_subscriptions"."user_id" = "email_report_welcomes"."user_id" inner join "users" on "users"."id" = "email_report_welcomes"."user_id" where "email_report_welcomes"."user_id" in ($1, $2)'
        );
        expect(select?.params).toEqual(expect.arrayContaining(['u-1', 'u-2']));
    });

    describe('claimDue: 재시도 창과 Resend 멱등 키 유효 기간의 경계', () => {
        /**
         * Resend 멱등 키는 첫 요청을 받은 때부터 24시간 유효하다. 첫 리포트의 첫 발송은 선점 뒤에만
         * 나가고, 선점은 동의 뒤에만 되므로 첫 발송 시각 ≥ `consentedAt`이다. 그래서 마지막 선점 시각
         * (`consentedAt + WELCOME_WINDOW_MS` 직전)과 첫 발송의 간격은 창보다 짧다. 창은 키 유효 기간보다
         * 1시간 짧아, DB·앱·Resend 시계가 조금 어긋나도 모든 재시도가 같은 키로 접힌다.
         */
        const HOUR_MS = MS_PER_HOUR;
        const RESEND_IDEMPOTENCY_KEY_TTL_MS = 24 * HOUR_MS;
        const CONSENTED_AT = new Date('2026-11-21T00:30:00.000Z');

        async function windowStartAt(now: Date): Promise<Date> {
            const { db, captured } = txDb([[]]);
            await new DrizzleEmailReportWelcomeRepository(db).claimDue(now);
            // 대상 조회의 `"consented_at" > $4`(엄격한 부등호, 위 전체 SQL 단언이 고정한다).
            return new Date(String(defined(captured[0]).params[3]));
        }

        beforeEach(() => {
            // 인자로 받은 `now`만 쓰는지 보려고 시스템 시계를 멀리 둔다.
            vi.useFakeTimers();
            vi.setSystemTime(new Date('2030-01-01T00:00:00.000Z'));
        });
        afterEach(() => {
            vi.useRealTimers();
        });

        it('창이 끝나기 1ms 전에는 아직 잡히고, 그때도 첫 발송 뒤 키 유효 기간 안이다', async () => {
            const lastClaim = new Date(
                CONSENTED_AT.getTime() + WELCOME_WINDOW_MS - 1
            );

            const windowStart = await windowStartAt(lastClaim);

            expect(windowStart.getTime()).toBeLessThan(CONSENTED_AT.getTime());
            // 첫 발송이 가장 이른 경우(동의 직후)에도 마지막 재시도는 키 만료 1시간 이상 전이다.
            expect(
                RESEND_IDEMPOTENCY_KEY_TTL_MS -
                    (lastClaim.getTime() - CONSENTED_AT.getTime())
            ).toBeGreaterThanOrEqual(HOUR_MS);
        });

        it('동의한 지 정확히 창 길이가 지나면 더 잡지 않는다', async () => {
            const windowStart = await windowStartAt(
                new Date(CONSENTED_AT.getTime() + WELCOME_WINDOW_MS)
            );

            // `consented_at > windowStart`가 거짓이 되는 첫 시각.
            expect(windowStart).toEqual(CONSENTED_AT);
        });

        it('재시도 창은 멱등 키 유효 기간보다 1시간 이상 짧다(23시간)', () => {
            expect(WELCOME_WINDOW_MS).toBe(23 * HOUR_MS);
            expect(
                RESEND_IDEMPOTENCY_KEY_TTL_MS - WELCOME_WINDOW_MS
            ).toBeGreaterThanOrEqual(HOUR_MS);
        });
    });

    it('claimDue: 대상이 없으면 삽입·갱신 없이 빈 목록이다', async () => {
        const { db, captured } = txDb([[]]);

        await expect(
            new DrizzleEmailReportWelcomeRepository(db).claimDue(NOW)
        ).resolves.toEqual([]);
        expect(captured).toHaveLength(1);
    });

    it('claimDue: 이미 다른 실행이 잡았거나 보낸 회원이면 수신자 조회 없이 빈 목록이다', async () => {
        const { db, captured } = txDb([[{ userId: 'u-1' }], [], []]);

        await expect(
            new DrizzleEmailReportWelcomeRepository(db).claimDue(NOW)
        ).resolves.toEqual([]);
        expect(captured).toHaveLength(3);
    });

    it('claimDue: 동의 시각이 비어 있는 행은 돌려주지 않는다', async () => {
        const { db } = txDb([
            [{ userId: 'u-1' }],
            [{ userId: 'u-1' }],
            [],
            [{ ...recipientRow, consentedAt: null }],
        ]);

        await expect(
            new DrizzleEmailReportWelcomeRepository(db).claimDue(NOW)
        ).resolves.toEqual([]);
    });

    it('finish: sent는 보낸 시각을 함께 찍고 회원 행만 조건으로 쓴다', async () => {
        const { db, captured } = createSqlCaptureDb();

        await new DrizzleEmailReportWelcomeRepository(db).finish(
            'u-1',
            'sent',
            null
        );

        const query = captured[0];
        expect(query?.sql).toBe(
            'update "email_report_welcomes" set "status" = $1, "error" = $2, "sent_at" = now(), "updated_at" = now() where "email_report_welcomes"."user_id" = $3'
        );
        expect(query?.params).toEqual(['sent', null, 'u-1']);
    });

    it('finish: failed는 이미 sent인 행을 덮어쓰지 않고 보낸 시각을 찍지 않는다', async () => {
        const { db, captured } = createSqlCaptureDb();

        await new DrizzleEmailReportWelcomeRepository(db).finish(
            'u-1',
            'failed',
            'boom'
        );

        const query = captured[0];
        expect(query?.sql).toBe(
            'update "email_report_welcomes" set "status" = $1, "error" = $2, "updated_at" = now() where ("email_report_welcomes"."user_id" = $3 and "email_report_welcomes"."status" <> $4)'
        );
        expect(query?.params).toEqual(['failed', 'boom', 'u-1', 'sent']);
    });

    it('finish: retry는 failed로 돌리며 시도 횟수를 되돌리고 sent는 덮어쓰지 않는다', async () => {
        const { db, captured } = createSqlCaptureDb();

        await new DrizzleEmailReportWelcomeRepository(db).finish(
            'u-1',
            'retry',
            'request in flight'
        );

        const query = captured[0];
        expect(query?.sql).toBe(
            'update "email_report_welcomes" set "status" = $1, "attempts" = greatest("email_report_welcomes"."attempts" - 1, 0), "error" = $2, "updated_at" = now() where ("email_report_welcomes"."user_id" = $3 and "email_report_welcomes"."status" <> $4)'
        );
        expect(query?.params).toEqual([
            'failed',
            'request in flight',
            'u-1',
            'sent',
        ]);
    });

    it('findWelcomed: 기준 뒤에 보낸 회원과 기준 뒤에 갱신된 처리 중 회원의 id 집합', async () => {
        const { db, captured } = createSqlCaptureDb([
            { userId: 'u-1' },
            { userId: 'u-2' },
        ]);
        const sentSince = new Date('2026-11-20T13:00:00.000Z');
        const inFlightSince = new Date('2026-11-21T00:30:00.000Z');

        const welcomed = await new DrizzleEmailReportWelcomeRepository(
            db
        ).findWelcomed(sentSince, inFlightSince);

        expect(welcomed).toEqual(new Set(['u-1', 'u-2']));
        expect(captured[0]?.sql).toBe(
            'select "user_id" from "email_report_welcomes" where (("email_report_welcomes"."status" = $1 and "email_report_welcomes"."sent_at" > $2) or ("email_report_welcomes"."status" = $3 and "email_report_welcomes"."updated_at" > $4))'
        );
        expect(captured[0]?.params).toEqual([
            'sent',
            sentSince.toISOString(),
            'sending',
            inFlightSince.toISOString(),
        ]);
    });

    it('pruneOlderThan: 지운 행 수를 돌려준다', async () => {
        const returning = vi
            .fn()
            .mockResolvedValue([{ userId: 'a' }, { userId: 'b' }]);
        const where = vi.fn(() => ({ returning }));
        const del = vi.fn(() => ({ where }));
        const repo = new DrizzleEmailReportWelcomeRepository({
            delete: del,
        } as unknown as SiglensDatabase);

        await expect(
            repo.pruneOlderThan(new Date('2026-07-01T00:00:00Z'))
        ).resolves.toBe(2);
        expect(del).toHaveBeenCalledWith(emailReportWelcomes);
    });
});
