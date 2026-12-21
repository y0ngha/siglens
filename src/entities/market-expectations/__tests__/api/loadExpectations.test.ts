const gate = vi.hoisted(() => ({ on: true }));
vi.mock('@/shared/config/marketExpectations', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/config/marketExpectations')
    >()),
    get CRYPTO_DERIVS_ENABLED() {
        return gate.on;
    },
}));

vi.mock('server-only', () => ({}));

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExpectationCache } from '@/entities/market-expectations/api/expectationCache';
import {
    groupByFamily,
    loadExpectations,
    type ExpectationAdapters,
} from '@/entities/market-expectations/api/loadExpectations';
import type {
    MarketExpectation,
    ZqRaw,
} from '@/entities/market-expectations/model';
import disaggregated from '@/shared/api/cftc/__tests__/fixtures/disaggregated.json';
import tff from '@/shared/api/cftc/__tests__/fixtures/tff.json';
import { mapDisaggregatedRows, mapTffRows } from '@/shared/api/cftc/cftcClient';
import dvolBtc from '@/shared/api/deribit/__tests__/fixtures/dvolBtc.json';
import { mapDvol } from '@/shared/api/deribit/dvol';
import { externalFail, externalOk } from '@/shared/api/externalResult';
import { T10Y2Y_CSV } from '@/shared/api/fred/__tests__/fixtures/fredgraph';
import { parseFredCsv } from '@/shared/api/fred/fredCsv';
import cbDecisionKorea from '@/shared/api/kalshi/__tests__/fixtures/kxcbdecisionkorea.json';
import cpiYoy from '@/shared/api/kalshi/__tests__/fixtures/kxcpiyoy.json';
import fedDecision from '@/shared/api/kalshi/__tests__/fixtures/kxfeddecision.json';
import govtShutdown from '@/shared/api/kalshi/__tests__/fixtures/kxgovtshutdown.json';
import newTariffs from '@/shared/api/kalshi/__tests__/fixtures/kxnewtariffs.json';
import type {
    KalshiEvent,
    KalshiMarket,
} from '@/shared/api/kalshi/kalshi.types';
import { mapKalshiEvents } from '@/shared/api/kalshi/kalshiClient';
import binanceBtc from '@/shared/api/perpFunding/__tests__/fixtures/binancePremiumIndexBtc.json';
import { mapBinanceFunding } from '@/shared/api/perpFunding/fundingRates';
import fedCutsYear from '@/shared/api/polymarket/__tests__/fixtures/fedCutsYear.json';
import fedDecisionJanuary from '@/shared/api/polymarket/__tests__/fixtures/fedDecisionJanuary.json';
import fedEmergencyCut from '@/shared/api/polymarket/__tests__/fixtures/fedEmergencyCut.json';
import iranCeasefireLadder from '@/shared/api/polymarket/__tests__/fixtures/iranCeasefireLadder.json';
import iranInvasion from '@/shared/api/polymarket/__tests__/fixtures/iranInvasion.json';
import { mapPolymarketEvents } from '@/shared/api/polymarket/gammaClient';
import type { PolymarketEvent } from '@/shared/api/polymarket/polymarket.types';
import {
    CFTC_CACHE_TTL_SECONDS,
    CFTC_LOOKBACK_WEEKS,
    FRED_CACHE_TTL_SECONDS,
    FRED_FETCH_CONCURRENCY,
    FRED_LOOKBACK_DAYS,
    FRED_SERIES,
    KALSHI_SERIES,
} from '@/shared/config/marketExpectations';

const NOW = new Date('2026-12-10T22:05:00Z');

afterEach(() => vi.restoreAllMocks());

const KALSHI_FIXTURES: Record<string, unknown> = {
    KXFEDDECISION: fedDecision,
    KXCPIYOY: cpiYoy,
    KXCBDECISIONKOREA: cbDecisionKorea,
    KXGOVTSHUTDOWN: govtShutdown,
    KXNEWTARIFFS: newTariffs,
};

/** 태그마다 받는 이벤트. `fed`는 회의별 결정·긴급 인하·연간 인하 횟수, `geopolitics`는 단일 시장과 날짜 사다리다. */
const POLYMARKET_FIXTURES: Record<string, unknown[]> = {
    fed: [...fedDecisionJanuary, ...fedEmergencyCut, ...fedCutsYear],
    geopolitics: [...iranInvasion, ...iranCeasefireLadder],
};

