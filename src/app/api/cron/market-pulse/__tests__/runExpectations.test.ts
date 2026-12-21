import type { MacroSnapshotRow } from '@/entities/macro-snapshot/model';
import type { LoadedExpectations } from '@/entities/market-expectations/api/loadExpectations';
import {
    EMPTY_HEALTH,
    type HealthUnitKey,
    type SourceHealthState,
} from '@/entities/market-expectations/lib/sourceHealth';
import type {
    ExpectationSnapshotRow,
    ExpectationSourceGroup,
    MarketExpectation,
    SourceStatus,
} from '@/entities/market-expectations/model';
import { runExpectations } from '../runExpectations';
import type { ExpectationsDeps, MarketPulseDeps } from '../types';

const HOURLY = new Date('2026-12-10T12:05:00Z');
const OFF_HOUR = new Date('2026-12-10T12:20:00Z');
const DAILY = new Date('2026-12-10T22:05:00Z');

const statusOk = (group: ExpectationSourceGroup): SourceStatus => ({
    group,
    ok: true,
    detail: null,
});
const ALL_OK: SourceStatus[] = [
    'zq',
    'kalshi',
    'polymarket',
    'fred',
    'cftc',
    'deribit',
    'funding',
].map(group => statusOk(group as ExpectationSourceGroup));

function item(
    subject: string,
    overrides: Partial<MarketExpectation> = {}
): MarketExpectation {
    return {
        family: 'policy_rate',
        subject,
        market: 'us',
        source: 'kalshi',
        sourceKind: 'prediction_market',
        outcomes: null,
        scalar: { value: 1, unit: 'percent' },
        resolvesAt: null,
        liquidity: { volume24hUsd: null, openInterest: null, spread: null },
        quality: 'ok',
        question: null,
        sourceRef: subject,
        asOf: HOURLY.toISOString(),
        primary: true,
        ...overrides,
    };
}

const FRED_ITEM = item('fred:CPIAUCSL', {
    family: 'macro_print',
    source: 'fred',
    sourceKind: 'bond_market',
});

/** 항상 항목이 있어야 하는 단위마다 한 건씩. */
const ALL_GROUP_ITEMS = [
    item('zq:2027-01', { source: 'zq', sourceKind: 'futures' }),
    FRED_ITEM,
    item('cftc:13874A', {
        family: 'positioning',
        source: 'cftc',
        sourceKind: 'cftc',
    }),
    item('dvol:btc', {
        family: 'crypto_derivs',
        source: 'deribit',
        sourceKind: 'derivatives',
    }),
    item('funding:btc', {
        family: 'crypto_derivs',
        source: 'binance',
        sourceKind: 'derivatives',
    }),
];

const ZQ_RAW = {
    asOf: HOURLY.toISOString(),
    contracts: [],
    missing: [],
};

function loaded(
    overrides: Partial<LoadedExpectations> = {}
): LoadedExpectations {
    return {
        items: [
            item('fomc:2027-01-27'),
            item('zq:2027-01', { source: 'zq', sourceKind: 'futures' }),
            item('cpi:2026-11', { family: 'macro_print' }),
        ],
        statuses: ALL_OK,
        freshZqRaw: ZQ_RAW,
        ...overrides,
    };
}

function memoryHealth() {
    const store = new Map<HealthUnitKey, SourceHealthState>();
    return {
        store,
        read: vi.fn(
            async (unit: HealthUnitKey) => store.get(unit) ?? EMPTY_HEALTH
        ),
        write: vi.fn(async (unit: HealthUnitKey, state: SourceHealthState) => {
            store.set(unit, state);
        }),
    };
}

function candidate(
    overrides: Partial<ExpectationSnapshotRow> = {}
): ExpectationSnapshotRow {
    return {
        asOfDate: '2026-12-14',
        family: 'macro_print',
        subject: 'cpi-yoy:2026-11',
        market: 'us',
        source: 'kalshi',
        sourceKind: 'prediction_market',
        outcomes: [
            {
                key: 'lt:3',
                label: null,
                bounds: { lower: null, upper: 3 },
                prob: 0.2,
            },
            {
                key: 'b:3-3.1',
                label: null,
                bounds: { lower: 3, upper: 3.1 },
                prob: 0.6,
            },
            {
                key: 'gt:3.1',
                label: null,
                bounds: { lower: 3.1, upper: null },
                prob: 0.2,
            },
        ],
        scalar: null,
        liquidity: { volume24hUsd: 9_000, openInterest: 40_000, spread: 0.02 },
        quality: 'ok',
        question: null,
        sourceRef: 'KXCPIYOY-26NOV',
        resolvesAt: new Date('2026-12-15T13:30:00Z'),
        capturedAt: new Date('2026-12-14T22:05:00Z'),
        ...overrides,
    };
}

const CPI_RELEASE = {
    dateEt: '2026-12-15 13:30:00',
    event: 'Inflation Rate YoY (Nov)',
    actual: 3.05,
    unit: '%',
};

/** 발표 직전 슬롯(13:15)과 +60분 슬롯(14:30)의 S&P 500 시세. 다른 지표는 슬롯이 없다. */
const spxSlot = (slot: string, price: number): MacroSnapshotRow => ({
    slotAt: new Date(slot),
    instrument: '^GSPC',
    price,
    changePct: null,
    quoteAt: null,
    source: 'fmp',
});
const SPX_POINTS: MacroSnapshotRow[] = [
    spxSlot('2026-12-15T13:15:00Z', 100),
    spxSlot('2026-12-15T14:30:00Z', 99),
];

