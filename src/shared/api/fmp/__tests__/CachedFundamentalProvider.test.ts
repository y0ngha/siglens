import type { FundamentalPeerInput } from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    CachedFundamentalProvider,
    PEER_LIMIT,
} from '@/shared/api/fmp/CachedFundamentalProvider';
import type { FundamentalProvider } from '@/shared/api/fmp/fundamentalProvider.types';
import { __resetInFlightForTests } from '@/shared/cache/getOrSetCache';
import {
    FMP_FUNDAMENTAL_CACHE_TTL_SECONDS,
    SECONDS_PER_HOUR,
    SECONDS_PER_MINUTE,
    SECONDS_PER_QUARTER_DAY,
} from '@/shared/config/time';

// 인메모리 fake Redis. envelope 포맷({data})을 그대로 저장/반환.
// NOTE: react는 mock하지 않는다 — vitest에서 React.cache는 pass-through이므로
// 두 번째 호출도 실제로 getOrSetCache에 재진입해 fake redis 히트를 검증하게 된다.
const { store, fakeRedis } = vi.hoisted(() => {
    const store = new Map<string, unknown>();
    const fakeRedis = {
        get: vi.fn(async (key: string) =>
            store.has(key) ? store.get(key) : null
        ),
        set: vi.fn(async (key: string, value: unknown) => {
            store.set(key, value);
        }),
    };
    return { store, fakeRedis };
});
// `let` because tests reassign it; the mock factory closes over the mutable binding.
let redisEnabled = true;
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: () => (redisEnabled ? fakeRedis : null),
}));

function resetSharedState() {
    store.clear();
    redisEnabled = true;
    fakeRedis.get.mockClear();
    fakeRedis.set.mockClear();
}

function makeInner(
    overrides: Partial<FundamentalProvider> = {}
): FundamentalProvider {
    return {
        getProfile: vi.fn(async (s: string) => ({
            symbol: s.toUpperCase(),
            companyName: 'X',
            sector: 'Tech',
            industry: 'SW',
            marketCap: 1e12,
            ceo: 'A',
            website: 'w',
            description: 'd',
        })),
        getKeyMetricsTtm: vi.fn(async () => ({
            peRatioTTM: 10,
            priceToSalesRatioTTM: 3,
            pbRatioTTM: null,
            pegRatioTTM: null,
            enterpriseValueOverEBITDATTM: null,
            epsTTM: null,
        })),
        getRatiosTtm: vi.fn(async () => null),
        getCashFlowStatement: vi.fn(async () => null),
        getIncomeStatementGrowth: vi.fn(async () => null),
        getFinancialScores: vi.fn(async () => null),
        getStockPeers: vi.fn(async () => []),
        getAnalystEstimates: vi.fn(async () => null),
        getGrades: vi.fn(async () => []),
        getGradesConsensus: vi.fn(async () => null),
        getPriceTargetConsensus: vi.fn(async () => null),
        getPriceTargetSummary: vi.fn(async () => null),
        getSectorPerformanceSnapshot: vi.fn(async () => []),
        getHistoricalSectorPerformance: vi.fn(async () => []),
        getEarningsReport: vi.fn(async () => null),
        getEarningsReports: vi.fn(async () => []),
        ...overrides,
    } as FundamentalProvider;
}