const ZQ_CONTRACTS = [
    {
        symbol: 'ZQF27.CBT',
        month: '2027-01',
        price: 96.285,
        volume: 100,
        asOf: '2026-12-10T21:59:00.000Z',
    },
];

/** 모든 출처가 정상으로 답하는 어댑터. 테스트가 필요한 메서드만 덮어쓴다. */
function makeAdapters(
    overrides: Partial<ExpectationAdapters> = {}
): ExpectationAdapters {
    const rate = mapBinanceFunding('BTC', binanceBtc);
    if (rate === null) throw new Error('funding fixture did not map');
    return {
        fedFundsCurve: vi.fn(async () =>
            externalOk({ contracts: ZQ_CONTRACTS, missing: [] })
        ),
        kalshiEvents: vi.fn(async (series: string) => {
            const fixture = KALSHI_FIXTURES[series];
            return fixture === undefined
                ? externalFail('empty')
                : mapKalshiEvents(fixture);
        }),
        polymarketEvents: vi.fn(async (tag: string) =>
            mapPolymarketEvents(POLYMARKET_FIXTURES[tag] ?? [])
        ),
        fredSeries: vi.fn(async (id: string) =>
            parseFredCsv(
                id,
                T10Y2Y_CSV.replace(
                    'observation_date,T10Y2Y',
                    `observation_date,${id}`
                )
            )
        ),
        cftcTff: vi.fn(async () => mapTffRows(tff)),
        cftcDisaggregated: vi.fn(async () =>
            mapDisaggregatedRows(disaggregated)
        ),
        dvol: vi.fn(async (currency: 'BTC' | 'ETH') =>
            mapDvol(currency, dvolBtc)
        ),
        funding: vi.fn(async () =>
            externalOk({ rates: [rate], missing: ['ETH'] })
        ),
        ...overrides,
    };
}

function makeCache(
    overrides: Partial<ExpectationCache> = {}
): ExpectationCache {
    return {
        readLatest: vi.fn(async () => null),
        writeLatest: vi.fn(async () => true),
        readZqRaw: vi.fn(async () => null),
        writeZqRaw: vi.fn(async () => true),
        readSource: vi.fn(async () => null),
        writeSource: vi.fn(async () => true),
        ...overrides,
    };
}

const groupsOf = (items: readonly MarketExpectation[]) =>
    new Set(items.map(item => item.source));