function makeDeps(
    overrides: Partial<ExpectationsDeps> = {},
    notify: MarketPulseDeps['notify'] = vi.fn(async () => true)
) {
    const health = memoryHealth();
    const expectations: ExpectationsDeps = {
        isEnabled: () => true,
        load: vi.fn(async () => loaded()),
        cache: {
            readLatest: vi.fn(async () => null),
            writeLatest: vi.fn(async () => true),
            writeZqRaw: vi.fn(async () => true),
        },
        repo: {
            upsertDailySnapshot: vi.fn(async (_date, items) => items.length),
            listGroupsWrittenOn: vi.fn(
                async () => new Set<ExpectationSourceGroup>()
            ),
            listPendingOutcomeCandidates: vi.fn(async () => []),
            recordOutcome: vi.fn(async () => true),
        },
        health,
        alertSlot: {
            claim: vi.fn(async () => true),
            release: vi.fn(async () => {}),
        },
        bucketStore: {
            read: vi.fn(async () => null),
            write: vi.fn(async () => {}),
        },
        revalidateIfBucketChanged: vi.fn(() => true),
        announcedSince: vi.fn(async () => []),
        readMacroRange: vi.fn(async () => []),
        ...overrides,
    };
    return { deps: { expectations, notify }, expectations, health, notify };
}

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

const warnMessages = (): string[] =>
    vi.mocked(console.warn).mock.calls.map(call => String(call[0]));
const errorMessages = (): string[] =>
    vi.mocked(console.error).mock.calls.map(call => String(call[0]));

describe('runExpectations: 켜짐·스케줄', () => {
    it('킬 스위치가 꺼지면 아무 요청도 하지 않는다', async () => {
        const { deps, expectations } = makeDeps({ isEnabled: () => false });

        const result = await runExpectations(deps, HOURLY);

        expect(result).toEqual({ status: 'skipped', reason: 'disabled' });
        expect(expectations.load).not.toHaveBeenCalled();
        expect(
            expectations.repo.listPendingOutcomeCandidates
        ).not.toHaveBeenCalled();
    });

    it('시간당이 아닌 tick은 아무것도 받지 않는다', async () => {
        const { deps, expectations } = makeDeps();

        const result = await runExpectations(deps, OFF_HOUR);

        expect(expectations.load).not.toHaveBeenCalled();
        expect(result).toMatchObject({
            status: 'ok',
            refresh: { status: 'skipped' },
            daily: { status: 'skipped' },
            outcomes: { status: 'skipped' },
        });
    });

    it('22시 전에는 오늘 쓰인 단위를 조회하지 않는다', async () => {
        const { deps, expectations } = makeDeps();

        await runExpectations(deps, HOURLY);

        expect(expectations.repo.listGroupsWrittenOn).not.toHaveBeenCalled();
    });
});

const KALSHI_FOMC = item('fomc:2027-01-27', {
    outcomes: [
        { key: 'H0', label: null, prob: 0.62 },
        { key: 'C25', label: null, prob: 0.38 },
    ],
    scalar: null,
});

describe('runExpectations: 구간 변화 재검증', () => {
    it('저장된 서명과 이번 서명을 비교해 부르고, 부른 뒤에 이번 서명을 저장한다', async () => {
        const stored = { 'kalshi:fomc:2027-01-27:H0': 60 };
        const order: string[] = [];
        const { deps, expectations } = makeDeps({
            load: vi.fn(async () => loaded({ items: [KALSHI_FOMC] })),
            bucketStore: {
                read: vi.fn(async () => stored),
                write: vi.fn(async () => {
                    order.push('write');
                }),
            },
            revalidateIfBucketChanged: vi.fn(() => {
                order.push('revalidate');
                return true;
            }),
        });

        const result = await runExpectations(deps, HOURLY);

        const next = {
            'kalshi:fomc:2027-01-27:H0': 60,
            'kalshi:fomc:2027-01-27:C25': 40,
        };
        expect(expectations.revalidateIfBucketChanged).toHaveBeenCalledWith(
            stored,
            next
        );
        expect(expectations.bucketStore.write).toHaveBeenCalledWith(next);
        expect(order).toEqual(['revalidate', 'write']);
        expect(result).toMatchObject({ refresh: { bucketChanged: true } });
    });

    it('구간이 그대로면 바뀌지 않았다고 보고한다', async () => {
        const { deps } = makeDeps({
            load: vi.fn(async () => loaded({ items: [KALSHI_FOMC] })),
            revalidateIfBucketChanged: vi.fn(() => false),
        });

        const result = await runExpectations(deps, HOURLY);

        expect(result).toMatchObject({
            refresh: { status: 'ok', bucketChanged: false },
        });
    });

    it('무효화가 던지면 서명을 저장하지 않아 다음 tick이 다시 시도하고, 수집은 성공으로 남는다', async () => {
        const { deps, expectations } = makeDeps({
            revalidateIfBucketChanged: vi.fn(() => {
                throw new Error('revalidate boom');
            }),
        });

        const result = await runExpectations(deps, HOURLY);

        expect(expectations.bucketStore.write).not.toHaveBeenCalled();
        expect(result).toMatchObject({
            refresh: { status: 'ok', bucketChanged: false },
        });
        expect(errorMessages()).toContain(
            '[market-pulse] expectations bucket revalidate failed:'
        );
    });

    it('서명 저장소를 못 읽어 던져도 수집은 성공으로 남는다', async () => {
        const { deps } = makeDeps({
            bucketStore: {
                read: vi.fn(async () => {
                    throw new Error('redis down');
                }),
                write: vi.fn(async () => {}),
            },
        });

        const result = await runExpectations(deps, HOURLY);

        expect(result).toMatchObject({
            refresh: { status: 'ok', bucketChanged: false },
        });
    });

    it('시간당 tick이 아니면 서명을 읽지도 쓰지도 않는다', async () => {
        const { deps, expectations } = makeDeps();

        await runExpectations(deps, OFF_HOUR);

        expect(expectations.bucketStore.read).not.toHaveBeenCalled();
        expect(expectations.revalidateIfBucketChanged).not.toHaveBeenCalled();
    });
});