describe('CachedFundamentalProvider — simple cached methods', () => {
    beforeEach(resetSharedState);

    it('caches getProfile under fundamental:profile:<SYM> and uppercases symbol', async () => {
        const inner = makeInner();
        const provider = new CachedFundamentalProvider(inner);

        const first = await provider.getProfile('aapl');
        expect(first?.symbol).toBe('AAPL');
        expect(inner.getProfile).toHaveBeenCalledTimes(1);
        expect(store.has('fundamental:profile:AAPL')).toBe(true);

        const second = await provider.getProfile('aapl');
        expect(second?.symbol).toBe('AAPL');
        expect(inner.getProfile).toHaveBeenCalledTimes(1);
    });

    it('caches null result (no-data ticker) so it is not refetched', async () => {
        const inner = makeInner({
            getCashFlowStatement: vi.fn(async () => null),
        });
        const provider = new CachedFundamentalProvider(inner);

        expect(await provider.getCashFlowStatement('NODATA')).toBeNull();
        expect(await provider.getCashFlowStatement('NODATA')).toBeNull();
        expect(inner.getCashFlowStatement).toHaveBeenCalledTimes(1);
    });

    it('caches empty array result for getGrades under fundamental:grades:<SYM>', async () => {
        const inner = makeInner({ getGrades: vi.fn(async () => []) });
        const provider = new CachedFundamentalProvider(inner);

        expect(await provider.getGrades('EMPTY')).toEqual([]);
        expect(await provider.getGrades('EMPTY')).toEqual([]);
        expect(inner.getGrades).toHaveBeenCalledTimes(1);
        expect(store.has('fundamental:grades:EMPTY')).toBe(true);
    });

    it('propagates inner errors WITHOUT caching them (worst case)', async () => {
        const boom = vi.fn(async () => {
            throw new Error('FMP 502');
        });
        const inner = makeInner({ getFinancialScores: boom });
        const provider = new CachedFundamentalProvider(inner);

        await expect(provider.getFinancialScores('ERR')).rejects.toThrow(
            'FMP 502'
        );
        expect(store.has('fundamental:scores:ERR')).toBe(false);
        await expect(provider.getFinancialScores('ERR')).rejects.toThrow(
            'FMP 502'
        );
        expect(boom).toHaveBeenCalledTimes(2);
    });

    it('getKeyMetricsTtm: inner throw → null, NOT cached (valuation poison fix)', async () => {
        const boom = vi.fn(async () => {
            throw new Error('FMP 503');
        });
        const inner = makeInner({ getKeyMetricsTtm: boom });
        const provider = new CachedFundamentalProvider(inner);

        // decorator catches the throw and returns graceful null
        expect(await provider.getKeyMetricsTtm('ERR')).toBeNull();
        // the failure is NOT cached
        expect(store.has('fundamental:key-metrics-v2:ERR')).toBe(false);
        // 2nd call re-invokes inner (no poisoned null served from cache)
        expect(await provider.getKeyMetricsTtm('ERR')).toBeNull();
        expect(boom).toHaveBeenCalledTimes(2);
    });

    it('getRatiosTtm: inner throw → null, NOT cached (valuation poison fix)', async () => {
        const boom = vi.fn(async () => {
            throw new Error('FMP 503');
        });
        const inner = makeInner({ getRatiosTtm: boom });
        const provider = new CachedFundamentalProvider(inner);

        expect(await provider.getRatiosTtm('ERR')).toBeNull();
        expect(store.has('fundamental:ratios-v2:ERR')).toBe(false);
        expect(await provider.getRatiosTtm('ERR')).toBeNull();
        expect(boom).toHaveBeenCalledTimes(2);
    });

    it('falls back to inner when Redis is unavailable (worst case)', async () => {
        redisEnabled = false;
        const inner = makeInner();
        const provider = new CachedFundamentalProvider(inner);

        const profile = await provider.getProfile('TSLA');
        expect(profile?.symbol).toBe('TSLA');
        expect(inner.getProfile).toHaveBeenCalledTimes(1);
        expect(store.size).toBe(0);
    });

    it('caches keyMetrics/ratios/growth/estimates/gradesConsensus/priceTarget under their keys', async () => {
        const inner = makeInner();
        const provider = new CachedFundamentalProvider(inner);

        await provider.getKeyMetricsTtm('aapl');
        await provider.getRatiosTtm('aapl');
        await provider.getIncomeStatementGrowth('aapl');
        await provider.getAnalystEstimates('aapl');
        await provider.getGradesConsensus('aapl');
        await provider.getPriceTargetConsensus('aapl');
        await provider.getPriceTargetSummary('aapl');

        expect(store.has('fundamental:key-metrics-v2:AAPL')).toBe(true);
        expect(store.has('fundamental:ratios-v2:AAPL')).toBe(true);
        expect(store.has('fundamental:growth:AAPL')).toBe(true);
        expect(store.has('fundamental:estimates:v2:AAPL')).toBe(true);
        expect(store.has('fundamental:grades-consensus-v2:AAPL')).toBe(true);
        expect(store.has('fundamental:price-target-consensus:AAPL')).toBe(true);
        expect(store.has('fundamental:price-target-summary-v2:AAPL')).toBe(
            true
        );
    });

    it('한국 종목의 매출 성장률은 새 세대 키로 읽는다', async () => {
        await new CachedFundamentalProvider(
            makeInner()
        ).getIncomeStatementGrowth('005930.KS');
        expect(store.has('fundamental:growth:005930.KS:v2')).toBe(true);
    });
});