describe('loadExpectations: 전부 정상', () => {
    it('수집 단위 일곱이 모두 정상으로 보고된다', async () => {
        const loaded = await loadExpectations(makeAdapters(), makeCache(), NOW);

        expect(loaded.statuses.map(({ group, ok }) => [group, ok])).toEqual([
            ['zq', true],
            ['kalshi', true],
            ['polymarket', true],
            ['fred', true],
            ['cftc', true],
            ['deribit', true],
            ['funding', true],
        ]);
    });

    it('출처마다 기대가 한 건 이상 매핑된다', async () => {
        const loaded = await loadExpectations(makeAdapters(), makeCache(), NOW);

        expect(groupsOf(loaded.items)).toEqual(
            new Set([
                'zq',
                'kalshi',
                'polymarket',
                'fred',
                'cftc',
                'deribit',
                'binance',
            ])
        );
    });

    it('가족별로 묶으면 연준·물가·채권·포지션·코인 파생이 각자 자리를 갖는다', async () => {
        const loaded = await loadExpectations(makeAdapters(), makeCache(), NOW);

        expect(new Set(groupByFamily(loaded.items).keys())).toEqual(
            new Set([
                'policy_rate',
                'macro_print',
                'event_odds',
                'bond_implied',
                'positioning',
                'crypto_derivs',
            ])
        );
    });

    it('같은 연준 결정을 다루는 예측시장 둘 중 거래액이 큰 쪽만 대표다', async () => {
        const loaded = await loadExpectations(makeAdapters(), makeCache(), NOW);

        const januaryFomc = loaded.items.filter(
            item =>
                item.subject === 'fomc:2027-01-27' &&
                item.sourceKind === 'prediction_market'
        );

        expect(januaryFomc.length).toBe(2);
        expect(januaryFomc.filter(item => item.primary)).toHaveLength(1);
    });

    it('금리 태그에서는 연준 결정과 연간 인하 횟수만 싣고 긴급 인하 같은 이벤트는 싣지 않는다', async () => {
        const loaded = await loadExpectations(makeAdapters(), makeCache(), NOW);

        expect(
            loaded.items
                .filter(
                    item =>
                        item.source === 'polymarket' &&
                        item.family === 'policy_rate'
                )
                .map(item => item.subject)
                .toSorted()
        ).toEqual(['fed-cuts:2026', 'fomc:2027-01-27']);
    });

    it('연간 인하 횟수는 거래액이 있는 예측시장 분포로 싣는다', async () => {
        const loaded = await loadExpectations(makeAdapters(), makeCache(), NOW);

        const cuts = loaded.items.find(
            item => item.subject === 'fed-cuts:2026'
        );
        expect(cuts).toMatchObject({
            family: 'policy_rate',
            market: 'us',
            source: 'polymarket',
            sourceKind: 'prediction_market',
            sourceRef: 'how-many-fed-rate-cuts-in-2026',
        });
        expect(cuts?.outcomes).toHaveLength(13);
        expect(cuts?.outcomes?.[0]?.label).toBe('0 (0 bps)');
    });

    it('지정학 태그에서는 예/아니오 시장만 사건 확률로 싣고 날짜 사다리는 건너뛴다', async () => {
        const loaded = await loadExpectations(makeAdapters(), makeCache(), NOW);

        const polymarketEvents = loaded.items.filter(
            item => item.source === 'polymarket' && item.family === 'event_odds'
        );
        expect(polymarketEvents.map(item => item.subject)).toEqual([
            'event:will-the-us-invade-iran-before-2027',
        ]);
        expect(polymarketEvents[0]).toMatchObject({
            market: 'global',
            question: 'Will the U.S. invade Iran before 2027?',
        });
    });

    it('한국은행 금리 결정은 티커의 회의 날짜를 대상 이름으로 쓴다', async () => {
        const loaded = await loadExpectations(makeAdapters(), makeCache(), NOW);

        const bok = loaded.items.find(
            item => item.subject === 'bok:2027-01-13'
        );
        expect(bok).toMatchObject({
            family: 'policy_rate',
            market: 'kr',
            source: 'kalshi',
            sourceKind: 'prediction_market',
            question: 'Bank of Korea rate decision in January',
        });
        expect(bok?.outcomes?.map(outcome => outcome.key)).toEqual([
            'C25P',
            'C25',
            'HOLD',
            'H25',
            'H25P',
        ]);
    });

    it('셧다운과 새 관세는 예/아니오 두 결과의 사건 확률이다', async () => {
        const loaded = await loadExpectations(makeAdapters(), makeCache(), NOW);

        const shutdown = loaded.items.find(item =>
            item.subject.startsWith('event-shutdown:')
        );
        const tariffs = loaded.items.find(item =>
            item.subject.startsWith('event-tariffs:')
        );
        expect(shutdown).toMatchObject({
            family: 'event_odds',
            subject: 'event-shutdown:2026-12-12',
            market: 'us',
            question: 'Government shutdown on Dec 12, 2026?',
        });
        expect(shutdown?.outcomes?.map(outcome => outcome.key)).toEqual([
            'yes',
            'no',
        ]);
        expect(tariffs?.subject).toBe('event-tariffs:2026-12');
        const sum = (shutdown?.outcomes ?? []).reduce(
            (total, outcome) => total + outcome.prob,
            0
        );
        expect(sum).toBeCloseTo(1);
    });

    it('ZQ는 확률이 아니라 월물 가격이고 새 원본을 함께 돌려준다', async () => {
        const loaded = await loadExpectations(makeAdapters(), makeCache(), NOW);

        const zq = loaded.items.find(item => item.source === 'zq');
        expect(zq?.scalar).toEqual({ value: 96.285, unit: 'price' });
        expect(loaded.freshZqRaw).toEqual({
            asOf: NOW.toISOString(),
            contracts: ZQ_CONTRACTS,
            missing: [],
        });
    });
});