describe('runExpectations: 시간당 새로 받기', () => {
    it('가족마다 최신값을 같은 asOf로 쓴다', async () => {
        const { deps, expectations } = makeDeps();

        const result = await runExpectations(deps, HOURLY);

        expect(expectations.cache.writeLatest).toHaveBeenCalledTimes(2);
        expect(expectations.cache.writeLatest).toHaveBeenCalledWith(
            'policy_rate',
            {
                asOf: HOURLY.toISOString(),
                items: [
                    expect.objectContaining({ subject: 'fomc:2027-01-27' }),
                    expect.objectContaining({ subject: 'zq:2027-01' }),
                ],
            }
        );
        expect(expectations.cache.writeLatest).toHaveBeenCalledWith(
            'macro_print',
            {
                asOf: HOURLY.toISOString(),
                items: [expect.objectContaining({ subject: 'cpi:2026-11' })],
            }
        );
        expect(result).toMatchObject({
            refresh: {
                status: 'ok',
                families: ['policy_rate', 'macro_print'],
                failedSources: [],
                bucketChanged: true,
            },
        });
    });

    it('새 ZQ 원본이 있으면 마지막 정상본으로 저장한다', async () => {
        const { deps, expectations } = makeDeps();

        await runExpectations(deps, HOURLY);

        expect(expectations.cache.writeZqRaw).toHaveBeenCalledWith(ZQ_RAW);
    });

    it('ZQ를 새로 받지 못했으면 마지막 정상본을 덮지 않는다', async () => {
        const { deps, expectations } = makeDeps({
            load: vi.fn(async () => loaded({ freshZqRaw: null })),
        });

        await runExpectations(deps, HOURLY);

        expect(expectations.cache.writeZqRaw).not.toHaveBeenCalled();
    });

    it('항목이 없는 가족은 쓰지 않는다(이전 값이 TTL까지 남는다)', async () => {
        const { deps, expectations } = makeDeps({
            load: vi.fn(async () =>
                loaded({
                    items: [item('cpi:2026-11', { family: 'macro_print' })],
                })
            ),
        });

        await runExpectations(deps, HOURLY);

        expect(expectations.cache.writeLatest).toHaveBeenCalledTimes(1);
        expect(expectations.cache.writeLatest).toHaveBeenCalledWith(
            'macro_print',
            expect.anything()
        );
    });

    it('실패한 단위의 직전 항목은 원래 asOf 그대로 새 항목 뒤에 이어 붙인다', async () => {
        const previousAsOf = '2026-12-10T11:05:00.000Z';
        const previousKalshi = item('cpi:2026-11', {
            family: 'macro_print',
            asOf: previousAsOf,
        });
        const previousFred = item('fred:CPIAUCSL', {
            family: 'macro_print',
            source: 'fred',
            asOf: previousAsOf,
        });
        const { deps, expectations } = makeDeps({
            load: vi.fn(async () =>
                loaded({
                    items: [
                        item('fred:CPIAUCSL', {
                            family: 'macro_print',
                            source: 'fred',
                        }),
                    ],
                    statuses: [
                        statusOk('fred'),
                        { group: 'kalshi', ok: false, detail: 'KXCPI:http' },
                    ],
                })
            ),
        });
        vi.mocked(expectations.cache.readLatest).mockResolvedValue({
            asOf: previousAsOf,
            items: [previousKalshi, previousFred],
        });

        await runExpectations(deps, HOURLY);

        expect(expectations.cache.writeLatest).toHaveBeenCalledWith(
            'macro_print',
            {
                asOf: HOURLY.toISOString(),
                items: [
                    expect.objectContaining({
                        source: 'fred',
                        asOf: HOURLY.toISOString(),
                    }),
                    expect.objectContaining({
                        source: 'kalshi',
                        asOf: previousAsOf,
                    }),
                ],
            }
        );
    });

    it('실패한 단위의 직전 항목 중 이번에 다시 받은 것은 이어 붙이지 않는다', async () => {
        const previousAsOf = '2026-12-10T11:05:00.000Z';
        const fresh = item('cpi:2026-11', { family: 'macro_print' });
        const { deps, expectations } = makeDeps({
            load: vi.fn(async () =>
                loaded({
                    items: [fresh],
                    statuses: [
                        { group: 'kalshi', ok: false, detail: 'KXCPI:http' },
                    ],
                })
            ),
        });
        vi.mocked(expectations.cache.readLatest).mockResolvedValue({
            asOf: previousAsOf,
            items: [{ ...fresh, asOf: previousAsOf }],
        });

        await runExpectations(deps, HOURLY);

        expect(expectations.cache.writeLatest).toHaveBeenCalledWith(
            'macro_print',
            { asOf: HOURLY.toISOString(), items: [fresh] }
        );
    });

    it('실패하지 않은 단위의 직전 항목은 이번에 빠졌어도 이어 붙이지 않는다', async () => {
        const previousAsOf = '2026-12-10T11:05:00.000Z';
        const { deps, expectations } = makeDeps({
            load: vi.fn(async () =>
                loaded({
                    items: [item('cpi:2026-11', { family: 'macro_print' })],
                    statuses: [
                        statusOk('fred'),
                        { group: 'polymarket', ok: false, detail: 'fed:http' },
                    ],
                })
            ),
        });
        vi.mocked(expectations.cache.readLatest).mockResolvedValue({
            asOf: previousAsOf,
            items: [
                item('fred:CPIAUCSL', {
                    family: 'macro_print',
                    source: 'fred',
                    asOf: previousAsOf,
                }),
            ],
        });

        await runExpectations(deps, HOURLY);

        expect(expectations.cache.writeLatest).toHaveBeenCalledWith(
            'macro_print',
            {
                asOf: HOURLY.toISOString(),
                items: [expect.objectContaining({ subject: 'cpi:2026-11' })],
            }
        );
    });

    it('실패한 소스가 있으면 이름과 사유를 경고로 남긴다', async () => {
        const { deps } = makeDeps({
            load: vi.fn(async () =>
                loaded({
                    statuses: [
                        { group: 'kalshi', ok: false, detail: 'KXCPI:http' },
                        { group: 'fred', ok: false, detail: null },
                    ],
                })
            ),
        });

        await runExpectations(deps, HOURLY);

        expect(warnMessages()).toContain(
            '[market-pulse] expectations source failures: kalshi(KXCPI:http) fred()'
        );
    });

    it('실패한 소스가 없으면 소스 실패 경고를 남기지 않는다', async () => {
        const { deps } = makeDeps();

        await runExpectations(deps, HOURLY);

        expect(
            warnMessages().filter(message =>
                message.includes('source failures')
            )
        ).toEqual([]);
    });

    it('실패한 단위가 없으면 직전 값을 읽지 않는다', async () => {
        const { deps, expectations } = makeDeps();

        await runExpectations(deps, HOURLY);

        expect(expectations.cache.readLatest).not.toHaveBeenCalled();
    });

    it('실패한 소스는 결과에 이름이 실린다', async () => {
        const { deps } = makeDeps({
            load: vi.fn(async () =>
                loaded({
                    statuses: [
                        statusOk('zq'),
                        { group: 'kalshi', ok: false, detail: 'KXCPI:http' },
                    ],
                })
            ),
        });

        const result = await runExpectations(deps, HOURLY);

        expect(result).toMatchObject({
            refresh: { failedSources: ['kalshi'] },
        });
    });
});

