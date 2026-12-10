import { asc, eq } from 'drizzle-orm';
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
import * as schema from '@/shared/db/schema';
import { describeTarget } from '../../../../../db/scripts/lib/dbTarget';
import migrationSql from '../../../../../drizzle/0076_market_expectations.sql?raw';
import { DrizzleExpectationRepository } from '../../api/expectationRepository';
import type { ExpectationOutcomeRecord, MarketExpectation } from '../../model';

vi.mock('server-only', () => ({}));

/**
 * 시장 기대 저장소(`expectation_snapshots`·`expectation_outcomes`)를 진짜 Postgres에서 본다(TESTING.md#TE-55). 날짜 창
 * 경계, 충돌 갱신, 왼쪽 조인 제외, jsonb 왕복은 모킹된 DB로는 보이지 않는다. `TEST_DATABASE_URL`이 없으면 건너뛴다.
 * 로컬 실행:
 *   yarn db:dev:up
 *   TEST_DATABASE_URL=postgres://siglens:siglens@localhost:5435/siglens_dev yarn test expectationRepository.db.test.ts
 * 접속 대상이 로컬이 아니면 거부하고, 임시 스키마에 `0076_market_expectations.sql`을 적용한 뒤 끝나면 스키마를 지운다.
 */
const URL = process.env.TEST_DATABASE_URL;
const SCHEMA = `market_expectations_test_${process.pid}`;

const MIGRATION_STATEMENTS = migrationSql.split('--> statement-breakpoint');

const NOW = new Date('2026-12-20T22:05:00Z');

function item(
    subject: string,
    overrides: Partial<MarketExpectation> = {}
): MarketExpectation {
    return {
        family: 'macro_print',
        subject,
        market: 'us',
        source: 'kalshi',
        sourceKind: 'prediction_market',
        outcomes: [
            {
                key: 'gt:3',
                label: null,
                bounds: { lower: 3, upper: null, unit: '%' },
                prob: 0.4,
            },
        ],
        scalar: null,
        resolvesAt: '2026-12-22T13:30:00.000Z',
        liquidity: { volume24hUsd: 12_000, openInterest: 50_000, spread: 0.02 },
        quality: 'ok',
        question: 'CPI?',
        sourceRef: 'KXCPI-26NOV',
        asOf: NOW.toISOString(),
        primary: true,
        ...overrides,
    };
}

const outcomeRecord = (
    subject: string,
    overrides: Partial<ExpectationOutcomeRecord> = {}
): ExpectationOutcomeRecord => ({
    subject,
    resolvedAt: new Date('2026-12-22T13:30:00Z'),
    actual: 3.1,
    unit: '%',
    hitBucket: true,
    expected: {
        source: 'kalshi',
        asOfDate: '2026-12-20',
        outcomes: [{ key: 'gt:3', label: null, prob: 0.4 }],
    },
    indexReaction: { '^GSPC': { change: -0.4, unit: 'pct' } },
    ...overrides,
});