describe('loadExpectations: 한 출처의 실패는 다른 출처를 막지 않는다', () => {
    it('어댑터가 던져도 그 수집 단위만 실패한다', async () => {
        const adapters = makeAdapters({
            dvol: vi.fn(async () => {
                throw new Error('boom');
            }),
        });

        const loaded = await loadExpectations(adapters, makeCache(), NOW);

        const deribit = loaded.statuses.find(s => s.group === 'deribit');
        expect(deribit?.ok).toBe(false);
        expect(deribit?.detail).toContain('boom');
        expect(loaded.items.some(item => item.source === 'kalshi')).toBe(true);
    });

    it('Kalshi에서 열린 이벤트가 없는 시리즈(empty)는 실패가 아니다', async () => {
        const adapters = makeAdapters({
            kalshiEvents: vi.fn(async () => externalFail('empty')),
        });

        const loaded = await loadExpectations(adapters, makeCache(), NOW);

        expect(loaded.statuses.find(s => s.group === 'kalshi')?.ok).toBe(true);
    });

    it('Kalshi 시리즈 하나가 http로 실패하면 실패로 세고 어느 시리즈인지 남긴다', async () => {
        const adapters = makeAdapters({
            kalshiEvents: vi.fn(async (series: string) =>
                series === 'KXCPI'
                    ? externalFail('http')
                    : externalFail('empty')
            ),
        });

        const loaded = await loadExpectations(adapters, makeCache(), NOW);

        expect(loaded.statuses.find(s => s.group === 'kalshi')).toEqual({
            group: 'kalshi',
            ok: false,
            detail: 'KXCPI:http',
        });
    });

    it('Kalshi는 모든 시리즈를 한 번씩 부른다', async () => {
        const adapters = makeAdapters();

        await loadExpectations(adapters, makeCache(), NOW);

        expect(
            vi
                .mocked(adapters.kalshiEvents)
                .mock.calls.map(([ticker]) => ticker)
        ).toEqual(KALSHI_SERIES.map(series => series.ticker));
    });

    it('Kalshi 시리즈는 동시에 두 개까지만 부른다', async () => {
        let inFlight = 0;
        let peak = 0;
        const adapters = makeAdapters({
            kalshiEvents: vi.fn(async () => {
                inFlight += 1;
                peak = Math.max(peak, inFlight);
                // 다른 워커가 시작할 틈을 한 번 준다.
                await Promise.resolve();
                await Promise.resolve();
                inFlight -= 1;
                return externalFail('empty');
            }),
        });

        await loadExpectations(adapters, makeCache(), NOW);

        expect(peak).toBe(2);
    });

    it('Polymarket이 실패하면 사유를 남기고 항목은 없다', async () => {
        const adapters = makeAdapters({
            polymarketEvents: vi.fn(async () => externalFail('timeout')),
        });

        const loaded = await loadExpectations(adapters, makeCache(), NOW);

        expect(loaded.statuses.find(s => s.group === 'polymarket')).toEqual({
            group: 'polymarket',
            ok: false,
            detail: 'fed:timeout, geopolitics:timeout',
        });
        expect(loaded.items.some(item => item.source === 'polymarket')).toBe(
            false
        );
    });

    it('CFTC 두 데이터셋 중 하나만 실패해도 실패로 세되 받은 쪽은 싣는다', async () => {
        const adapters = makeAdapters({
            cftcDisaggregated: vi.fn(async () => externalFail('parse')),
        });

        const loaded = await loadExpectations(adapters, makeCache(), NOW);

        expect(loaded.statuses.find(s => s.group === 'cftc')).toMatchObject({
            ok: false,
            detail: 'disaggregated:parse',
        });
        expect(loaded.items.some(item => item.subject === 'cftc:13874A')).toBe(
            true
        );
    });
});

function kalshiMarket(
    ticker: string,
    overrides: Partial<KalshiMarket> = {}
): KalshiMarket {
    return {
        ticker,
        title: ticker,
        yesSubTitle: ticker,
        strikeType: 'custom',
        floorStrike: null,
        capStrike: null,
        yesBid: null,
        yesAsk: null,
        lastPrice: null,
        volume24h: 100,
        openInterest: 100,
        status: 'active',
        closeTime: '2027-01-27T18:59:00Z',
        ...overrides,
    };
}

/** 연준 결정 모양(배타적)의 이벤트. 시장마다 마지막 체결가가 곧 확률이다. */
function fedEvent(prices: readonly (number | null)[]): KalshiEvent {
    return {
        ticker: 'KXFEDDECISION-27JAN',
        seriesTicker: 'KXFEDDECISION',
        title: 'Fed decision',
        subTitle: null,
        mutuallyExclusive: true,
        strikeDate: '2027-01-27T19:00:00Z',
        markets: prices.map((price, index) =>
            kalshiMarket(`KXFEDDECISION-27JAN-M${index}`, { lastPrice: price })
        ),
    };
}

