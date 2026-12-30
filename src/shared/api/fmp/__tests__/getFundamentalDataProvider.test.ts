import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { SECONDS_PER_DAY } from '@/shared/config/time';
import { MODULE_LOAD_TIMEOUT_MS } from '@/shared/test-utils/testTimeouts';

vi.mock('@/shared/api/e2eEnv', () => ({ isE2E: () => false }));

describe('getFundamentalDataProvider (prod)', () => {
    // 첫 케이스가 콜드 적재(변환 + 외부 의존 로드)를 본문에서 치르지 않게 미리 받는다.
    // 첫 케이스는 이 레지스트리를 그대로 쓰고, 이후 리셋 뒤 재평가는 변환 결과를 재사용한다.
    beforeAll(async () => {
        await Promise.all([
            import('@/shared/api/fmp/getFundamentalDataProvider'),
            import('@/shared/api/fmp/CachedFundamentalProvider'),
        ]);
    }, MODULE_LOAD_TIMEOUT_MS);

    afterEach(() => {
        vi.useRealTimers();
        // doMock을 쓰는 케이스가 단언 도중 실패해도 목이 다음 케이스로 새지 않게 여기서 푼다.
        vi.doUnmock('@/shared/api/fmp/httpClient');
        vi.doUnmock('@/shared/cache/redisClient');
        vi.resetModules();
    });

    it('returns a CachedFundamentalProvider instance in prod', async () => {
        const { getFundamentalDataProvider } =
            await import('@/shared/api/fmp/getFundamentalDataProvider');
        const { CachedFundamentalProvider } =
            await import('@/shared/api/fmp/CachedFundamentalProvider');
        expect(getFundamentalDataProvider()).toBeInstanceOf(
            CachedFundamentalProvider
        );
    });

    it('returns the same singleton across calls', async () => {
        const { getFundamentalDataProvider } =
            await import('@/shared/api/fmp/getFundamentalDataProvider');
        expect(getFundamentalDataProvider()).toBe(getFundamentalDataProvider());
    });

    it('keeps the FMP path for US symbols', async () => {
        const { getFundamentalDataProvider } =
            await import('@/shared/api/fmp/getFundamentalDataProvider');
        expect(getFundamentalDataProvider('AAPL')).toBe(
            getFundamentalDataProvider()
        );
    });

    it('keeps the FMP path for crypto symbols', async () => {
        const { getFundamentalDataProvider } =
            await import('@/shared/api/fmp/getFundamentalDataProvider');
        expect(getFundamentalDataProvider('BTCUSD')).toBe(
            getFundamentalDataProvider()
        );
    });

    it('routes Korean symbols to a different provider than FMP', async () => {
        // FMP 플랜이 KRX를 커버하지 않아 yahoo 백엔드로 가야 한다.
        const { getFundamentalDataProvider } =
            await import('@/shared/api/fmp/getFundamentalDataProvider');
        expect(getFundamentalDataProvider('005930.KS')).not.toBe(
            getFundamentalDataProvider('AAPL')
        );
    });

    it('FMP 경로의 peer enrich는 한국 peer를 yahoo 경로로 보낸다', async () => {
        // FMP peer 목록에 현대차가 섞여 와도 FMP key-metrics-ttm(한국은 402)을 부르지 않는다.
        const fmpFetch = vi.fn(
            async (path: string, _params: { symbol: string }) =>
                path === 'stock-peers'
                    ? [
                          {
                              symbol: '005380.KS',
                              companyName: 'Hyundai Motor',
                              marketCap: 4e10,
                          },
                      ]
                    : []
        );
        vi.doMock('@/shared/api/fmp/httpClient', () => ({ fmpGet: fmpFetch }));
        vi.doMock('@/shared/cache/redisClient', () => ({
            getRedisClient: () => null,
        }));
        const { getFundamentalDataProvider } =
            await import('@/shared/api/fmp/getFundamentalDataProvider');
        const kr = getFundamentalDataProvider('005380.KS');
        const krMetrics = {
            peRatioTTM: 5,
            priceToSalesRatioTTM: 0.3,
            pbRatioTTM: null,
            pegRatioTTM: null,
            enterpriseValueOverEBITDATTM: null,
            epsTTM: null,
        };
        const krSpy = vi
            .spyOn(kr, 'getKeyMetricsTtm')
            .mockResolvedValue(krMetrics);

        const peers = await getFundamentalDataProvider('F').getStockPeers('F');

        expect(peers).toEqual([
            {
                symbol: '005380.KS',
                companyName: 'Hyundai Motor',
                marketCap: 4e10,
                per: 5,
                psr: 0.3,
            },
        ]);
        expect(krSpy).toHaveBeenCalledWith('005380.KS');
        expect(
            fmpFetch.mock.calls.filter(
                ([, params]) => params.symbol === '005380.KS'
            )
        ).toEqual([]);
    });

    it('현금흐름이 읽는 연간 재무제표도 다음 실적일에 맞춘 TTL로 저장한다', async () => {
        // 결산(2024-12-31)의 다음 결산일이 지났고 발표까지 12일 남았다: 7일 여유를 뺀 5일만 둔다.
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-01-10T12:00:00Z'));
        const set = vi.fn(async () => 'OK');
        vi.doMock('@/shared/cache/redisClient', () => ({
            getRedisClient: () => ({ get: async () => null, set }),
        }));
        vi.doMock('@/shared/api/fmp/httpClient', () => ({
            fmpGet: async () => [
                { fiscalYear: '2024', period: 'FY', date: '2024-12-31' },
            ],
        }));
        const { getFundamentalDataProvider } =
            await import('@/shared/api/fmp/getFundamentalDataProvider');
        const provider = getFundamentalDataProvider('AAPL');
        const earnings = vi
            .spyOn(provider, 'getEarningsReport')
            .mockResolvedValue({ symbol: 'AAPL', earningsDate: '2026-01-22' });

        await provider.getCashFlowStatement('AAPL');

        expect(earnings).toHaveBeenCalledWith('AAPL');
        expect(set).toHaveBeenCalledWith(
            'financials:cashflow:AAPL:annual',
            expect.anything(),
            { ex: 5 * SECONDS_PER_DAY }
        );
    });

    it('FMP 경로는 시가총액과 PER을 지금 시세로 맞추고 FMP를 다시 부르지 않는다', async () => {
        const quote = { price: 100 };
        const fmpFetch = vi.fn(async (path: string) => {
            if (path === 'quote')
                return [{ symbol: 'AAPL', name: 'Apple', ...quote }];
            if (path === 'profile')
                return [{ symbol: 'AAPL', price: 100, marketCap: 1_000 }];
            if (path === 'ratios-ttm')
                return [
                    { priceToEarningsRatioTTM: 20, netIncomePerShareTTM: 5 },
                ];
            return [];
        });
        const store = new Map<string, unknown>();
        vi.doMock('@/shared/api/fmp/httpClient', () => ({ fmpGet: fmpFetch }));
        vi.doMock('@/shared/cache/redisClient', () => ({
            getRedisClient: () => ({
                get: async (key: string) => store.get(key) ?? null,
                set: async (key: string, value: unknown) => {
                    store.set(key, value);
                },
            }),
        }));
        const { getFundamentalDataProvider } =
            await import('@/shared/api/fmp/getFundamentalDataProvider');
        const provider = getFundamentalDataProvider('AAPL');
        await provider.getProfile('AAPL');
        await provider.getKeyMetricsTtm('AAPL');

        quote.price = 110;
        store.delete('quote:snapshot:AAPL');

        expect((await provider.getProfile('AAPL'))?.marketCap).toBe(1_100);
        expect(
            (await provider.getKeyMetricsTtm('AAPL'))?.peRatioTTM
        ).toBeCloseTo(22, 10);
        expect(
            fmpFetch.mock.calls.filter(([path]) => path !== 'quote')
        ).toHaveLength(4);
    });

    it('데이터가 없는 종목은 엔드포인트마다 FMP를 한 번만 부르고 null을 준다', async () => {
        const fmpFetch = vi.fn(async (path: string) =>
            path === 'quote'
                ? [{ symbol: 'ZZZZ', name: 'Unknown', price: 100 }]
                : []
        );
        const store = new Map<string, unknown>();
        vi.doMock('@/shared/api/fmp/httpClient', () => ({ fmpGet: fmpFetch }));
        vi.doMock('@/shared/cache/redisClient', () => ({
            getRedisClient: () => ({
                get: async (key: string) => store.get(key) ?? null,
                set: async (key: string, value: unknown) => {
                    store.set(key, value);
                },
            }),
        }));
        const { getFundamentalDataProvider } =
            await import('@/shared/api/fmp/getFundamentalDataProvider');
        const provider = getFundamentalDataProvider('ZZZZ');

        expect(await provider.getProfile('ZZZZ')).toBeNull();
        expect(await provider.getProfile('ZZZZ')).toBeNull();
        expect(await provider.getKeyMetricsTtm('ZZZZ')).toBeNull();
        expect(await provider.getRatiosTtm('ZZZZ')).toBeNull();

        expect(
            fmpFetch.mock.calls
                .map(([path]) => path)
                .filter(path => path !== 'quote')
                .toSorted()
        ).toEqual(['key-metrics-ttm', 'profile', 'ratios-ttm']);
    });

    it.each(['005930.KS', '247540.KQ', '005930.ks'])(
        'returns the same KR singleton for %s',
        async symbol => {
            const { getFundamentalDataProvider } =
                await import('@/shared/api/fmp/getFundamentalDataProvider');
            expect(getFundamentalDataProvider(symbol)).toBe(
                getFundamentalDataProvider('005930.KS')
            );
        }
    );
});