describe('runExpectations: 일일 스냅샷', () => {
    it('22시 이후 첫 tick에서 오늘(UTC) 날짜로 모든 항목을 쓴다', async () => {
        const { deps, expectations } = makeDeps();

        const result = await runExpectations(deps, DAILY);

        expect(expectations.repo.upsertDailySnapshot).toHaveBeenCalledWith(
            '2026-12-10',
            expect.arrayContaining([
                expect.objectContaining({ subject: 'fomc:2027-01-27' }),
                expect.objectContaining({ subject: 'zq:2027-01' }),
                expect.objectContaining({ subject: 'cpi:2026-11' }),
            ]),
            DAILY
        );
        expect(result).toMatchObject({ daily: { status: 'ok', written: 3 } });
    });

    it('오늘 모든 단위가 이미 쓰였으면 다시 쓰지 않는다', async () => {
        const { deps, expectations } = makeDeps();
        vi.mocked(expectations.repo.listGroupsWrittenOn).mockResolvedValue(
            new Set<ExpectationSourceGroup>([
                'zq',
                'kalshi',
                'polymarket',
                'fred',
                'cftc',
                'deribit',
            ])
        );

        const result = await runExpectations(deps, DAILY);

        expect(expectations.repo.upsertDailySnapshot).not.toHaveBeenCalled();
        expect(result).toMatchObject({ daily: { status: 'skipped' } });
    });

    it('새로 받지 못한 ZQ(마지막 정상본)는 오늘 행으로 남기지 않는다', async () => {
        const { deps, expectations } = makeDeps({
            load: vi.fn(async () => loaded({ freshZqRaw: null })),
        });

        await runExpectations(deps, DAILY);

        expect(expectations.repo.upsertDailySnapshot).toHaveBeenCalledWith(
            '2026-12-10',
            [
                expect.objectContaining({ subject: 'fomc:2027-01-27' }),
                expect.objectContaining({ subject: 'cpi:2026-11' }),
            ],
            DAILY
        );
    });

    it('오늘 쓰인 단위를 읽지 못하면 아직 안 쓴 것으로 보고 쓴다', async () => {
        const { deps, expectations } = makeDeps();
        vi.mocked(expectations.repo.listGroupsWrittenOn).mockRejectedValue(
            new Error('db down')
        );

        const result = await runExpectations(deps, DAILY);

        expect(expectations.repo.upsertDailySnapshot).toHaveBeenCalledTimes(1);
        expect(result).toMatchObject({ daily: { status: 'ok' } });
    });

    it('쓰기가 던지면 일일만 실패하고 새로 받기는 그대로다', async () => {
        const { deps, expectations } = makeDeps();
        vi.mocked(expectations.repo.upsertDailySnapshot).mockRejectedValue(
            new Error('insert failed')
        );

        const result = await runExpectations(deps, DAILY);

        expect(result).toMatchObject({
            refresh: { status: 'ok' },
            daily: { status: 'failed', error: 'insert failed' },
        });
        expect(expectations.cache.writeLatest).toHaveBeenCalled();
    });
});