/** `KXFEDDECISION`만 주어진 이벤트로, 나머지 시리즈는 열린 이벤트가 없다. */
const fedOnly = (events: KalshiEvent[]): ExpectationAdapters['kalshiEvents'] =>
    vi.fn(async (series: string) =>
        series === 'KXFEDDECISION' ? externalOk(events) : externalFail('empty')
    );

const rawSumWarnings = () =>
    vi
        .mocked(console.warn)
        .mock.calls.filter(call => String(call[0]).includes('raw prob sum'));

describe('loadExpectations: Kalshi 매핑', () => {
    it('시리즈 호출이 던지면 그 시리즈만 throw로 실패한다', async () => {
        const adapters = makeAdapters({
            kalshiEvents: vi.fn(async (series: string) => {
                if (series === 'KXCPI') throw new Error('boom');
                return externalFail('empty');
            }),
        });

        const loaded = await loadExpectations(adapters, makeCache(), NOW);

        expect(loaded.statuses.find(s => s.group === 'kalshi')).toEqual({
            group: 'kalshi',
            ok: false,
            detail: 'KXCPI:throw',
        });
    });

    it('가격이 있는 시장이 없는 이벤트는 실패가 아니라 건너뛴다', async () => {
        const adapters = makeAdapters({
            kalshiEvents: fedOnly([fedEvent([null, null])]),
        });

        const loaded = await loadExpectations(adapters, makeCache(), NOW);

        expect(loaded.statuses.find(s => s.group === 'kalshi')).toEqual({
            group: 'kalshi',
            ok: true,
            detail: null,
        });
        expect(loaded.items.some(item => item.source === 'kalshi')).toBe(false);
    });

    it('확률 합이 1에서 0.15 넘게 벗어나면 이벤트 이름과 합을 경고로 남긴다', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const adapters = makeAdapters({
            kalshiEvents: fedOnly([fedEvent([0.6, 0.6])]),
        });

        await loadExpectations(adapters, makeCache(), NOW);

        const warnings = rawSumWarnings();
        expect(warnings).toHaveLength(1);
        expect(String(warnings[0]?.[0])).toContain(
            'KXFEDDECISION-27JAN raw prob sum 1.200'
        );
    });

    it('합이 1에 모자라게 벗어나도 경고한다(편차는 절댓값이다)', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const adapters = makeAdapters({
            kalshiEvents: fedOnly([fedEvent([0.4, 0.4])]),
        });

        await loadExpectations(adapters, makeCache(), NOW);

        expect(rawSumWarnings()).toHaveLength(1);
    });

    it('합이 1에 가까우면 경고하지 않는다', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const adapters = makeAdapters({
            kalshiEvents: fedOnly([
                fedEvent([0.55, 0.5]),
                fedEvent([0.45, 0.5]),
            ]),
        });

        await loadExpectations(adapters, makeCache(), NOW);

        expect(rawSumWarnings()).toHaveLength(0);
    });

    it('사다리 이벤트(합이 없다)는 경고도 실패도 없다', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const ladder: KalshiEvent = {
            ...fedEvent([]),
            mutuallyExclusive: false,
            markets: [
                kalshiMarket('KXFEDDECISION-27JAN-T1', {
                    strikeType: 'greater',
                    floorStrike: 1,
                    lastPrice: 0.9,
                }),
                kalshiMarket('KXFEDDECISION-27JAN-T2', {
                    strikeType: 'greater',
                    floorStrike: 2,
                    lastPrice: 0.4,
                }),
            ],
        };
        const adapters = makeAdapters({ kalshiEvents: fedOnly([ladder]) });

        const loaded = await loadExpectations(adapters, makeCache(), NOW);

        expect(loaded.statuses.find(s => s.group === 'kalshi')?.ok).toBe(true);
        expect(loaded.items.some(item => item.source === 'kalshi')).toBe(true);
        expect(rawSumWarnings()).toHaveLength(0);
    });
});

describe('loadExpectations: Polymarket 매핑', () => {
    it('연준 결정이어도 결과를 만들 수 없는 이벤트는 실패가 아니라 건너뛴다', async () => {
        const empty: PolymarketEvent = {
            id: '1',
            slug: 'fed-decision-in-january-2027',
            title: 'Fed decision',
            endDate: '2027-01-28T04:59:00Z',
            volume24hr: null,
            liquidity: null,
            openInterest: null,
            negRisk: true,
            markets: [],
        };
        const adapters = makeAdapters({
            polymarketEvents: vi.fn(async () => externalOk([empty])),
        });

        const loaded = await loadExpectations(adapters, makeCache(), NOW);

        expect(loaded.statuses.find(s => s.group === 'polymarket')).toEqual({
            group: 'polymarket',
            ok: true,
            detail: null,
        });
        expect(loaded.items.some(item => item.source === 'polymarket')).toBe(
            false
        );
    });
});

