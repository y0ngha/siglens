vi.mock('server-only', () => ({}));

import { describe, expect, it, vi } from 'vitest';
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
import cpiYoy from '@/shared/api/kalshi/__tests__/fixtures/kxcpiyoy.json';
import fedDecision from '@/shared/api/kalshi/__tests__/fixtures/kxfeddecision.json';
import { mapKalshiEvents } from '@/shared/api/kalshi/kalshiClient';
import binanceBtc from '@/shared/api/perpFunding/__tests__/fixtures/binancePremiumIndexBtc.json';
import { mapBinanceFunding } from '@/shared/api/perpFunding/fundingRates';
import fedDecisionJanuary from '@/shared/api/polymarket/__tests__/fixtures/fedDecisionJanuary.json';
import fedEmergencyCut from '@/shared/api/polymarket/__tests__/fixtures/fedEmergencyCut.json';
import { mapPolymarketEvents } from '@/shared/api/polymarket/gammaClient';
import {
    CFTC_CACHE_TTL_SECONDS,
    FRED_CACHE_TTL_SECONDS,
    FRED_SERIES,
    KALSHI_SERIES,
} from '@/shared/config/marketExpectations';

const NOW = new Date('2026-12-10T22:05:00Z');

const KALSHI_FIXTURES: Record<string, unknown> = {
    KXFEDDECISION: fedDecision,
    KXCPIYOY: cpiYoy,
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
        polymarketEvents: vi.fn(async () =>
            mapPolymarketEvents([...fedDecisionJanuary, ...fedEmergencyCut])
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

    it('연준 결정이 아닌 Polymarket 이벤트는 싣지 않는다', async () => {
        const loaded = await loadExpectations(makeAdapters(), makeCache(), NOW);

        expect(
            loaded.items.filter(item => item.source === 'polymarket')
        ).toHaveLength(1);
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

    it('Polymarket이 실패하면 사유를 남기고 항목은 없다', async () => {
        const adapters = makeAdapters({
            polymarketEvents: vi.fn(async () => externalFail('timeout')),
        });

        const loaded = await loadExpectations(adapters, makeCache(), NOW);

        expect(loaded.statuses.find(s => s.group === 'polymarket')).toEqual({
            group: 'polymarket',
            ok: false,
            detail: 'fed:timeout',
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

    it('사본이 있으면 FRED를 부르지 않고 사본을 쓴다', async () => {
        const adapters = makeAdapters();
        const cache = makeCache({
            readSource: vi.fn(async (name: string) =>
                name === 'fred' ? [CACHED_ITEM] : null
            ),
        });

        const loaded = await loadExpectations(adapters, cache, NOW);

        expect(adapters.fredSeries).not.toHaveBeenCalled();
        expect(loaded.items.filter(item => item.source === 'fred')).toEqual([
            { ...CACHED_ITEM, primary: true },
        ]);
        expect(loaded.statuses.find(s => s.group === 'fred')?.ok).toBe(true);
    });

    it('사본이 없으면 받아서 20시간 사본을 남긴다', async () => {
        const cache = makeCache();

        await loadExpectations(makeAdapters(), cache, NOW);

        expect(cache.writeSource).toHaveBeenCalledWith(
            'fred',
            expect.arrayContaining([
                expect.objectContaining({ subject: 'fred:T10Y2Y' }),
            ]),
            FRED_CACHE_TTL_SECONDS
        );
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

    it('일부 시리즈가 실패한 FRED 결과는 사본으로 두지 않는다', async () => {
        const adapters = makeAdapters({
            fredSeries: vi.fn(async (id: string) =>
                id === FRED_SERIES[0]?.id
                    ? externalFail('http')
                    : parseFredCsv(
                          id,
                          T10Y2Y_CSV.replace(
                              'observation_date,T10Y2Y',
                              `observation_date,${id}`
                          )
                      )
            ),
        });
        const cache = makeCache();

        const loaded = await loadExpectations(adapters, cache, NOW);

        expect(loaded.statuses.find(s => s.group === 'fred')?.ok).toBe(false);
        expect(cache.writeSource).not.toHaveBeenCalledWith(
            'fred',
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

        const pending = loadExpectations(
            adapters,
            makeCache(),
            NOW,
            controller.signal
        );
        controller.abort();
        const loaded = await pending;

        const fred = loaded.statuses.find(status => status.group === 'fred');
        expect(fred).toEqual({ group: 'fred', ok: false, detail: 'timeout' });
        expect(groupsOf(loaded.items).has('fred')).toBe(false);
        expect(
            loaded.statuses.filter(status => status.group !== 'fred')
        ).toHaveLength(6);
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