describe('runExpectations: 수집이 던지면', () => {
    it('새로 받기와 일일은 실패하지만 결과 기록은 계속된다', async () => {
        const { deps, expectations } = makeDeps({
            load: vi.fn(async () => {
                throw new Error('load exploded');
            }),
        });

        const result = await runExpectations(deps, DAILY);

        expect(result).toMatchObject({
            refresh: { status: 'failed', error: 'load exploded' },
            daily: { status: 'failed', error: 'load exploded' },
            outcomes: { status: 'ok', recorded: 0 },
        });
        expect(expectations.repo.upsertDailySnapshot).not.toHaveBeenCalled();
        expect(
            expectations.repo.listPendingOutcomeCandidates
        ).toHaveBeenCalled();
    });
});

describe('runExpectations: 소스 건강과 알림', () => {
    const hoursBefore = (hours: number) =>
        new Date(HOURLY.getTime() - hours * 3_600_000).toISOString();

    it('성공한 단위는 마지막 정상을, 실패한 단위는 실패 시작을 남긴다', async () => {
        const { deps, health } = makeDeps({
            load: vi.fn(async () =>
                loaded({
                    items: [FRED_ITEM],
                    statuses: [
                        statusOk('fred'),
                        { group: 'kalshi', ok: false, detail: 'KXCPI:http' },
                    ],
                })
            ),
        });

        await runExpectations(deps, HOURLY);

        // FRED는 시리즈마다 잰다.
        expect(health.store.get('fred:T10YIE')).toEqual({
            lastOkAt: HOURLY.toISOString(),
            failingSince: null,
        });
        expect(health.store.has('fred')).toBe(false);
        expect(health.store.get('kalshi')).toEqual({
            lastOkAt: null,
            failingSince: HOURLY.toISOString(),
        });
    });

    it('FRED 시리즈 하나만 빠지면 그 시리즈만 실패로 남기고 나머지는 정상으로 갱신한다', async () => {
        const { deps, health } = makeDeps({
            load: vi.fn(async () =>
                loaded({
                    items: [FRED_ITEM],
                    statuses: [
                        {
                            group: 'fred',
                            ok: false,
                            detail: 'T10YIE:http:403',
                            failedParts: ['T10YIE'],
                        },
                    ],
                })
            ),
        });
        health.store.set('fred:EFFR', {
            lastOkAt: hoursBefore(40),
            failingSince: hoursBefore(39),
        });

        await runExpectations(deps, HOURLY);

        expect(health.store.get('fred:T10YIE')).toEqual({
            lastOkAt: null,
            failingSince: HOURLY.toISOString(),
        });
        expect(health.store.get('fred:EFFR')).toEqual({
            lastOkAt: HOURLY.toISOString(),
            failingSince: null,
        });
    });

    it('24시간 넘게 빠진 FRED 시리즈는 그 시리즈 이름으로만 알린다', async () => {
        const { deps, health, notify } = makeDeps({
            load: vi.fn(async () =>
                loaded({
                    items: [FRED_ITEM],
                    statuses: [
                        {
                            group: 'fred',
                            ok: false,
                            detail: 'T10YIE:http:403',
                            failedParts: ['T10YIE'],
                        },
                    ],
                })
            ),
        });
        health.store.set('fred:T10YIE', {
            lastOkAt: hoursBefore(45),
            failingSince: hoursBefore(44),
        });

        const result = await runExpectations(deps, HOURLY);

        expect(notify).toHaveBeenCalledWith(
            expect.objectContaining({
                text: expect.stringContaining(
                    'FRED T10YIE: 마지막 정상 이후 45시간째'
                ),
            })
        );
        expect(result).toMatchObject({
            alert: { status: 'ok', staleSources: ['fred:T10YIE'], sent: true },
        });
    });

    it('항상 항목이 있어야 하는 단위가 0건이면 호출이 성공해도 실패로 센다', async () => {
        const { deps, health } = makeDeps({
            load: vi.fn(async () =>
                loaded({
                    items: [item('fomc:2027-01-27')],
                    statuses: [statusOk('fred'), statusOk('kalshi')],
                })
            ),
        });

        await runExpectations(deps, HOURLY);

        expect(health.store.get('fred:EFFR')).toEqual({
            lastOkAt: null,
            failingSince: HOURLY.toISOString(),
        });
        expect(health.store.get('kalshi')?.failingSince).toBeNull();
    });

    it('24시간 넘게 실패한 소스가 있으면 운영자에게 한 통 보낸다', async () => {
        const { deps, health, notify, expectations } = makeDeps({
            load: vi.fn(async () =>
                loaded({
                    statuses: [
                        { group: 'polymarket', ok: false, detail: 'fed:http' },
                    ],
                })
            ),
        });
        health.store.set('polymarket', {
            lastOkAt: hoursBefore(30),
            failingSince: hoursBefore(29),
        });

        const result = await runExpectations(deps, HOURLY);

        expect(notify).toHaveBeenCalledTimes(1);
        expect(notify).toHaveBeenCalledWith(
            expect.objectContaining({
                subject: expect.stringContaining('시장 기대'),
                text: expect.stringContaining('Polymarket'),
            })
        );
        expect(expectations.alertSlot.claim).toHaveBeenCalledWith(HOURLY);
        expect(result).toMatchObject({
            alert: { status: 'ok', staleSources: ['polymarket'], sent: true },
        });
    });

    it('ZQ는 26시간이 지나야 알린다(25시간째는 조용하다)', async () => {
        const { deps, health, notify } = makeDeps({
            load: vi.fn(async () =>
                loaded({
                    statuses: [{ group: 'zq', ok: false, detail: 'http' }],
                })
            ),
        });
        health.store.set('zq', {
            lastOkAt: hoursBefore(25),
            failingSince: hoursBefore(24),
        });

        await runExpectations(deps, HOURLY);

        expect(notify).not.toHaveBeenCalled();
    });

    it('오늘 이미 알렸으면(자리를 못 잡으면) 보내지 않는다', async () => {
        const { deps, health, notify, expectations } = makeDeps({
            load: vi.fn(async () =>
                loaded({
                    statuses: [{ group: 'fred', ok: false, detail: 'x' }],
                })
            ),
            alertSlot: {
                claim: vi.fn(async () => false),
                release: vi.fn(async () => {}),
            },
        });
        health.store.set('fred:EFFR', {
            lastOkAt: hoursBefore(40),
            failingSince: hoursBefore(39),
        });

        const result = await runExpectations(deps, HOURLY);

        expect(expectations.alertSlot.claim).toHaveBeenCalled();
        expect(notify).not.toHaveBeenCalled();
        expect(result).toMatchObject({ alert: { sent: false } });
    });

    it('메일이 나가지 못하면 자리를 돌려줘 다음 tick이 다시 시도한다', async () => {
        const { deps, health, expectations } = makeDeps(
            {
                load: vi.fn(async () =>
                    loaded({
                        statuses: [{ group: 'fred', ok: false, detail: 'x' }],
                    })
                ),
            },
            vi.fn(async () => false)
        );
        health.store.set('fred:EFFR', {
            lastOkAt: hoursBefore(40),
            failingSince: hoursBefore(39),
        });

        const result = await runExpectations(deps, HOURLY);

        expect(expectations.alertSlot.release).toHaveBeenCalledWith(HOURLY);
        expect(result).toMatchObject({ alert: { sent: false } });
    });

    it('여러 소스가 동시에 낡아도 메일은 한 통이다', async () => {
        const { deps, health, notify } = makeDeps({
            load: vi.fn(async () =>
                loaded({
                    statuses: [
                        { group: 'fred', ok: false, detail: 'x' },
                        { group: 'cftc', ok: false, detail: 'y' },
                    ],
                })
            ),
        });
        for (const unit of ['fred:EFFR', 'cftc'] as const) {
            health.store.set(unit, {
                lastOkAt: hoursBefore(40),
                failingSince: hoursBefore(39),
            });
        }

        await runExpectations(deps, HOURLY);

        expect(notify).toHaveBeenCalledTimes(1);
        expect(notify).toHaveBeenCalledWith(
            expect.objectContaining({
                text: expect.stringMatching(/FRED[\s\S]*CFTC/),
            })
        );
    });

    it('수집이 꺼진 코인 파생 단위는 옛 실패 기록이 남아 있어도 알리지 않는다', async () => {
        const { deps, health, notify } = makeDeps({
            load: vi.fn(async () => loaded({ items: ALL_GROUP_ITEMS })),
        });
        for (const group of ['deribit', 'funding'] as const) {
            health.store.set(group, {
                lastOkAt: hoursBefore(100),
                failingSince: hoursBefore(99),
            });
        }

        const result = await runExpectations(deps, HOURLY);

        expect(notify).not.toHaveBeenCalled();
        expect(result).toMatchObject({
            alert: { status: 'ok', staleSources: [] },
        });
    });

    it('정상이던 소스는 오래 전 일이라도 알리지 않는다', async () => {
        const { deps, health, notify } = makeDeps({
            load: vi.fn(async () => loaded({ items: ALL_GROUP_ITEMS })),
        });
        health.store.set('fred:EFFR', {
            lastOkAt: hoursBefore(100),
            failingSince: null,
        });

        await runExpectations(deps, HOURLY);

        expect(notify).not.toHaveBeenCalled();
    });
});

