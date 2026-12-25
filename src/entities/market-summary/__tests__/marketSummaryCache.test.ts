vi.mock('server-only', () => ({}));

const { mockGetMarketSummary, mockRedisGet, mockRedisSet, mockRedisCtor } =
    vi.hoisted(() => ({
        mockGetMarketSummary: vi.fn(),
        mockRedisGet: vi.fn(),
        mockRedisSet: vi.fn(),
        mockRedisCtor: vi.fn(),
    }));
const { mockTtl, mockGetYahooChartQuotes, mockGetYahooPriceAt } = vi.hoisted(
    () => ({
        mockTtl: vi.fn(() => 60),
        mockGetYahooChartQuotes: vi.fn(),
        mockGetYahooPriceAt: vi.fn(),
    })
);

vi.mock('@/shared/api/yahoo/yahooChartQuote', () => ({
    getYahooChartQuotes: mockGetYahooChartQuotes,
}));

vi.mock('@/shared/api/yahoo/yahooPriceAt', () => ({
    getYahooPriceAt: mockGetYahooPriceAt,
}));

vi.mock('@y0ngha/siglens-core', async () => ({
    ...(await vi.importActual('@y0ngha/siglens-core')),
    getMarketSummary: mockGetMarketSummary,
    computeBarsEffectiveTtl: mockTtl,
}));

vi.mock('@upstash/redis', () => ({
    Redis: vi.fn().mockImplementation(function (opts: unknown) {
        mockRedisCtor(opts);
        return { get: mockRedisGet, set: mockRedisSet };
    }),
}));

import type { MarketSummaryData } from '@y0ngha/siglens-core';
import { MARKET_INDICES, SECTOR_ETFS } from '@/shared/config/dashboard-tickers';
import {
    KR_DASHBOARD_SCOPE,
    US_DASHBOARD_SCOPE,
} from '@/shared/config/dashboardScope';
import { marketSummaryConfigFingerprint } from '../api/marketSummaryCache';

delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;

const mockProvider = {} as import('@y0ngha/siglens-core').MarketDataProvider;

const sampleSummary: MarketSummaryData = {
    indices: [
        {
            symbol: 'SPY',
            fmpSymbol: '^GSPC',
            displayName: 'S&P 500',
            koreanName: 'S&P 500',
            price: 5000,
            changesPercentage: 0.5,
        },
    ],
    sectors: [
        {
            symbol: 'XLK',
            sectorName: 'Technology',
            koreanName: '기술',
            price: 200,
            changesPercentage: 1.2,
        },
    ],
};

const partialSummary: MarketSummaryData = {
    indices: [
        {
            symbol: 'SPY',
            fmpSymbol: '^GSPC',
            displayName: 'S&P 500',
            koreanName: 'S&P 500',
            price: 5000,
            changesPercentage: 0.5,
        },
    ],
    sectors: [
        {
            symbol: 'XLK',
            sectorName: 'Technology',
            koreanName: '기술',
            price: 0,
            changesPercentage: 0,
        },
    ],
};

const zeroSummary: MarketSummaryData = {
    indices: [
        {
            symbol: 'SPY',
            fmpSymbol: '^GSPC',
            displayName: 'S&P 500',
            koreanName: 'S&P 500',
            price: 0,
            changesPercentage: 0,
        },
    ],
    sectors: [
        {
            symbol: 'XLK',
            sectorName: 'Technology',
            koreanName: '기술',
            price: 0,
            changesPercentage: 0,
        },
    ],
};

async function loadWithEnv(opts: { url?: string; token?: string }) {
    process.env.UPSTASH_REDIS_REST_URL = opts.url ?? '';
    process.env.UPSTASH_REDIS_REST_TOKEN = opts.token ?? '';
    vi.resetModules();
    return import('../api/marketSummaryCache');
}

