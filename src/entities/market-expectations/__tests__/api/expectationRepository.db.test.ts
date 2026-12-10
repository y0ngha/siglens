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
        const repo = new DrizzleExpectationRepository(
            drizzle(client, { schema })
        );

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

                const [cpi] = await repo.readSeries('cpi:2026-11', 1, NOW);
                const [fred] = await repo.readSeries('fred:T10Y2Y', 1, NOW);
                expect(written).toBe(2);
                expect(cpi).toEqual({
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

                const rows = await repo.readSeries('cpi:2026-11', 5, NOW);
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

                const rows = await repo.readSeries('cpi:2026-11', 5, NOW);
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

                const rows = await repo.readSeries('fomc:2027-01-27', 1, NOW);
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

                const rows = await repo.readSeries('cpi:2026-11', 1, NOW);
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

        describe('readSeries', () => {
            it('오늘 포함 최근 N일만 날짜 오름차순으로 읽는다(창 밖 하루 앞은 제외)', async () => {
                await Promise.all(
                    [
                        '2026-12-14',
                        '2026-12-15',
                        '2026-12-17',
                        '2026-12-20',
                    ].map(date =>
                        repo.upsertDailySnapshot(
                            date,
                            [item('cpi:2026-11')],
                            NOW
                        )
                    )
                );

                const rows = await repo.readSeries('cpi:2026-11', 6, NOW);

                // 6일 창은 12-15 ~ 12-20이다. 12-14는 창 밖 하루 앞이다.
                expect(rows.map(row => row.asOfDate)).toEqual([
                    '2026-12-15',
                    '2026-12-17',
                    '2026-12-20',
                ]);
            });

            it('다른 대상의 행은 섞이지 않는다', async () => {
                await repo.upsertDailySnapshot(
                    '2026-12-20',
                    [item('cpi:2026-11'), item('payrolls:2026-11')],
                    NOW
                );

                const rows = await repo.readSeries('cpi:2026-11', 3, NOW);

                expect(rows.map(row => row.subject)).toEqual(['cpi:2026-11']);
            });
        });

        describe('weekAgo', () => {
            const seed = (dates: readonly string[]) =>
                Promise.all(
                    dates.map(date =>
                        repo.upsertDailySnapshot(
                            date,
                            [item('cpi:2026-11')],
                            NOW
                        )
                    )
                );

            it('정확히 7일 전 행을 돌려준다', async () => {
                await seed(['2026-12-13', '2026-12-20']);

                const rows = await repo.weekAgo('cpi:2026-11', NOW);

                expect(rows.map(row => row.asOfDate)).toEqual(['2026-12-13']);
            });

            it('7일 전이 비면 8~10일 전 중 가장 최근 날짜를 쓴다', async () => {
                await seed(['2026-12-10', '2026-12-12']);

                const rows = await repo.weekAgo('cpi:2026-11', NOW);

                expect(rows.map(row => row.asOfDate)).toEqual(['2026-12-12']);
            });

            it('6일 전(너무 가까움)과 11일 전(너무 멂)은 쓰지 않는다', async () => {
                await seed(['2026-12-14', '2026-12-09']);

                expect(await repo.weekAgo('cpi:2026-11', NOW)).toEqual([]);
            });

            it('그날의 모든 출처 행을 함께 돌려준다', async () => {
                await repo.upsertDailySnapshot(
                    '2026-12-13',
                    [
                        item('fomc:2027-01-27', { source: 'kalshi' }),
                        item('fomc:2027-01-27', { source: 'polymarket' }),
                    ],
                    NOW
                );

                const rows = await repo.weekAgo('fomc:2027-01-27', NOW);

                expect(rows.map(row => row.source)).toEqual([
                    'kalshi',
                    'polymarket',
                ]);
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
                expect(await repo.readOutcome('cpi:2026-11')).toEqual(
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
                expect((await repo.readOutcome('cpi:2026-11'))?.actual).toBe(
                    3.1
                );
            });

            it('기록이 없는 대상은 null이다', async () => {
                expect(await repo.readOutcome('cpi:2026-11')).toBeNull();
            });

            it('판정 불가(null)와 반응 없음(null)을 그대로 저장한다', async () => {
                await repo.recordOutcome(
                    outcomeRecord('gdp:2026-12-23', {
                        hitBucket: null,
                        expected: null,
                        indexReaction: null,
                    })
                );

                expect(await repo.readOutcome('gdp:2026-12-23')).toMatchObject({
                    hitBucket: null,
                    expected: null,
                    indexReaction: null,
                });
            });
        });
    }
);