describe('loadExpectations: 조회 기간', () => {
    it('FRED는 오늘로부터 조회 일수 전 날짜부터 받는다', async () => {
        const adapters = makeAdapters();

        await loadExpectations(adapters, makeCache(), NOW);

        // 상수가 바뀌면 이 날짜도 함께 맞춘다(2026-12-10 − 400일).
        expect(FRED_LOOKBACK_DAYS).toBe(400);
        expect(adapters.fredSeries).toHaveBeenCalledWith(
            expect.any(String),
            '2025-11-05'
        );
    });

    it('CFTC는 되돌아보는 주 수보다 한 주 더 전 날짜부터 받는다', async () => {
        const adapters = makeAdapters();

        await loadExpectations(adapters, makeCache(), NOW);

        // (52 + 1)주 = 371일: 2026-12-10 − 371일.
        expect(CFTC_LOOKBACK_WEEKS).toBe(52);
        const since = '2025-12-04';
        expect(adapters.cftcTff).toHaveBeenCalledWith(expect.any(Array), since);
        expect(adapters.cftcDisaggregated).toHaveBeenCalledWith(
            expect.any(Array),
            since
        );
    });
});

describe('loadExpectations: ZQ 대체 원본', () => {
    const LAST_GOOD: ZqRaw = {
        asOf: '2026-12-10T08:00:00.000Z',
        contracts: ZQ_CONTRACTS,
        missing: [],
    };
    const failingZq = makeAdapters({
        fedFundsCurve: vi.fn(async () => externalFail('http')),
    });

    it('받기에 실패하면 마지막 정상 원본을 원래 asOf로 이어 쓰고 새 원본은 없다', async () => {
        const cache = makeCache({ readZqRaw: vi.fn(async () => LAST_GOOD) });

        const loaded = await loadExpectations(failingZq, cache, NOW);

        const zq = loaded.items.find(item => item.source === 'zq');
        expect(zq?.asOf).toBe(LAST_GOOD.asOf);
        expect(loaded.freshZqRaw).toBeNull();
        expect(loaded.statuses.find(s => s.group === 'zq')).toMatchObject({
            ok: false,
            detail: 'http',
        });
    });

    it('마지막 정상 원본이 없으면(26시간 지남) ZQ 항목이 없다', async () => {
        const loaded = await loadExpectations(failingZq, makeCache(), NOW);

        expect(loaded.items.some(item => item.source === 'zq')).toBe(false);
        expect(loaded.statuses.find(s => s.group === 'zq')).toEqual({
            group: 'zq',
            ok: false,
            detail: 'http',
        });
    });

    it('마지막 정상 원본의 나이는 현재 시각 기준으로 캐시에 묻는다', async () => {
        const cache = makeCache();

        await loadExpectations(failingZq, cache, NOW);

        expect(cache.readZqRaw).toHaveBeenCalledWith(NOW);
    });
});