describe('CachedFundamentalProvider — getGradesConsensus TTL', () => {
    beforeEach(resetSharedState);

    const FMP = { strongBuy: 40, buy: 70, hold: 32, sell: 2, strongSell: 1 };
    const ttlOf = (key: string) =>
        (fakeRedis.set.mock.calls as unknown[][]).find(([k]) => k === key)?.[2];

    it('정상 값(yahoo·fmp)은 기본 TTL로 캐시된다', async () => {
        for (const source of ['yahoo', 'fmp'] as const) {
            resetSharedState();
            const provider = new CachedFundamentalProvider(
                makeInner({
                    getGradesConsensus: vi.fn(async () => ({
                        ...FMP,
                        source,
                    })),
                } as never)
            );
            await provider.getGradesConsensus('aapl');
            expect(ttlOf('fundamental:grades-consensus-v2:AAPL')).toEqual({
                ex: FMP_FUNDAMENTAL_CACHE_TTL_SECONDS,
            });
        }
    });

    it('Yahoo 실패로 내려온 FMP 값(yahooFailed)은 10분만 캐시된다', async () => {
        const provider = new CachedFundamentalProvider(
            makeInner({
                getGradesConsensus: vi.fn(async () => ({
                    ...FMP,
                    source: 'fmp',
                    yahooFailed: true,
                })),
            } as never)
        );
        await provider.getGradesConsensus('aapl');
        expect(ttlOf('fundamental:grades-consensus-v2:AAPL')).toEqual({
            ex: 10 * SECONDS_PER_MINUTE,
        });
    });
});

