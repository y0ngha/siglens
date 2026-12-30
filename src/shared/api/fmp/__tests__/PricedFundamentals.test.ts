import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
    PricedProfile,
    PricedTtm,
} from '@/shared/api/fmp/fundamentalClient';
import { PricedFundamentals } from '@/shared/api/fmp/PricedFundamentals';
import {
    FMP_FUNDAMENTAL_CACHE_TTL_SECONDS,
    FMP_REPRICED_CACHE_TTL_SECONDS,
} from '@/shared/config/time';

const { store, fakeRedis } = vi.hoisted(() => {
    const store = new Map<string, unknown>();
    return {
        store,
        fakeRedis: {
            get: vi.fn(async (key: string) => store.get(key) ?? null),
            set: vi.fn(
                async (key: string, value: unknown, _opts?: { ex: number }) => {
                    store.set(key, value);
                }
            ),
        },
    };
});
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: () => fakeRedis,
}));

const PROFILE_KEY = 'fundamental:priced-profile:AAPL';
const TTM_KEY = 'fundamental:priced-ttm-v2:AAPL';

const pricedProfile = (marketCap = 1_000): PricedProfile => ({
    profile: {
        symbol: 'AAPL',
        companyName: 'Apple Inc.',
        sector: 'Technology',
        industry: 'Consumer Electronics',
        marketCap,
        ceo: null,
        website: null,
        description: null,
    },
    providerPrice: 100,
});

const pricedTtm = (overrides: Partial<PricedTtm> = {}): PricedTtm => ({
    keyMetrics: {
        peRatioTTM: 20,
        priceToSalesRatioTTM: 4,
        pbRatioTTM: 10,
        pegRatioTTM: 2,
        enterpriseValueOverEBITDATTM: 16,
        epsTTM: 5,
    },
    ratios: {
        returnOnEquityTTM: 0.3,
        returnOnAssetsTTM: 0.1,
        operatingProfitMarginTTM: 0.25,
        netProfitMarginTTM: 0.2,
        debtRatioTTM: 0.4,
        currentRatioTTM: 1.1,
    },
    providerPrice: 100,
    equityShareOfEv: 1,
    ...overrides,
});