describe('loadExpectations: 느리게 바뀌는 출처의 사본', () => {
    const CACHED_ITEM: MarketExpectation = {
        family: 'bond_implied',
        subject: 'fred:T10YIE',
        market: 'us',
        source: 'fred',
        sourceKind: 'bond_market',
        outcomes: null,
        scalar: { value: 2.3, unit: 'percent' },
        resolvesAt: null,
        liquidity: { volume24hUsd: null, openInterest: null, spread: null },
        quality: 'ok',
        question: null,
        sourceRef: 'T10YIE',
        asOf: '2026-12-09T00:00:00.000Z',
        primary: false,
    };

    const fredCsvFor = (id: string) =>
        parseFredCsv(
            id,
            T10Y2Y_CSV.replace(
                'observation_date,T10Y2Y',
                `observation_date,${id}`
            )
        );
    const fredWrites = (cache: ExpectationCache) =>
        vi
            .mocked(cache.writeSource)
            .mock.calls.filter(([name]) => name.startsWith('fred:'));

    it('시리즈마다 사본이 있으면 FRED를 부르지 않고 사본을 쓴다', async () => {
        const adapters = makeAdapters();
        const cache = makeCache({
            readSource: vi.fn(async (name: string) => {
                if (name === 'fred:T10YIE') return [CACHED_ITEM];
                if (!name.startsWith('fred:')) return null;
                return [{ ...CACHED_ITEM, subject: name, sourceRef: name }];
            }),
        });

        const loaded = await loadExpectations(adapters, cache, NOW);

        expect(adapters.fredSeries).not.toHaveBeenCalled();
        expect(
            loaded.items.filter(item => item.source === 'fred')
        ).toHaveLength(FRED_SERIES.length);
        expect(loaded.items).toContainEqual({ ...CACHED_ITEM, primary: true });
        expect(loaded.statuses.find(s => s.group === 'fred')?.ok).toBe(true);
    });

    it('사본이 있는 시리즈는 건너뛰고 없는 시리즈만 받는다', async () => {
        const adapters = makeAdapters();
        const cache = makeCache({
            readSource: vi.fn(async (name: string) =>
                name === 'fred:T10YIE' ? [CACHED_ITEM] : null
            ),
        });

        const loaded = await loadExpectations(adapters, cache, NOW);

        const requested = vi
            .mocked(adapters.fredSeries)
            .mock.calls.map(([id]) => id);
        expect(requested).toEqual(
            FRED_SERIES.map(config => config.id).filter(id => id !== 'T10YIE')
        );
        // 사본과 새로 받은 값이 섞여도 설정 순서를 지킨다.
        expect(
            loaded.items
                .filter(item => item.source === 'fred')
                .map(item => item.subject)
        ).toEqual(FRED_SERIES.map(config => `fred:${config.id}`));
        expect(loaded.statuses.find(s => s.group === 'fred')?.ok).toBe(true);
    });

    it('받은 시리즈는 하나씩 20시간 사본으로 남긴다', async () => {
        const cache = makeCache();

        await loadExpectations(makeAdapters(), cache, NOW);

        expect(fredWrites(cache)).toHaveLength(FRED_SERIES.length);
        expect(cache.writeSource).toHaveBeenCalledWith(
            'fred:T10Y2Y',
            [expect.objectContaining({ subject: 'fred:T10Y2Y' })],
            FRED_CACHE_TTL_SECONDS
        );
    });

    it(`FRED는 한 번에 ${FRED_FETCH_CONCURRENCY}개를 넘겨 부르지 않는다`, async () => {
        let inFlight = 0;
        let peak = 0;
        const adapters = makeAdapters({
            fredSeries: vi.fn(async (id: string) => {
                inFlight += 1;
                peak = Math.max(peak, inFlight);
                await Promise.resolve();
                inFlight -= 1;
                return fredCsvFor(id);
            }),
        });

        await loadExpectations(adapters, makeCache(), NOW);

        expect(adapters.fredSeries).toHaveBeenCalledTimes(FRED_SERIES.length);
        expect(peak).toBe(FRED_FETCH_CONCURRENCY);
    });

    it('CFTC 사본은 6시간이다', async () => {
        const cache = makeCache();

        await loadExpectations(makeAdapters(), cache, NOW);

        expect(cache.writeSource).toHaveBeenCalledWith(
            'cftc',
            expect.any(Array),
            CFTC_CACHE_TTL_SECONDS
        );
    });

    it('일부 시리즈가 실패하면 받은 시리즈만 사본으로 두고 실패에 상태 코드를 남긴다', async () => {
        const failingId = FRED_SERIES[0]?.id ?? '';
        const adapters = makeAdapters({
            fredSeries: vi.fn(async (id: string) =>
                id === failingId ? externalFail('http', 429) : fredCsvFor(id)
            ),
        });
        const cache = makeCache();

        const loaded = await loadExpectations(adapters, cache, NOW);

        expect(loaded.statuses.find(s => s.group === 'fred')).toEqual({
            group: 'fred',
            ok: false,
            detail: `${failingId}:http:429`,
            failedParts: [failingId],
        });
        expect(fredWrites(cache).map(([name]) => name)).toEqual(
            FRED_SERIES.filter(config => config.id !== failingId).map(
                config => `fred:${config.id}`
            )
        );
        expect(
            loaded.items.filter(item => item.source === 'fred')
        ).toHaveLength(FRED_SERIES.length - 1);
    });

    it('시리즈 하나의 매핑이 던져도 나머지 FRED 값은 남는다', async () => {
        const failingId = FRED_SERIES[1]?.id ?? '';
        const adapters = makeAdapters({
            fredSeries: vi.fn(async (id: string) => {
                if (id === failingId) throw new Error('boom');
                return fredCsvFor(id);
            }),
        });

        const loaded = await loadExpectations(adapters, makeCache(), NOW);

        const fred = loaded.statuses.find(s => s.group === 'fred');
        expect(fred?.ok).toBe(false);
        expect(fred?.detail).toMatch(new RegExp(`^${failingId}:throw:`));
        expect(fred?.failedParts).toEqual([failingId]);
        expect(
            loaded.items.filter(item => item.source === 'fred')
        ).toHaveLength(FRED_SERIES.length - 1);
    });
});