describe('CachedFundamentalProvider — getStockPeers enrich', () => {
    beforeEach(resetSharedState);

    it('우리가 페이지를 낼 수 없는 해외 상장 peer는 버리고 조회도 하지 않는다', async () => {
        // FMP peer 목록에는 해외 상장이 섞여 온다(실측: 2357.TW·6597.T·THS.L·PRO.MI).
        // 그 심볼로 key-metrics-ttm을 부르면 402가 나고(주 21건), 표가 거는
        // `/{symbol}/fundamental` 링크는 어차피 404다. 판정은 `[symbol]` 라우트·
        // 미들웨어와 같은 `isAdmissibleSymbolShape`을 쓴다.
        const getKeyMetricsTtm = vi.fn(async (_symbol: string) => null);
        const inner = makeInner({
            getStockPeers: vi.fn(async () => [
                { symbol: '2357.TW', companyName: 'Asus', marketCap: 1e10 },
                { symbol: '6597.T', companyName: 'HPC', marketCap: 2e9 },
                { symbol: 'THS.L', companyName: 'Tharisa', marketCap: 3e8 },
                { symbol: 'MSFT', companyName: 'Microsoft', marketCap: 2e12 },
                { symbol: 'BRK.B', companyName: 'Berkshire', marketCap: 9e11 },
                {
                    symbol: '005930.KS',
                    companyName: '삼성전자',
                    marketCap: 4e11,
                },
            ]),
            getKeyMetricsTtm,
        });
        const provider = new CachedFundamentalProvider(inner);

        const peers = await provider.getStockPeers('AAPL');

        expect(peers.map(p => p.symbol)).toEqual([
            'MSFT',
            'BRK.B',
            '005930.KS',
        ]);
        // 버린 심볼로는 FMP를 부르지도 않는다 — 402가 나던 지점이다.
        const probed = getKeyMetricsTtm.mock.calls.map(([s]) => s);
        expect(probed).not.toContain('2357.TW');
        expect(probed).not.toContain('6597.T');
        expect(probed).not.toContain('THS.L');
    });

    it('caches the ENRICHED list as a whole; warm call does zero round-trips', async () => {
        const inner = makeInner({
            getStockPeers: vi.fn(async () => [
                { symbol: 'MSFT', companyName: 'Microsoft', marketCap: 2e12 },
                { symbol: 'GOOG', companyName: 'Alphabet', marketCap: 1.5e12 },
            ]),
            getKeyMetricsTtm: vi.fn(async (s: string) =>
                s === 'MSFT'
                    ? {
                          peRatioTTM: 30,
                          priceToSalesRatioTTM: 11,
                          pbRatioTTM: null,
                          pegRatioTTM: null,
                          enterpriseValueOverEBITDATTM: null,
                          epsTTM: null,
                      }
                    : null
            ),
        });
        const provider = new CachedFundamentalProvider(inner);

        const peers = await provider.getStockPeers('AAPL');

        // MSFT has metrics → per/psr set; GOOG has null metrics → per/psr null
        expect(peers).toEqual([
            {
                symbol: 'MSFT',
                companyName: 'Microsoft',
                marketCap: 2e12,
                per: 30,
                psr: 11,
            },
            {
                symbol: 'GOOG',
                companyName: 'Alphabet',
                marketCap: 1.5e12,
                per: null,
                psr: null,
            },
        ]);

        // the ENRICHED list (incl. per/psr) is what's cached under the peers key,
        // not the raw peer list — the cached envelope carries per/psr.
        const cached = store.get('fundamental:peers-v2:AAPL') as {
            data: typeof peers;
        };
        expect(cached.data).toEqual(peers);

        const innerStockPeers = inner.getStockPeers as ReturnType<typeof vi.fn>;
        const innerKeyMetrics = inner.getKeyMetricsTtm as ReturnType<
            typeof vi.fn
        >;
        const stockPeersCallsAfterCold = innerStockPeers.mock.calls.length;
        const keyMetricsCallsAfterCold = innerKeyMetrics.mock.calls.length;

        // warm call: single Redis GET on the peers key, zero per-peer round-trips
        const second = await provider.getStockPeers('AAPL');
        expect(second).toEqual(peers);
        expect(innerStockPeers.mock.calls.length).toBe(
            stockPeersCallsAfterCold
        );
        expect(innerKeyMetrics.mock.calls.length).toBe(
            keyMetricsCallsAfterCold
        );
        expect(innerStockPeers).toHaveBeenCalledTimes(1);
    });

    it('returns empty array for a symbol with no peers (worst case)', async () => {
        const inner = makeInner({ getStockPeers: vi.fn(async () => []) });
        const provider = new CachedFundamentalProvider(inner);
        expect(await provider.getStockPeers('NONE')).toEqual([]);
    });

    it('enriches peers in parallel but calls the upstream once per unique symbol', async () => {
        const inner = makeInner({
            getStockPeers: vi.fn(async () => [
                { symbol: 'MSFT', companyName: 'Microsoft', marketCap: 2e12 },
                { symbol: 'MSFT', companyName: 'Microsoft', marketCap: 2e12 },
            ]),
            getKeyMetricsTtm: vi.fn(async () => ({
                peRatioTTM: 30,
                priceToSalesRatioTTM: 11,
                pbRatioTTM: null,
                pegRatioTTM: null,
                enterpriseValueOverEBITDATTM: null,
                epsTTM: null,
            })),
        });
        const provider = new CachedFundamentalProvider(inner);
        const peers = await provider.getStockPeers('AAPL');
        // 동일 peer 심볼은 조회 전에 dedupe된다 → 병렬 조회에서도 상류 호출 1회.
        // (dedupe가 없으면 두 요청이 동시에 캐시 미스로 떠서 2회 호출된다)
        expect(inner.getKeyMetricsTtm).toHaveBeenCalledTimes(1);
        expect(peers).toHaveLength(2);
        expect(peers[0].per).toBe(30);
    });

    it('caps the peer list to PEER_LIMIT (10) before enriching', async () => {
        const rawPeers = Array.from({ length: 12 }, (_, i) => ({
            symbol: `P${i}`,
            companyName: `Company ${i}`,
            marketCap: 1e9,
        }));
        const inner = makeInner({
            getStockPeers: vi.fn(async () => rawPeers),
            getKeyMetricsTtm: vi.fn(async () => ({
                peRatioTTM: 15,
                priceToSalesRatioTTM: 4,
                pbRatioTTM: null,
                pegRatioTTM: null,
                enterpriseValueOverEBITDATTM: null,
                epsTTM: null,
            })),
        });
        const provider = new CachedFundamentalProvider(inner);

        const peers = await provider.getStockPeers('AAPL');

        // 12 raw peers → capped to PEER_LIMIT
        expect(peers).toHaveLength(PEER_LIMIT);
        expect(peers.map((p: FundamentalPeerInput) => p.symbol)).toEqual(
            rawPeers.slice(0, PEER_LIMIT).map(p => p.symbol)
        );
        // each enriched peer carries per/psr from getKeyMetricsTtm
        expect(
            peers.every(
                (p: FundamentalPeerInput) => p.per === 15 && p.psr === 4
            )
        ).toBe(true);
        // enrich loop runs at most PEER_LIMIT times, distinct symbols → PEER_LIMIT inner calls
        expect(
            (inner.getKeyMetricsTtm as ReturnType<typeof vi.fn>).mock.calls
                .length
        ).toBeLessThanOrEqual(PEER_LIMIT);
        expect(inner.getKeyMetricsTtm).toHaveBeenCalledTimes(PEER_LIMIT);
    });

    it('one peer with null metrics does NOT break enrichment of the rest', async () => {
        const inner = makeInner({
            getStockPeers: vi.fn(async () => [
                { symbol: 'MSFT', companyName: 'Microsoft', marketCap: 2e12 },
                { symbol: 'BAD', companyName: 'Broken', marketCap: 1e9 },
                { symbol: 'GOOG', companyName: 'Alphabet', marketCap: 1.5e12 },
            ]),
            // BAD returns null (e.g. getKeyMetricsTtm caught an FMP failure → null)
            getKeyMetricsTtm: vi.fn(async (s: string) =>
                s === 'BAD'
                    ? null
                    : {
                          peRatioTTM: 20,
                          priceToSalesRatioTTM: 5,
                          pbRatioTTM: null,
                          pegRatioTTM: null,
                          enterpriseValueOverEBITDATTM: null,
                          epsTTM: null,
                      }
            ),
        });
        const provider = new CachedFundamentalProvider(inner);

        const peers = await provider.getStockPeers('AAPL');

        expect(peers).toHaveLength(3);
        // the null-metrics peer just gets per/psr null
        expect(peers[1]).toEqual({
            symbol: 'BAD',
            companyName: 'Broken',
            marketCap: 1e9,
            per: null,
            psr: null,
        });
        // the rest still enrich normally
        expect(peers[0].per).toBe(20);
        expect(peers[0].psr).toBe(5);
        expect(peers[2].per).toBe(20);
        expect(peers[2].psr).toBe(5);
    });

    it('peerKeyMetrics를 주면 peer per/psr을 그 출처에서 받고 inner는 부르지 않는다', async () => {
        const inner = makeInner({
            getStockPeers: vi.fn(async () => [
                {
                    symbol: 'GM',
                    companyName: 'General Motors',
                    marketCap: 5e10,
                },
                {
                    symbol: '005380.KS',
                    companyName: 'Hyundai Motor',
                    marketCap: 4e10,
                },
            ]),
        });
        const peerKeyMetrics = vi.fn(async (s: string) => ({
            peRatioTTM: s === '005380.KS' ? 5 : 7,
            priceToSalesRatioTTM: s === '005380.KS' ? 0.3 : 0.4,
            pbRatioTTM: null,
            pegRatioTTM: null,
            enterpriseValueOverEBITDATTM: null,
            epsTTM: null,
        }));
        const provider = new CachedFundamentalProvider(
            inner,
            null,
            peerKeyMetrics
        );

        const peers = await provider.getStockPeers('F');

        expect(peers.map(p => [p.symbol, p.per, p.psr])).toEqual([
            ['GM', 7, 0.4],
            ['005380.KS', 5, 0.3],
        ]);
        expect(peerKeyMetrics).toHaveBeenCalledWith('005380.KS');
        expect(inner.getKeyMetricsTtm).not.toHaveBeenCalled();
    });
});