describe('runExpectations: 결과 기록', () => {
    const AFTER_SETTLE = new Date('2026-12-15T15:05:00Z');

    function withCpiRelease(overrides: Partial<ExpectationsDeps> = {}) {
        return makeDeps({
            repo: {
                upsertDailySnapshot: vi.fn(async () => 0),
                listGroupsWrittenOn: vi.fn(
                    async () => new Set<ExpectationSourceGroup>()
                ),
                listPendingOutcomeCandidates: vi.fn(async () => [candidate()]),
                recordOutcome: vi.fn(async () => true),
            },
            announcedSince: vi.fn(async () => [CPI_RELEASE]),
            readMacroRange: vi.fn(async (instrument: string) =>
                instrument === '^GSPC' ? SPX_POINTS : []
            ),
            ...overrides,
        });
    }

    it('발표가 나온 대상의 결과를 발표값·적중·+60분 반응과 함께 기록한다', async () => {
        const { deps, expectations } = withCpiRelease();

        const result = await runExpectations(deps, AFTER_SETTLE);

        expect(expectations.repo.recordOutcome).toHaveBeenCalledWith({
            subject: 'cpi-yoy:2026-11',
            resolvedAt: new Date('2026-12-15T13:30:00Z'),
            actual: 3.05,
            unit: '%',
            hitBucket: true,
            expected: expect.objectContaining({
                source: 'kalshi',
                asOfDate: '2026-12-14',
            }),
            indexReaction: { '^GSPC': { change: -1, unit: 'pct' } },
        });
        expect(result).toMatchObject({
            outcomes: { status: 'ok', recorded: 1 },
        });
        // 시세가 없는 지표는 오류가 아니라 조용히 빠진다.
        expect(errorMessages()).toEqual([]);
    });

    it('반응을 하나도 못 읽어도 결과는 반응 없이 기록한다', async () => {
        const { deps, expectations } = withCpiRelease({
            readMacroRange: vi.fn(async () => []),
        });

        const result = await runExpectations(deps, AFTER_SETTLE);

        expect(expectations.repo.recordOutcome).toHaveBeenCalledWith(
            expect.objectContaining({ indexReaction: null })
        );
        expect(result).toMatchObject({ outcomes: { recorded: 1 } });
        expect(errorMessages()).toEqual([]);
    });

    it('정산 시각이 없는 후보는 캘린더와 맞추지 않고 건너뛴다', async () => {
        const { deps, expectations } = withCpiRelease({
            repo: {
                upsertDailySnapshot: vi.fn(async () => 0),
                listGroupsWrittenOn: vi.fn(
                    async () => new Set<ExpectationSourceGroup>()
                ),
                listPendingOutcomeCandidates: vi.fn(async () => [
                    candidate({ resolvesAt: null }),
                ]),
                recordOutcome: vi.fn(async () => true),
            },
        });

        const result = await runExpectations(deps, AFTER_SETTLE);

        expect(expectations.repo.recordOutcome).not.toHaveBeenCalled();
        expect(result).toMatchObject({ outcomes: { recorded: 0 } });
        expect(errorMessages()).toEqual([]);
    });

    it('캘린더는 6일 전부터 읽는다', async () => {
        const { deps, expectations } = withCpiRelease();

        await runExpectations(deps, AFTER_SETTLE);

        expect(expectations.announcedSince).toHaveBeenCalledWith(
            '2026-12-09 15:05:00'
        );
    });

    // 발표 12:50 → 정산 +75분은 14:05. 시간당 tick(분 < 15)에 걸리도록 잡은 시각이다.
    const EARLY_RELEASE_AT = new Date('2026-12-15T12:50:00Z');
    const earlyRelease = () =>
        withCpiRelease({
            repo: {
                upsertDailySnapshot: vi.fn(async () => 0),
                listGroupsWrittenOn: vi.fn(
                    async () => new Set<ExpectationSourceGroup>()
                ),
                listPendingOutcomeCandidates: vi.fn(async () => [
                    candidate({ resolvesAt: EARLY_RELEASE_AT }),
                ]),
                recordOutcome: vi.fn(async () => true),
            },
            announcedSince: vi.fn(async () => [
                { ...CPI_RELEASE, dateEt: '2026-12-15 12:50:00' },
            ]),
        });

    it('발표 +75분 정각부터 기록한다(1초 전에는 아직이다)', async () => {
        const early = earlyRelease();
        await runExpectations(early.deps, new Date('2026-12-15T14:04:59Z'));
        expect(early.expectations.repo.recordOutcome).not.toHaveBeenCalled();

        const exact = earlyRelease();
        const result = await runExpectations(
            exact.deps,
            new Date('2026-12-15T14:05:00Z')
        );
        expect(exact.expectations.repo.recordOutcome).toHaveBeenCalledTimes(1);
        expect(result).toMatchObject({ outcomes: { recorded: 1 } });
    });

    it('정산 +75분이 되기 전에는 맞는 발표가 없어도 경고하지 않고, 정각부터 경고한다', async () => {
        const subject = 'payrolls:2026-11';
        const { deps } = withCpiRelease({
            repo: {
                upsertDailySnapshot: vi.fn(async () => 0),
                listGroupsWrittenOn: vi.fn(
                    async () => new Set<ExpectationSourceGroup>()
                ),
                listPendingOutcomeCandidates: vi.fn(async () => [
                    candidate({ subject, resolvesAt: EARLY_RELEASE_AT }),
                ]),
                recordOutcome: vi.fn(async () => true),
            },
            announcedSince: vi.fn(async () => []),
        });
        const unmatched = () =>
            warnMessages().filter(
                message =>
                    message.includes('no calendar match') &&
                    message.includes(subject)
            );

        await runExpectations(deps, new Date('2026-12-15T14:04:59Z'));
        expect(unmatched()).toHaveLength(0);

        await runExpectations(deps, new Date('2026-12-15T14:05:00Z'));
        expect(unmatched()).toHaveLength(1);
    });

    it('발표 +75분이 지나기 전에는 기록하지 않는다(반응 슬롯이 아직 없다)', async () => {
        const { deps, expectations } = withCpiRelease();

        const result = await runExpectations(
            deps,
            new Date('2026-12-15T14:05:00Z')
        );

        expect(expectations.repo.recordOutcome).not.toHaveBeenCalled();
        expect(result).toMatchObject({ outcomes: { recorded: 0 } });
    });

    it('캘린더에 발표값이 아직 없으면 기록하지 않는다', async () => {
        const { deps, expectations } = withCpiRelease({
            announcedSince: vi.fn(async () => []),
        });

        await runExpectations(deps, AFTER_SETTLE);

        expect(expectations.repo.recordOutcome).not.toHaveBeenCalled();
    });

    it('후보가 없으면 캘린더를 읽지 않는다', async () => {
        const { deps, expectations } = makeDeps();

        await runExpectations(deps, AFTER_SETTLE);

        expect(expectations.announcedSince).not.toHaveBeenCalled();
    });

    it('추적하지 않는 대상(연준 결정)은 후보에서 뺀다', async () => {
        const { deps, expectations } = withCpiRelease({
            repo: {
                upsertDailySnapshot: vi.fn(async () => 0),
                listGroupsWrittenOn: vi.fn(
                    async () => new Set<ExpectationSourceGroup>()
                ),
                listPendingOutcomeCandidates: vi.fn(async () => [
                    candidate({ subject: 'fomc:2027-01-27' }),
                ]),
                recordOutcome: vi.fn(async () => true),
            },
        });

        await runExpectations(deps, AFTER_SETTLE);

        expect(expectations.announcedSince).not.toHaveBeenCalled();
        expect(expectations.repo.recordOutcome).not.toHaveBeenCalled();
    });

    it('이미 기록돼 저장소가 거절하면 센 개수에 넣지 않는다', async () => {
        const { deps, expectations } = withCpiRelease();
        vi.mocked(expectations.repo.recordOutcome).mockResolvedValue(false);

        const result = await runExpectations(deps, AFTER_SETTLE);

        expect(result).toMatchObject({ outcomes: { recorded: 0 } });
    });

    it('한 지표의 시세 읽기가 실패해도 나머지 지표 반응으로 기록한다', async () => {
        const { deps, expectations } = withCpiRelease({
            readMacroRange: vi.fn(async (instrument: string) => {
                if (instrument === '^TNX') throw new Error('db blip');
                return instrument === '^GSPC' ? SPX_POINTS : [];
            }),
        });

        await runExpectations(deps, AFTER_SETTLE);

        expect(expectations.repo.recordOutcome).toHaveBeenCalledWith(
            expect.objectContaining({
                indexReaction: { '^GSPC': { change: -1, unit: 'pct' } },
            })
        );
    });

    it('한 대상의 기록이 던져도 다른 대상은 기록한다', async () => {
        const { deps, expectations } = withCpiRelease({
            repo: {
                upsertDailySnapshot: vi.fn(async () => 0),
                listGroupsWrittenOn: vi.fn(
                    async () => new Set<ExpectationSourceGroup>()
                ),
                listPendingOutcomeCandidates: vi.fn(async () => [
                    candidate(),
                    candidate({ subject: 'unemployment:2026-11' }),
                ]),
                recordOutcome: vi
                    .fn()
                    .mockRejectedValueOnce(new Error('insert failed'))
                    .mockResolvedValue(true),
            },
            announcedSince: vi.fn(async () => [
                CPI_RELEASE,
                {
                    ...CPI_RELEASE,
                    event: 'Unemployment Rate (Nov)',
                    actual: 4.2,
                },
            ]),
        });

        const result = await runExpectations(deps, AFTER_SETTLE);

        expect(expectations.repo.recordOutcome).toHaveBeenCalledTimes(2);
        expect(result).toMatchObject({
            outcomes: { status: 'ok', recorded: 1 },
        });
    });

    it('후보 조회가 던지면 결과 기록 단계만 실패한다', async () => {
        const { deps, expectations } = makeDeps();
        vi.mocked(
            expectations.repo.listPendingOutcomeCandidates
        ).mockRejectedValue(new Error('db down'));

        const result = await runExpectations(deps, AFTER_SETTLE);

        expect(result).toMatchObject({
            refresh: { status: 'ok' },
            outcomes: { status: 'failed', error: 'db down' },
        });
    });

    it('후보는 정산 시각이 최근 4일 ~ 앞으로 2일인 것을 묻는다', async () => {
        const { deps, expectations } = makeDeps();

        await runExpectations(deps, AFTER_SETTLE);

        expect(
            expectations.repo.listPendingOutcomeCandidates
        ).toHaveBeenCalledWith(
            new Date('2026-12-11T15:05:00Z'),
            new Date('2026-12-17T15:05:00Z')
        );
    });
});