describe('loadExpectations: 어댑터가 실패로 답할 때', () => {
    it('Deribit 통화 하나가 실패하면 통화와 사유를 남긴다', async () => {
        const adapters = makeAdapters({
            dvol: vi.fn(async (currency: 'BTC' | 'ETH') =>
                currency === 'ETH'
                    ? externalFail('http')
                    : mapDvol(currency, dvolBtc)
            ),
        });

        const loaded = await loadExpectations(adapters, makeCache(), NOW);

        expect(loaded.statuses.find(s => s.group === 'deribit')).toEqual({
            group: 'deribit',
            ok: false,
            detail: 'ETH:http',
        });
        expect(loaded.items.some(item => item.source === 'deribit')).toBe(true);
    });

    it('펀딩비가 실패하면 사유를 남기고 항목은 없다', async () => {
        const adapters = makeAdapters({
            funding: vi.fn(async () => externalFail('http')),
        });

        const loaded = await loadExpectations(adapters, makeCache(), NOW);

        expect(loaded.statuses.find(s => s.group === 'funding')).toEqual({
            group: 'funding',
            ok: false,
            detail: 'http',
        });
        expect(loaded.items.some(item => item.source === 'binance')).toBe(
            false
        );
    });

    it('CFTC가 받았지만 계약 행이 하나도 없으면 정상이되 사본으로 두지 않는다', async () => {
        const adapters = makeAdapters({
            cftcTff: vi.fn(async () => externalOk([])),
            cftcDisaggregated: vi.fn(async () => externalOk([])),
        });
        const cache = makeCache();

        const loaded = await loadExpectations(adapters, cache, NOW);

        expect(loaded.statuses.find(s => s.group === 'cftc')?.ok).toBe(true);
        expect(loaded.items.some(item => item.source === 'cftc')).toBe(false);
        expect(cache.writeSource).not.toHaveBeenCalledWith(
            'cftc',
            expect.anything(),
            expect.anything()
        );
    });
});

describe('loadExpectations: 중단 신호', () => {
    it('신호가 중단되면 못 끝낸 단위만 timeout 실패로 닫고 끝낸 단위는 남긴다', async () => {
        const controller = new AbortController();
        const adapters = makeAdapters({
            // FRED가 영영 끝나지 않는 느린 출처다.
            fredSeries: vi.fn(() => new Promise<never>(() => {})),
        });

        const cache = makeCache();
        const pending = loadExpectations(
            adapters,
            cache,
            NOW,
            controller.signal
        );
        // 끝낼 수 있는 단위가 끝난 뒤에 중단한다(CFTC 사본 쓰기가 마지막 비동기 단계다).
        await vi.waitFor(() =>
            expect(cache.writeSource).toHaveBeenCalledWith(
                'cftc',
                expect.any(Array),
                expect.any(Number)
            )
        );
        controller.abort();
        const loaded = await pending;

        const fred = loaded.statuses.find(status => status.group === 'fred');
        expect(fred).toEqual({ group: 'fred', ok: false, detail: 'timeout' });
        expect(groupsOf(loaded.items).has('fred')).toBe(false);
        const others = loaded.statuses.filter(
            status => status.group !== 'fred'
        );
        expect(others).toHaveLength(6);
        expect(others.every(status => status.ok)).toBe(true);
        expect(groupsOf(loaded.items).has('kalshi')).toBe(true);
    });

    it('이미 중단된 신호면 어떤 단위도 어댑터를 기다리지 않고 timeout이다', async () => {
        const loaded = await loadExpectations(
            makeAdapters(),
            makeCache(),
            NOW,
            AbortSignal.abort()
        );

        expect(loaded.statuses.every(status => !status.ok)).toBe(true);
        expect(
            loaded.statuses.every(status => status.detail === 'timeout')
        ).toBe(true);
        expect(loaded.items).toEqual([]);
    });
});