describe('CachedFundamentalProvider — key-metrics/ratios pair', () => {
    beforeEach(() => {
        resetSharedState();
        __resetInFlightForTests();
    });

    const metrics = {
        peRatioTTM: 10,
        priceToSalesRatioTTM: 3,
        pbRatioTTM: null,
        pegRatioTTM: null,
        enterpriseValueOverEBITDATTM: null,
        epsTTM: null,
    };
    const ratios = { dividendYieldTTM: 0.01 } as unknown as NonNullable<
        Awaited<ReturnType<FundamentalProvider['getRatiosTtm']>>
    >;

    function makePairInner(overrides: Partial<FundamentalProvider> = {}) {
        return makeInner({
            getKeyMetricsTtm: vi.fn(async () => metrics),
            getRatiosTtm: vi.fn(async () => ratios),
            ...overrides,
        });
    }

    it('key-metrics miss fills ratios too: ratios is then a Redis hit', async () => {
        const inner = makePairInner();
        const provider = new CachedFundamentalProvider(inner);

        expect(await provider.getKeyMetricsTtm('aapl')).toEqual(metrics);
        expect(store.has('fundamental:ratios-v2:AAPL')).toBe(true);

        expect(await provider.getRatiosTtm('aapl')).toEqual(ratios);
        expect(inner.getKeyMetricsTtm).toHaveBeenCalledTimes(1);
        expect(inner.getRatiosTtm).toHaveBeenCalledTimes(1);
    });

    it('ratios miss fills key-metrics too (reverse order)', async () => {
        const inner = makePairInner();
        const provider = new CachedFundamentalProvider(inner);

        expect(await provider.getRatiosTtm('aapl')).toEqual(ratios);
        expect(store.has('fundamental:key-metrics-v2:AAPL')).toBe(true);

        expect(await provider.getKeyMetricsTtm('aapl')).toEqual(metrics);
        expect(inner.getKeyMetricsTtm).toHaveBeenCalledTimes(1);
        expect(inner.getRatiosTtm).toHaveBeenCalledTimes(1);
    });

    it('a failed sibling write does not affect the requested value or its own key', async () => {
        // fetchValuationPair writes the sibling (ratios) first; make that Redis write fail.
        fakeRedis.set.mockImplementationOnce(async () => {
            throw new Error('redis write failed');
        });
        const inner = makePairInner();
        const provider = new CachedFundamentalProvider(inner);

        expect(await provider.getKeyMetricsTtm('aapl')).toEqual(metrics);
        expect(store.has('fundamental:key-metrics-v2:AAPL')).toBe(true);
        expect(store.has('fundamental:ratios-v2:AAPL')).toBe(false);
    });

    it('caches a legit null pair for both keys', async () => {
        const inner = makePairInner({
            getKeyMetricsTtm: vi.fn(async () => null),
            getRatiosTtm: vi.fn(async () => null),
        });
        const provider = new CachedFundamentalProvider(inner);

        expect(await provider.getKeyMetricsTtm('NODATA')).toBeNull();
        expect(await provider.getRatiosTtm('NODATA')).toBeNull();
        expect(store.has('fundamental:key-metrics-v2:NODATA')).toBe(true);
        expect(store.has('fundamental:ratios-v2:NODATA')).toBe(true);
        expect(inner.getRatiosTtm).toHaveBeenCalledTimes(1);
    });

    it('inner throw: neither key is written, both return null, error logged', async () => {
        const error = new Error('FMP 503');
        const inner = makePairInner({
            getRatiosTtm: vi.fn(async () => {
                throw error;
            }),
        });
        const provider = new CachedFundamentalProvider(inner);
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        let logged: unknown[][];
        try {
            expect(await provider.getKeyMetricsTtm('ERR')).toBeNull();
            expect(await provider.getRatiosTtm('ERR')).toBeNull();
            logged = spy.mock.calls.slice();
        } finally {
            spy.mockRestore();
        }

        expect(store.has('fundamental:key-metrics-v2:ERR')).toBe(false);
        expect(store.has('fundamental:ratios-v2:ERR')).toBe(false);
        expect(logged.some(args => args[1] === error)).toBe(true);
        expect(logged.length).toBe(2);
    });

    it('peer enrichment also fills fundamental:ratios-v2:<PEER>', async () => {
        const inner = makePairInner({
            getStockPeers: vi.fn(async () => [
                { symbol: 'MSFT', companyName: 'Microsoft', marketCap: 2e12 },
                { symbol: 'GOOG', companyName: 'Alphabet', marketCap: 1.5e12 },
            ]),
        });
        const provider = new CachedFundamentalProvider(inner);

        await provider.getStockPeers('AAPL');

        expect(store.has('fundamental:ratios-v2:MSFT')).toBe(true);
        expect(store.has('fundamental:ratios-v2:GOOG')).toBe(true);
        expect(await provider.getRatiosTtm('MSFT')).toEqual(ratios);
        expect(inner.getRatiosTtm).toHaveBeenCalledTimes(2);
    });
});