describe('PricedFundamentals', () => {
    beforeEach(() => {
        store.clear();
        fakeRedis.get.mockClear();
        fakeRedis.set.mockClear();
        vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01') });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    function setup(initialPrice: number | null = 100) {
        const price = { now: initialPrice };
        const source = {
            getPricedProfile: vi.fn(async (): Promise<PricedProfile | null> =>
                pricedProfile()
            ),
            getPricedTtm: vi.fn(async (): Promise<PricedTtm | null> =>
                pricedTtm()
            ),
        };
        const nextEarningsDate = vi.fn(
            async (): Promise<string | null> => '2027-01-28'
        );
        return {
            price,
            source,
            nextEarningsDate,
            priced: new PricedFundamentals(source, {
                priceOf: async () => price.now,
                nextEarningsDate,
            }),
        };
    }

    const ttlOf = (key: string): number | undefined =>
        fakeRedis.set.mock.calls.findLast(call => call[0] === key)?.[2]?.ex;

    it('FMP를 다시 부르지 않고 시가총액을 지금 주가로 맞춘다', async () => {
        const { price, source, priced } = setup();
        expect((await priced.getProfile('aapl'))?.marketCap).toBe(1_000);

        price.now = 110;

        expect((await priced.getProfile('AAPL'))?.marketCap).toBe(1_100);
        expect(source.getPricedProfile).toHaveBeenCalledTimes(1);
        expect(ttlOf(PROFILE_KEY)).toBe(FMP_REPRICED_CACHE_TTL_SECONDS);
    });

    it('배수와 비율이 FMP 응답 하나를 함께 쓰고, 배수만 지금 주가로 맞춘다', async () => {
        const { price, source, priced } = setup();
        await priced.getKeyMetricsTtm('AAPL');

        price.now = 110;

        expect((await priced.getKeyMetricsTtm('AAPL'))?.peRatioTTM).toBeCloseTo(
            22,
            10
        );
        expect(await priced.getRatiosTtm('AAPL')).toEqual(pricedTtm().ratios);
        expect(source.getPricedTtm).toHaveBeenCalledTimes(1);
        expect(ttlOf(TTM_KEY)).toBe(FMP_REPRICED_CACHE_TTL_SECONDS);
    });

    it('주가가 분할처럼 크게 바뀌면 다시 받고, FMP가 준 주가가 아직 옛것이면 지금 주가를 기준으로 삼는다', async () => {
        const { price, source, priced } = setup();
        await priced.getProfile('AAPL');

        // 10:1 분할 — 주가만 1/10이 되고 시가총액은 그대로다. FMP의 `price`는 아직 100이다.
        price.now = 10;

        expect((await priced.getProfile('AAPL'))?.marketCap).toBe(1_000);
        expect((await priced.getProfile('AAPL'))?.marketCap).toBe(1_000);
        expect(source.getPricedProfile).toHaveBeenCalledTimes(2);
    });

    it('주가를 모르면 FMP 값을 그대로 주고 하루만 둔다', async () => {
        const { nextEarningsDate, priced } = setup(null);

        expect((await priced.getProfile('AAPL'))?.marketCap).toBe(1_000);
        expect((await priced.getKeyMetricsTtm('AAPL'))?.peRatioTTM).toBe(20);

        expect(ttlOf(PROFILE_KEY)).toBe(FMP_FUNDAMENTAL_CACHE_TTL_SECONDS);
        expect(ttlOf(TTM_KEY)).toBe(FMP_FUNDAMENTAL_CACHE_TTL_SECONDS);
        expect(nextEarningsDate).not.toHaveBeenCalled();
    });

    it('EV를 나눌 수 없는데 EV/EBITDA가 있으면 하루만 둔다', async () => {
        const { source, priced } = setup();
        source.getPricedTtm.mockResolvedValue(
            pricedTtm({ equityShareOfEv: null })
        );

        await priced.getKeyMetricsTtm('AAPL');

        expect(ttlOf(TTM_KEY)).toBe(FMP_FUNDAMENTAL_CACHE_TTL_SECONDS);
    });

    it('EV/EBITDA가 없는 종목은 EV를 나눌 수 없어도 길게 둔다', async () => {
        const { source, priced } = setup();
        source.getPricedTtm.mockResolvedValue(
            pricedTtm({
                equityShareOfEv: null,
                keyMetrics: {
                    ...pricedTtm().keyMetrics,
                    enterpriseValueOverEBITDATTM: null,
                },
            })
        );

        await priced.getKeyMetricsTtm('AAPL');

        expect(ttlOf(TTM_KEY)).toBe(FMP_REPRICED_CACHE_TTL_SECONDS);
    });

    it('데이터가 없는 종목은 null을 하루 캐싱한다', async () => {
        const { source, priced } = setup();
        source.getPricedProfile.mockResolvedValue(null);
        source.getPricedTtm.mockResolvedValue(null);

        expect(await priced.getProfile('AAPL')).toBeNull();
        expect(await priced.getProfile('AAPL')).toBeNull();
        expect(await priced.getKeyMetricsTtm('AAPL')).toBeNull();
        expect(await priced.getRatiosTtm('AAPL')).toBeNull();

        expect(source.getPricedProfile).toHaveBeenCalledTimes(1);
        expect(ttlOf(PROFILE_KEY)).toBe(FMP_FUNDAMENTAL_CACHE_TTL_SECONDS);
        expect(ttlOf(TTM_KEY)).toBe(FMP_FUNDAMENTAL_CACHE_TTL_SECONDS);
    });

    it('FMP 장애는 던지고 저장하지 않는다', async () => {
        const { source, priced } = setup();
        source.getPricedProfile.mockRejectedValue(new Error('FMP 503'));

        await expect(priced.getProfile('AAPL')).rejects.toThrow('FMP 503');
        expect(store.has(PROFILE_KEY)).toBe(false);
    });
});