describe('runExpectations: 시간 상한', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    /** 신호가 중단되면 `slow` 단위만 timeout으로 닫고 나머지는 남기는 가짜 수집. */
    const loadUntilAbort = (signal: AbortSignal): Promise<LoadedExpectations> =>
        new Promise(resolve => {
            signal.addEventListener('abort', () =>
                resolve(
                    loaded({
                        items: [FRED_ITEM],
                        statuses: [
                            statusOk('fred'),
                            { group: 'kalshi', ok: false, detail: 'timeout' },
                        ],
                        freshZqRaw: null,
                    })
                )
            );
        });

    it('상한(150초)에서 timeout으로 끝나고 끝낸 단위의 최신값만 쓴다', async () => {
        vi.useFakeTimers();
        const { deps, expectations } = makeDeps({
            load: vi.fn((_now, signal) => loadUntilAbort(signal)),
        });

        const pending = runExpectations(deps, DAILY);
        await vi.advanceTimersByTimeAsync(149_999);
        expect(expectations.cache.writeLatest).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        const result = await pending;

        expect(result).toMatchObject({
            status: 'timeout',
            refresh: { status: 'ok', failedSources: ['kalshi'] },
            daily: { status: 'skipped', reason: 'timeout' },
            outcomes: { status: 'skipped', reason: 'timeout' },
        });
        expect(expectations.cache.writeLatest).toHaveBeenCalledTimes(1);
        expect(expectations.cache.writeLatest).toHaveBeenCalledWith(
            'macro_print',
            expect.objectContaining({ items: [FRED_ITEM] })
        );
        expect(expectations.repo.upsertDailySnapshot).not.toHaveBeenCalled();
        expect(
            expectations.repo.listPendingOutcomeCandidates
        ).not.toHaveBeenCalled();
    });

    it('상한에 걸리면 로그를 남긴다', async () => {
        vi.useFakeTimers();
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const { deps } = makeDeps({
            load: vi.fn((_now, signal) => loadUntilAbort(signal)),
        });

        const pending = runExpectations(deps, HOURLY);
        await vi.advanceTimersByTimeAsync(150_000);
        await pending;

        const messages = warn.mock.calls.map(call => String(call[0]));
        warn.mockRestore();
        expect(messages.some(message => message.includes('timed out'))).toBe(
            true
        );
    });

    it('상한 안에 끝나면 ok이고 타이머가 남지 않는다', async () => {
        vi.useFakeTimers();
        const { deps } = makeDeps();

        const result = await runExpectations(deps, HOURLY);

        expect(result.status).toBe('ok');
        expect(vi.getTimerCount()).toBe(0);
    });
});