describe('CachedFundamentalProvider — getStockPeersRaw', () => {
    beforeEach(resetSharedState);

    it('화면용 raw 경로도 해외 상장 peer를 걸러낸다', async () => {
        // peers 표는 이 경로에서 온다. enrich 경로만 고치면 402는 멎지만 표가 거는
        // `/{symbol}/fundamental` 링크는 그대로 404로 남는다 — 리뷰에서 잡힌 누락.
        const inner = makeInner({
            getStockPeers: vi.fn(async () => [
                { symbol: '2357.TW', companyName: 'Asus', marketCap: 1e10 },
                { symbol: 'THS.L', companyName: 'Tharisa', marketCap: 3e8 },
                { symbol: 'MSFT', companyName: 'Microsoft', marketCap: 2e12 },
                {
                    symbol: 'PBR-A',
                    companyName: 'Petrobras A',
                    marketCap: 5e10,
                },
            ]),
        });
        const provider = new CachedFundamentalProvider(inner);

        const peers = await provider.getStockPeersRaw('AAPL');

        expect(peers.map(p => p.symbol)).toEqual(['MSFT', 'PBR-A']);
    });

    it('getStockPeersRaw caches raw peers WITHOUT enrich (no getKeyMetricsTtm calls)', async () => {
        resetSharedState();
        const inner = makeInner({
            getStockPeers: vi.fn(async () => [
                { symbol: 'MSFT', companyName: 'Microsoft', marketCap: 3e12 },
            ]),
            getKeyMetricsTtm: vi.fn(async () => ({
                peRatioTTM: 10,
                priceToSalesRatioTTM: 3,
                pbRatioTTM: null,
                pegRatioTTM: null,
                enterpriseValueOverEBITDATTM: null,
                epsTTM: null,
            })),
        });
        const provider = new CachedFundamentalProvider(inner);

        const peers = await provider.getStockPeersRaw('AAPL');

        expect(peers).toEqual([
            { symbol: 'MSFT', companyName: 'Microsoft', marketCap: 3e12 },
        ]);
        // enrich가 일어나지 않아야 한다(per/psr fan-out 제거)
        expect(inner.getKeyMetricsTtm).not.toHaveBeenCalled();
        // raw 목록은 별도 키로 캐싱
        expect(store.has('fundamental:peers-raw:AAPL')).toBe(true);

        // 2번째 호출은 캐시 hit → inner.getStockPeers 추가 호출 없음
        await provider.getStockPeersRaw('AAPL');
        expect(inner.getStockPeers).toHaveBeenCalledTimes(1);
    });

    it('enrich 경로는 raw 캐시를 재사용해 FMP stock-peers를 한 번만 받는다', async () => {
        const inner = makeInner({
            getStockPeers: vi.fn(async () => [
                { symbol: 'MSFT', companyName: 'Microsoft', marketCap: 3e12 },
            ]),
        });
        const provider = new CachedFundamentalProvider(inner);

        await provider.getStockPeersRaw('AAPL');
        const enriched = await provider.getStockPeers('AAPL');

        expect(enriched.map(p => p.symbol)).toEqual(['MSFT']);
        expect(inner.getStockPeers).toHaveBeenCalledTimes(1);
        expect(store.has('fundamental:peers-v2:AAPL')).toBe(true);
    });

    it('getStockPeersRaw caps result at PEER_LIMIT (no getKeyMetricsTtm calls)', async () => {
        const rawPeers = Array.from({ length: PEER_LIMIT + 3 }, (_, i) => ({
            symbol: `P${i}`,
            companyName: `Company ${i}`,
            marketCap: 1e9,
        }));
        const inner = makeInner({
            getStockPeers: vi.fn(async () => rawPeers),
            getKeyMetricsTtm: vi.fn(async () => ({
                peRatioTTM: 10,
                priceToSalesRatioTTM: 3,
                pbRatioTTM: null,
                pegRatioTTM: null,
                enterpriseValueOverEBITDATTM: null,
                epsTTM: null,
            })),
        });
        const provider = new CachedFundamentalProvider(inner);

        const peers = await provider.getStockPeersRaw('AAPL');

        // inner returns more than PEER_LIMIT → result must be capped
        expect(peers).toHaveLength(PEER_LIMIT);
        expect(peers.map((p: FundamentalPeerInput) => p.symbol)).toEqual(
            rawPeers.slice(0, PEER_LIMIT).map(p => p.symbol)
        );
        // enrich must NOT happen (no getKeyMetricsTtm fan-out)
        expect(inner.getKeyMetricsTtm).not.toHaveBeenCalled();
    });
});