describe.skipIf(!URL)(
    '시장 기대 저장소가 진짜 Postgres에서 규칙대로 동작한다',
    () => {
        const admin = postgres(URL as string, { max: 1 });
        const client = postgres(URL as string, {
            max: 2,
            connection: { search_path: SCHEMA },
        });
        const db = drizzle(client, { schema });
        const repo = new DrizzleExpectationRepository(db);

        /** 저장된 행을 저장소 메서드를 거치지 않고 그대로 읽는다(날짜·출처 오름차순). */
        const readRows = (subject: string) =>
            db
                .select()
                .from(schema.expectationSnapshots)
                .where(eq(schema.expectationSnapshots.subject, subject))
                .orderBy(
                    asc(schema.expectationSnapshots.asOfDate),
                    asc(schema.expectationSnapshots.source)
                );
        const readOutcomeRow = async (subject: string) => {
            const [row] = await db
                .select()
                .from(schema.expectationOutcomes)
                .where(eq(schema.expectationOutcomes.subject, subject));
            return row ?? null;
        };

        beforeAll(async () => {
            const target = describeTarget(URL as string);
            if (!target.isLocal || target.viaTunnel) {
                throw new Error(
                    `refusing to run against a non-local database: ${target.host}`
                );
            }
            await admin.unsafe(`CREATE SCHEMA "${SCHEMA}"`);
            await MIGRATION_STATEMENTS.reduce(
                (previous, statement) =>
                    previous.then(() =>
                        client.unsafe(statement).then(() => {})
                    ),
                Promise.resolve()
            );
        });

        beforeEach(async () => {
            await client.unsafe(
                'TRUNCATE "expectation_snapshots", "expectation_outcomes"'
            );
        });

        afterAll(async () => {
            await admin?.unsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
            await client?.end();
            await admin?.end();
        });

        describe('upsertDailySnapshot', () => {
            it('분포·스칼라·유동성·시각을 같은 값으로 읽는다', async () => {
                const written = await repo.upsertDailySnapshot(
                    '2026-12-20',
                    [
                        item('cpi:2026-11'),
                        item('fred:T10Y2Y', {
                            family: 'bond_implied',
                            source: 'fred',
                            sourceKind: 'bond_market',
                            outcomes: null,
                            scalar: {
                                value: 0.14,
                                unit: 'percent',
                                pctile1y: 7.7,
                            },
                            resolvesAt: null,
                            question: null,
                        }),
                    ],
                    NOW
                );

                const [cpi] = await readRows('cpi:2026-11');
                const [fred] = await readRows('fred:T10Y2Y');
                expect(written).toBe(2);
                expect(cpi).toMatchObject({
                    asOfDate: '2026-12-20',
                    family: 'macro_print',
                    subject: 'cpi:2026-11',
                    market: 'us',
                    source: 'kalshi',
                    sourceKind: 'prediction_market',
                    outcomes: item('cpi:2026-11').outcomes,
                    scalar: null,
                    liquidity: item('cpi:2026-11').liquidity,
                    quality: 'ok',
                    question: 'CPI?',
                    resolvesAt: new Date('2026-12-22T13:30:00Z'),
                    sourceRef: 'KXCPI-26NOV',
                    capturedAt: NOW,
                });
                expect(fred).toMatchObject({
                    outcomes: null,
                    scalar: { value: 0.14, unit: 'percent', pctile1y: 7.7 },
                    resolvesAt: null,
                    question: null,
                });
            });

            it('같은 날 같은 키를 다시 쓰면 행을 늘리지 않고 값을 갱신한다', async () => {
                await repo.upsertDailySnapshot(
                    '2026-12-20',
                    [item('cpi:2026-11')],
                    NOW
                );
                const later = new Date('2026-12-20T23:05:00Z');

                await repo.upsertDailySnapshot(
                    '2026-12-20',
                    [
                        item('cpi:2026-11', {
                            quality: 'thin',
                            liquidity: {
                                volume24hUsd: 1,
                                openInterest: 2,
                                spread: 0.5,
                            },
                        }),
                    ],
                    later
                );

                const rows = await readRows('cpi:2026-11');
                expect(rows).toHaveLength(1);
                expect(rows[0]).toMatchObject({
                    quality: 'thin',
                    liquidity: {
                        volume24hUsd: 1,
                        openInterest: 2,
                        spread: 0.5,
                    },
                    capturedAt: later,
                });
            });

            it('날짜가 다르면 새 행이다', async () => {
                await repo.upsertDailySnapshot(
                    '2026-12-19',
                    [item('cpi:2026-11')],
                    NOW
                );
                await repo.upsertDailySnapshot(
                    '2026-12-20',
                    [item('cpi:2026-11')],
                    NOW
                );

                const rows = await readRows('cpi:2026-11');
                expect(rows.map(row => row.asOfDate)).toEqual([
                    '2026-12-19',
                    '2026-12-20',
                ]);
            });

            it('같은 대상이라도 출처가 다르면 따로 남는다', async () => {
                await repo.upsertDailySnapshot(
                    '2026-12-20',
                    [
                        item('fomc:2027-01-27', { source: 'kalshi' }),
                        item('fomc:2027-01-27', {
                            source: 'polymarket',
                            sourceRef: 'fed-decision-in-january',
                        }),
                    ],
                    NOW
                );

                const rows = await readRows('fomc:2027-01-27');
                expect(rows.map(row => row.source)).toEqual([
                    'kalshi',
                    'polymarket',
                ]);
            });

            it('입력에 같은 키가 둘이면 마지막 값으로 한 행만 쓴다(한 문장으로 실패하지 않는다)', async () => {
                const written = await repo.upsertDailySnapshot(
                    '2026-12-20',
                    [
                        item('cpi:2026-11', { question: 'first' }),
                        item('cpi:2026-11', { question: 'last' }),
                    ],
                    NOW
                );

                const rows = await readRows('cpi:2026-11');
                expect(written).toBe(1);
                expect(rows.map(row => row.question)).toEqual(['last']);
            });

            it('빈 입력은 아무것도 쓰지 않는다', async () => {
                expect(
                    await repo.upsertDailySnapshot('2026-12-20', [], NOW)
                ).toBe(0);
            });
        });

        describe('listGroupsWrittenOn', () => {
            it('그날 쓰인 출처를 수집 단위로 돌려준다(Binance는 펀딩비 단위)', async () => {
                await repo.upsertDailySnapshot(
                    '2026-12-20',
                    [
                        item('cpi:2026-11'),
                        item('funding:BTC', {
                            family: 'crypto_derivs',
                            source: 'binance',
                            sourceKind: 'derivatives',
                        }),
                    ],
                    NOW
                );
                await repo.upsertDailySnapshot(
                    '2026-12-19',
                    [
                        item('x:1', {
                            source: 'fred',
                            sourceKind: 'bond_market',
                        }),
                    ],
                    NOW
                );

                const groups = await repo.listGroupsWrittenOn('2026-12-20');

                expect(groups).toEqual(new Set(['kalshi', 'funding']));
            });

            it('쓰인 행이 없는 날은 빈 집합이다', async () => {
                expect(
                    (await repo.listGroupsWrittenOn('2026-12-20')).size
                ).toBe(0);
            });
        });

        describe('listPendingOutcomeCandidates', () => {
            const FROM = new Date('2026-12-16T00:00:00Z');
            const TO = new Date('2026-12-23T00:00:00Z');

            it('창 안의 macro_print 대상만, 대상마다 가장 최근 스냅샷으로 돌려준다', async () => {
                await repo.upsertDailySnapshot(
                    '2026-12-18',
                    [item('cpi:2026-11', { question: 'older' })],
                    NOW
                );
                await repo.upsertDailySnapshot(
                    '2026-12-19',
                    [
                        item('cpi:2026-11', { question: 'newer' }),
                        item('fomc:2027-01-27', {
                            family: 'policy_rate',
                            resolvesAt: '2026-12-20T00:00:00.000Z',
                        }),
                    ],
                    NOW
                );

                const rows = await repo.listPendingOutcomeCandidates(FROM, TO);

                expect(rows.map(row => [row.subject, row.question])).toEqual([
                    ['cpi:2026-11', 'newer'],
                ]);
            });

            it('여러 대상은 최근 스냅샷 날짜가 늦은 대상부터, 대상마다 한 행으로 돌려준다', async () => {
                await repo.upsertDailySnapshot(
                    '2026-12-17',
                    [item('payrolls:2026-11'), item('cpi:2026-11')],
                    NOW
                );
                await repo.upsertDailySnapshot(
                    '2026-12-19',
                    [item('cpi:2026-11')],
                    NOW
                );

                const rows = await repo.listPendingOutcomeCandidates(FROM, TO);

                expect(rows.map(row => [row.subject, row.asOfDate])).toEqual([
                    ['cpi:2026-11', '2026-12-19'],
                    ['payrolls:2026-11', '2026-12-17'],
                ]);
            });

            it('정산 시각이 창 밖이면 제외한다(하루 앞·하루 뒤)', async () => {
                await repo.upsertDailySnapshot(
                    '2026-12-19',
                    [
                        item('before:1', {
                            resolvesAt: '2026-12-15T23:59:00.000Z',
                        }),
                        item('inside:1', {
                            resolvesAt: '2026-12-16T00:00:00.000Z',
                        }),
                        item('after:1', {
                            resolvesAt: '2026-12-23T00:01:00.000Z',
                        }),
                        item('none:1', { resolvesAt: null }),
                    ],
                    NOW
                );

                const rows = await repo.listPendingOutcomeCandidates(FROM, TO);

                expect(rows.map(row => row.subject)).toEqual(['inside:1']);
            });

            it('이미 결과가 기록된 대상은 제외한다', async () => {
                await repo.upsertDailySnapshot(
                    '2026-12-19',
                    [item('cpi:2026-11'), item('payrolls:2026-11')],
                    NOW
                );
                await repo.recordOutcome(outcomeRecord('cpi:2026-11'));

                const rows = await repo.listPendingOutcomeCandidates(FROM, TO);

                expect(rows.map(row => row.subject)).toEqual([
                    'payrolls:2026-11',
                ]);
            });
        });

        describe('recordOutcome', () => {
            it('결과를 쓰고 분포·반응을 같은 값으로 읽는다', async () => {
                const written = await repo.recordOutcome(
                    outcomeRecord('cpi:2026-11')
                );

                expect(written).toBe(true);
                expect(await readOutcomeRow('cpi:2026-11')).toMatchObject(
                    outcomeRecord('cpi:2026-11')
                );
            });

            it('같은 대상을 다시 기록하면 첫 기록을 두고 false다', async () => {
                await repo.recordOutcome(
                    outcomeRecord('cpi:2026-11', { actual: 3.1 })
                );

                const second = await repo.recordOutcome(
                    outcomeRecord('cpi:2026-11', { actual: 9.9 })
                );

                expect(second).toBe(false);
                expect((await readOutcomeRow('cpi:2026-11'))?.actual).toBe(3.1);
            });

            it('기록이 없는 대상은 null이다', async () => {
                expect(await readOutcomeRow('cpi:2026-11')).toBeNull();
            });

            it('판정 불가(null)와 반응 없음(null)을 그대로 저장한다', async () => {
                await repo.recordOutcome(
                    outcomeRecord('gdp:2026-12-23', {
                        hitBucket: null,
                        expected: null,
                        indexReaction: null,
                    })
                );

                expect(await readOutcomeRow('gdp:2026-12-23')).toMatchObject({
                    hitBucket: null,
                    expected: null,
                    indexReaction: null,
                });
            });
        });

        describe('weekAgoMany', () => {
            // NOW(2026-12-20) - 7일 = 2026-12-13이 기준 날짜다.
            const seed = (asOfDate: string, source: 'kalshi' | 'polymarket') =>
                repo.upsertDailySnapshot(
                    asOfDate,
                    [item('cpi:2026-11', { source, sourceRef: `${source}-r` })],
                    NOW
                );
            const dates = async () =>
                (
                    (await repo.weekAgoMany(['cpi:2026-11'], NOW))[
                        'cpi:2026-11'
                    ] ?? []
                ).map(row => row.asOfDate);

            it('정확히 7일 전 날짜의 행을 출처마다 돌려주고 jsonb를 그대로 읽는다', async () => {
                await seed('2026-12-13', 'kalshi');
                await seed('2026-12-13', 'polymarket');
                await seed('2026-12-12', 'kalshi');

                const rows =
                    (await repo.weekAgoMany(['cpi:2026-11'], NOW))[
                        'cpi:2026-11'
                    ] ?? [];

                expect(rows.map(row => row.source)).toEqual([
                    'kalshi',
                    'polymarket',
                ]);
                expect(rows[0]).toMatchObject({
                    asOfDate: '2026-12-13',
                    outcomes: item('cpi:2026-11').outcomes,
                });
            });

            it('정확한 날짜가 없으면 가장 가까운 날짜 하나만 쓴다', async () => {
                await seed('2026-12-11', 'kalshi');
                await seed('2026-12-14', 'kalshi');
                await seed('2026-12-15', 'kalshi');

                expect(await dates()).toEqual(['2026-12-14']);
            });

            it('같은 거리의 두 날짜는 이른 날짜를 쓴다', async () => {
                await seed('2026-12-12', 'kalshi');
                await seed('2026-12-14', 'kalshi');

                expect(await dates()).toEqual(['2026-12-12']);
            });

            it('허용 오차 경계: 앞뒤 2일은 포함하고 3일은 제외한다', async () => {
                await seed('2026-12-11', 'kalshi');
                expect(await dates()).toEqual(['2026-12-11']);

                await client.unsafe('TRUNCATE "expectation_snapshots"');
                await seed('2026-12-15', 'kalshi');
                expect(await dates()).toEqual(['2026-12-15']);

                await client.unsafe('TRUNCATE "expectation_snapshots"');
                await seed('2026-12-10', 'kalshi');
                await seed('2026-12-16', 'kalshi');
                expect(await dates()).toEqual([]);
            });

            it('다른 대상의 행은 섞이지 않는다', async () => {
                await repo.upsertDailySnapshot(
                    '2026-12-13',
                    [item('ppi:2026-11')],
                    NOW
                );

                expect(await dates()).toEqual([]);
            });

            it('UTC 자정 직전 시각도 UTC 날짜로 7일 전을 센다', async () => {
                await seed('2026-12-13', 'kalshi');
                await seed('2026-12-12', 'polymarket');

                const rows =
                    (
                        await repo.weekAgoMany(
                            ['cpi:2026-11'],
                            new Date('2026-12-20T23:59:59Z')
                        )
                    )['cpi:2026-11'] ?? [];

                expect(rows.map(row => row.asOfDate)).toEqual(['2026-12-13']);
            });
            it('대상마다 따로 가장 가까운 날짜를 고르고 한 번의 호출로 돌려준다', async () => {
                await repo.upsertDailySnapshot(
                    '2026-12-12',
                    [item('cpi:2026-11'), item('ppi:2026-11')],
                    NOW
                );
                await repo.upsertDailySnapshot(
                    '2026-12-13',
                    [item('ppi:2026-11')],
                    NOW
                );
                await repo.upsertDailySnapshot(
                    '2026-12-14',
                    [item('cpi:2026-11'), item('gdp:2026-q4')],
                    NOW
                );

                const result = await repo.weekAgoMany(
                    ['cpi:2026-11', 'ppi:2026-11', 'gdp:2026-q4', 'none:x'],
                    NOW
                );

                // cpi는 12-12와 12-14가 같은 거리라 이른 날짜, ppi는 정확히 12-13, gdp는 12-14, 행이 없는 대상은 빈 배열.
                expect(result['cpi:2026-11']?.map(row => row.asOfDate)).toEqual(
                    ['2026-12-12']
                );
                expect(result['ppi:2026-11']?.map(row => row.asOfDate)).toEqual(
                    ['2026-12-13']
                );
                expect(result['gdp:2026-q4']?.map(row => row.asOfDate)).toEqual(
                    ['2026-12-14']
                );
                expect(result['none:x']).toEqual([]);
            });

            it('대상이 없으면 조회하지 않고 빈 객체를 돌려준다', async () => {
                expect(await repo.weekAgoMany([], NOW)).toEqual({});
            });
        });

        describe('listRecentOutcomes', () => {
            it('정산 시각 최신순으로 limit건만 돌려주고 필드를 그대로 읽는다', async () => {
                await repo.recordOutcome(
                    outcomeRecord('a', {
                        resolvedAt: new Date('2026-12-01T13:30:00Z'),
                    })
                );
                await repo.recordOutcome(
                    outcomeRecord('c', {
                        resolvedAt: new Date('2026-12-22T13:30:00Z'),
                    })
                );
                await repo.recordOutcome(
                    outcomeRecord('b', {
                        resolvedAt: new Date('2026-12-10T13:30:00Z'),
                    })
                );

                const recent = await repo.listRecentOutcomes(2);

                expect(recent.map(record => record.subject)).toEqual([
                    'c',
                    'b',
                ]);
                expect(recent[0]).toEqual(
                    outcomeRecord('c', {
                        resolvedAt: new Date('2026-12-22T13:30:00Z'),
                    })
                );
            });

            it('같은 시각이면 대상 이름순이다', async () => {
                await repo.recordOutcome(outcomeRecord('z'));
                await repo.recordOutcome(outcomeRecord('m'));

                expect(
                    (await repo.listRecentOutcomes(5)).map(r => r.subject)
                ).toEqual(['m', 'z']);
            });

            it('limit이 건수와 같거나 크면 전부, 0 이하이면 빈 배열이다', async () => {
                await repo.recordOutcome(outcomeRecord('a'));

                expect(await repo.listRecentOutcomes(1)).toHaveLength(1);
                expect(await repo.listRecentOutcomes(100)).toHaveLength(1);
                expect(await repo.listRecentOutcomes(0)).toEqual([]);
                expect(await repo.listRecentOutcomes(-3)).toEqual([]);
            });

            it('판정 불가(null)와 반응 없음(null)을 null로 돌려준다', async () => {
                await repo.recordOutcome(
                    outcomeRecord('a', {
                        hitBucket: null,
                        expected: null,
                        indexReaction: null,
                    })
                );

                expect((await repo.listRecentOutcomes(1))[0]).toMatchObject({
                    hitBucket: null,
                    expected: null,
                    indexReaction: null,
                });
            });
        });
    }
);