describe('getCachedMarketSummary', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockTtl.mockReturnValue(60);
        mockGetYahooChartQuotes.mockResolvedValue(new Map());
        // 장중(수 10:00 ET): 공식 종가 덮기와 TTL 상한이 없다.
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-09T15:00:00Z'));
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
        delete process.env.UPSTASH_REDIS_REST_URL;
        delete process.env.UPSTASH_REDIS_REST_TOKEN;
    });

    it('Redis env 없으면 getMarketSummary 직행', async () => {
        mockGetMarketSummary.mockResolvedValue(sampleSummary);
        const mod = await loadWithEnv({});
        const r = await mod.getCachedMarketSummary(
            mockProvider,
            US_DASHBOARD_SCOPE
        );
        expect(mockRedisCtor).not.toHaveBeenCalled();
        expect(mockGetMarketSummary).toHaveBeenCalledWith(
            mockProvider,
            MARKET_INDICES,
            SECTOR_ETFS
        );
        expect(r).toEqual(sampleSummary);
    });

    it('Redis hit 시 getMarketSummary 미호출, 설정 fingerprint 캐시값 반환', async () => {
        mockRedisGet.mockResolvedValue({
            data: { summary: sampleSummary, settled: true },
        });
        const mod = await loadWithEnv({
            url: 'https://x.upstash.io',
            token: 't',
        });
        const r = await mod.getCachedMarketSummary(
            mockProvider,
            US_DASHBOARD_SCOPE
        );
        expect(mockRedisGet).toHaveBeenCalledWith(
            expect.stringMatching(/^market:summary:us:[a-f0-9]{12}$/)
        );
        expect(mockGetMarketSummary).not.toHaveBeenCalled();
        expect(r).toEqual(sampleSummary);
    });

    it('Redis miss 시 getMarketSummary 호출 후 fingerprint key로 저장', async () => {
        mockRedisGet.mockResolvedValue(null);
        mockGetMarketSummary.mockResolvedValue(sampleSummary);
        mockRedisSet.mockResolvedValue('OK');
        const mod = await loadWithEnv({
            url: 'https://x.upstash.io',
            token: 't',
        });
        await mod.getCachedMarketSummary(mockProvider, US_DASHBOARD_SCOPE);
        expect(mockRedisSet).toHaveBeenCalledWith(
            expect.stringMatching(/^market:summary:us:[a-f0-9]{12}$/),
            { data: { summary: sampleSummary, settled: true } },
            { ex: 60 }
        );
    });

    it('전 종목 price=0 번들은 set 미호출', async () => {
        mockRedisGet.mockResolvedValue(null);
        mockGetMarketSummary.mockResolvedValue(zeroSummary);
        const mod = await loadWithEnv({
            url: 'https://x.upstash.io',
            token: 't',
        });
        await mod.getCachedMarketSummary(mockProvider, US_DASHBOARD_SCOPE);
        expect(mockRedisSet).not.toHaveBeenCalled();
    });

    it('일부 종목 price=0인 부분 실패 번들도 set 미호출', async () => {
        mockRedisGet.mockResolvedValue(null);
        mockGetMarketSummary.mockResolvedValue(partialSummary);
        const mod = await loadWithEnv({
            url: 'https://x.upstash.io',
            token: 't',
        });
        await mod.getCachedMarketSummary(mockProvider, US_DASHBOARD_SCOPE);
        expect(mockRedisSet).not.toHaveBeenCalled();
    });

    it('Redis get 예외는 흡수하고 provider fallback', async () => {
        const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        mockRedisGet.mockRejectedValue(new Error('redis down'));
        mockGetMarketSummary.mockResolvedValue(sampleSummary);
        const mod = await loadWithEnv({
            url: 'https://x.upstash.io',
            token: 't',
        });
        const r = await mod.getCachedMarketSummary(
            mockProvider,
            US_DASHBOARD_SCOPE
        );
        expect(errSpy).toHaveBeenCalled();
        expect(r).toEqual(sampleSummary);
        errSpy.mockRestore();
    });

    it('Redis set 예외는 흡수하고 fresh 반환', async () => {
        const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        mockRedisGet.mockResolvedValue(null);
        mockGetMarketSummary.mockResolvedValue(sampleSummary);
        mockRedisSet.mockRejectedValue(new Error('redis write fail'));
        const mod = await loadWithEnv({
            url: 'https://x.upstash.io',
            token: 't',
        });
        const r = await mod.getCachedMarketSummary(
            mockProvider,
            US_DASHBOARD_SCOPE
        );
        expect(errSpy).toHaveBeenCalled();
        expect(r).toEqual(sampleSummary);
        errSpy.mockRestore();
    });

    /**
     * `scope.id`가 키에 들어가는 것이 두 시장을 가르는 **유일한** 장치다.
     * 빠지면 먼저 워밍된 시장이 양쪽에 서빙된다 — 렌더도 숫자도 멀쩡해 보인다.
     */
    it('kr scope는 kr 접두 키를 쓴다', async () => {
        mockRedisGet.mockResolvedValue(null);
        mockGetMarketSummary.mockResolvedValue(sampleSummary);
        mockRedisSet.mockResolvedValue('OK');
        const mod = await loadWithEnv({
            url: 'https://x.upstash.io',
            token: 't',
        });

        await mod.getCachedMarketSummary(mockProvider, KR_DASHBOARD_SCOPE);

        expect(mockRedisGet).toHaveBeenCalledWith(
            expect.stringMatching(/^market:summary:kr:[a-f0-9]{12}$/)
        );
    });

    it('두 시장의 fingerprint가 서로 다르다', () => {
        expect(marketSummaryConfigFingerprint(KR_DASHBOARD_SCOPE)).not.toBe(
            marketSummaryConfigFingerprint(US_DASHBOARD_SCOPE)
        );
    });

    describe('미국 마감 뒤 공식 종가', () => {
        const yahoo = () =>
            new Map([
                [
                    '^GSPC',
                    {
                        price: 5002,
                        changePct: 0.54,
                        timeIso: '2026-12-09T21:30:00.000Z',
                    },
                ],
            ]);

        async function read(at: string, scope = US_DASHBOARD_SCOPE) {
            vi.setSystemTime(new Date(at));
            mockTtl.mockReturnValue(50_000);
            mockRedisGet.mockResolvedValue(null);
            mockRedisSet.mockResolvedValue('OK');
            mockGetMarketSummary.mockResolvedValue(sampleSummary);
            mockGetYahooChartQuotes.mockResolvedValue(yahoo());
            const mod = await loadWithEnv({
                url: 'https://x.upstash.io',
                token: 't',
            });
            return mod.getCachedMarketSummary(mockProvider, scope);
        }

        const ttlWritten = () => mockRedisSet.mock.calls.map(call => call[2]);

        it('장중에는 Yahoo를 읽지 않고 TTL 그대로다', async () => {
            const result = await read('2026-12-09T20:59:00Z');

            expect(mockGetYahooChartQuotes).not.toHaveBeenCalled();
            expect(ttlWritten()).toEqual([{ ex: 50_000 }]);
            expect(result).toEqual(sampleSummary);
        });

        it('마감 직후에는 마감 + 40분에 만료되게 TTL을 줄이고 덮지 않는다', async () => {
            const result = await read('2026-12-09T21:10:00Z');

            expect(mockGetYahooChartQuotes).not.toHaveBeenCalled();
            expect(ttlWritten()).toEqual([{ ex: 1800 }]);
            expect(result).toEqual(sampleSummary);
        });

        it.each([
            ['저녁', '2026-12-09T23:00:00Z'],
            ['주말', '2026-12-12T18:00:00Z'],
        ])('%s에는 지수를 공식 종가로 덮는다', async (_label, at) => {
            vi.spyOn(console, 'warn').mockImplementation(() => {});
            // 시세 시각은 그 구간의 마감보다 뒤여야 한다.
            const timeIso = new Date(Date.parse(at) - 60_000).toISOString();
            vi.setSystemTime(new Date(at));
            mockRedisGet.mockResolvedValue(null);
            mockRedisSet.mockResolvedValue('OK');
            mockGetMarketSummary.mockResolvedValue(sampleSummary);
            mockGetYahooChartQuotes.mockResolvedValue(
                new Map([['^GSPC', { price: 5002, changePct: 0.54, timeIso }]])
            );
            const mod = await loadWithEnv({
                url: 'https://x.upstash.io',
                token: 't',
            });

            const result = await mod.getCachedMarketSummary(
                mockProvider,
                US_DASHBOARD_SCOPE
            );

            expect(result.indices[0].price).toBe(5002);
            expect(ttlWritten()).toEqual([{ ex: 60 }]);
        });

        it('지수의 공식 종가를 못 얹었으면 10분만 두고 다시 읽는다', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            vi.setSystemTime(new Date('2026-12-09T23:00:00Z'));
            mockTtl.mockReturnValue(50_000);
            mockRedisGet.mockResolvedValue(null);
            mockRedisSet.mockResolvedValue('OK');
            mockGetMarketSummary.mockResolvedValue(sampleSummary);
            mockGetYahooChartQuotes.mockRejectedValue(new Error('yahoo'));
            const mod = await loadWithEnv({
                url: 'https://x.upstash.io',
                token: 't',
            });

            const result = await mod.getCachedMarketSummary(
                mockProvider,
                US_DASHBOARD_SCOPE
            );

            expect(result).toEqual(sampleSummary);
            expect(ttlWritten()).toEqual([{ ex: 600 }]);
        });

        it.each([
            [
                '서울 마감 가격을 읽으면 그 기준으로 바꾸고 TTL 그대로다',
                1322.18,
                50_000,
            ],
            ['못 읽으면 공급자 값을 두고 10분만 둔다', null, 600],
        ])('KR scope의 원/달러: %s', async (_label, previousClose, ex) => {
            vi.spyOn(console, 'warn').mockImplementation(() => {});
            vi.setSystemTime(new Date('2026-12-15T02:00:00Z'));
            mockTtl.mockReturnValue(50_000);
            mockRedisGet.mockResolvedValue(null);
            mockRedisSet.mockResolvedValue('OK');
            mockGetYahooPriceAt.mockResolvedValue(previousClose);
            mockGetMarketSummary.mockResolvedValue({
                indices: [
                    {
                        symbol: 'USDKRW',
                        fmpSymbol: 'KRW=X',
                        displayName: 'USD/KRW',
                        koreanName: '원/달러 환율',
                        price: 1340.68,
                        changesPercentage: 1.25,
                    },
                ],
                sectors: [],
            } satisfies MarketSummaryData);
            const mod = await loadWithEnv({
                url: 'https://x.upstash.io',
                token: 't',
            });

            const result = await mod.getCachedMarketSummary(
                mockProvider,
                KR_DASHBOARD_SCOPE
            );

            expect(result.indices[0].changesPercentage).toBeCloseTo(
                previousClose === null ? 1.25 : 1.399,
                3
            );
            expect(ttlWritten()).toEqual([{ ex }]);
        });

        it('KR scope는 미국 종가 덮기도 TTL 상한도 없다', async () => {
            const result = await read(
                '2026-12-09T21:10:00Z',
                KR_DASHBOARD_SCOPE
            );

            expect(mockGetYahooChartQuotes).not.toHaveBeenCalled();
            expect(ttlWritten()).toEqual([{ ex: 50_000 }]);
            expect(result).toEqual(sampleSummary);
        });
    });
});