describe('CachedFundamentalProvider — sector + pass-through', () => {
    beforeEach(resetSharedState);

    it('caches sector performance under fundamental:sector-performance:<DATE>', async () => {
        const inner = makeInner({
            getSectorPerformanceSnapshot: vi.fn(async () => [
                { sector: 'Technology', changesPercentage: 1.2 },
            ]),
        });
        const provider = new CachedFundamentalProvider(inner);

        const out = await provider.getSectorPerformanceSnapshot('2026-06-04');
        expect(out).toEqual([{ sector: 'Technology', changesPercentage: 1.2 }]);
        expect(store.has('fundamental:sector-performance:2026-06-04')).toBe(
            true
        );

        await provider.getSectorPerformanceSnapshot('2026-06-04');
        expect(inner.getSectorPerformanceSnapshot).toHaveBeenCalledTimes(1);
    });

    it('keys sector snapshot by date, not symbol (different dates miss separately)', async () => {
        const inner = makeInner({
            getSectorPerformanceSnapshot: vi.fn(async () => [
                { sector: 'Energy', changesPercentage: -0.5 },
            ]),
        });
        const provider = new CachedFundamentalProvider(inner);
        await provider.getSectorPerformanceSnapshot('2026-06-04');
        await provider.getSectorPerformanceSnapshot('2026-06-05');
        expect(inner.getSectorPerformanceSnapshot).toHaveBeenCalledTimes(2);
        expect(store.has('fundamental:sector-performance:2026-06-04')).toBe(
            true
        );
        expect(store.has('fundamental:sector-performance:2026-06-05')).toBe(
            true
        );
    });

    it('passes getEarningsReports through — the DB loader owns that cache', async () => {
        const inner = makeInner({
            getEarningsReports: vi.fn(async () => []),
        });
        const provider = new CachedFundamentalProvider(inner);

        await provider.getEarningsReports('AAPL', 5);
        await provider.getEarningsReports('AAPL', 5);

        expect(inner.getEarningsReports).toHaveBeenCalledTimes(2);
        expect(store.size).toBe(0);
    });

    describe('getEarningsReport (다음 실적 일정)', () => {
        beforeEach(() => {
            vi.useFakeTimers({ toFake: ['Date'] });
            vi.setSystemTime(new Date('2026-10-11T12:00:00Z'));
        });
        afterEach(() => vi.useRealTimers());

        it('fundamental:earnings-next:<SYM>에 캐싱하고, 실적일이 멀면 6시간 둔다', async () => {
            const inner = makeInner({
                getEarningsReport: vi.fn(async () => ({
                    symbol: 'AAPL',
                    earningsDate: '2026-10-30',
                })),
            });
            const provider = new CachedFundamentalProvider(inner);

            await provider.getEarningsReport('aapl');
            const second = await provider.getEarningsReport('AAPL');

            expect(second).toEqual({
                symbol: 'AAPL',
                earningsDate: '2026-10-30',
            });
            expect(inner.getEarningsReport).toHaveBeenCalledTimes(1);
            expect(fakeRedis.set).toHaveBeenCalledWith(
                'fundamental:earnings-next:AAPL',
                expect.anything(),
                { ex: SECONDS_PER_QUARTER_DAY }
            );
        });

        it('캐시된 실적일이 지나면 그 값을 쓰지 않고 다시 받는다', async () => {
            const getEarningsReport = vi
                .fn()
                .mockResolvedValueOnce({
                    symbol: 'AAPL',
                    earningsDate: '2026-10-12',
                })
                .mockResolvedValueOnce({
                    symbol: 'AAPL',
                    earningsDate: '2027-01-28',
                });
            const provider = new CachedFundamentalProvider(
                makeInner({ getEarningsReport })
            );

            await provider.getEarningsReport('AAPL');
            // 실적일(10-12)이 지난 뒤 — 캐시 TTL이 남아 있어도 옛 일정을 돌려주면 안 된다.
            vi.setSystemTime(new Date('2026-10-13T12:00:00Z'));
            const next = await provider.getEarningsReport('AAPL');

            expect(next).toEqual({
                symbol: 'AAPL',
                earningsDate: '2027-01-28',
            });
            expect(getEarningsReport).toHaveBeenCalledTimes(2);
        });

        it('방금 받은 값이 지난 실적일이면 돌려주되 저장하지 않는다', async () => {
            const getEarningsReport = vi.fn(async () => ({
                symbol: 'AAPL',
                earningsDate: '2026-07-30',
            }));
            const provider = new CachedFundamentalProvider(
                makeInner({ getEarningsReport })
            );

            expect(await provider.getEarningsReport('AAPL')).toEqual({
                symbol: 'AAPL',
                earningsDate: '2026-07-30',
            });
            await provider.getEarningsReport('AAPL');

            expect(store.has('fundamental:earnings-next:AAPL')).toBe(false);
            expect(getEarningsReport).toHaveBeenCalledTimes(2);
        });

        it('실적일이 하루 안이면 1시간만 둔다', async () => {
            const provider = new CachedFundamentalProvider(
                makeInner({
                    getEarningsReport: vi.fn(async () => ({
                        symbol: 'AAPL',
                        earningsDate: '2026-10-12',
                    })),
                })
            );

            await provider.getEarningsReport('AAPL');

            expect(fakeRedis.set).toHaveBeenCalledWith(
                'fundamental:earnings-next:AAPL',
                expect.anything(),
                { ex: SECONDS_PER_HOUR }
            );
        });

        it('일정이 없으면(null) 1시간 캐싱하고, FMP 장애는 캐싱하지 않는다', async () => {
            const failing = makeInner({
                getEarningsReport: vi.fn(async () => {
                    throw new Error('FMP earnings 429');
                }),
            });
            await expect(
                new CachedFundamentalProvider(failing).getEarningsReport('AAPL')
            ).rejects.toThrow('FMP earnings 429');
            expect(store.has('fundamental:earnings-next:AAPL')).toBe(false);

            const empty = makeInner({
                getEarningsReport: vi.fn(async () => null),
            });
            const provider = new CachedFundamentalProvider(empty);
            await provider.getEarningsReport('SPY');
            await provider.getEarningsReport('SPY');
            expect(empty.getEarningsReport).toHaveBeenCalledTimes(1);
            expect(fakeRedis.set).toHaveBeenCalledWith(
                'fundamental:earnings-next:SPY',
                expect.anything(),
                { ex: SECONDS_PER_HOUR }
            );
        });
    });

    it('passes through historical sector performance without caching', async () => {
        const inner = makeInner();
        const provider = new CachedFundamentalProvider(inner);
        expect(
            await provider.getHistoricalSectorPerformance('Technology')
        ).toEqual([]);
        expect(store.size).toBe(0);
    });
});
