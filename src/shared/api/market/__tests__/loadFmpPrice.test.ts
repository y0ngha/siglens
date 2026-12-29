import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadFmpPrice } from '@/shared/api/market/loadFmpPrice';
import { rememberRecentPrice } from '@/shared/api/market/recentPriceStore';
import { SECONDS_PER_QUARTER_DAY } from '@/shared/config/time';
import { runAsBatchWork, runWithRenderBudget } from '@/shared/lib/renderBudget';

const { getQuote, store, fakeRedis } = vi.hoisted(() => {
    const store = new Map<string, unknown>();
    return {
        getQuote: vi.fn(),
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
vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: () => ({ getQuote }),
}));

const KEY = 'quote:recent-price:AAPL';
const quoteAt = (price: number) => ({
    symbol: 'AAPL',
    price,
    changesPercentage: 0,
    name: 'Apple Inc.',
});

describe('loadFmpPrice', () => {
    beforeEach(() => {
        store.clear();
        fakeRedis.set.mockClear();
        getQuote.mockReset().mockResolvedValue(quoteAt(200));
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('사람이 기다리는 요청은 최근 주가가 있어도 시세를 새로 읽는다', async () => {
        await rememberRecentPrice('AAPL', quoteAt(190));

        expect(await loadFmpPrice('AAPL')).toBe(200);
    });

    it.each([
        ['페이지 렌더', runWithRenderBudget],
        ['배치', runAsBatchWork],
    ])('%s는 최근 주가가 있으면 시세를 부르지 않는다', async (_, run) => {
        await rememberRecentPrice('aapl', quoteAt(190));

        expect(await run(() => loadFmpPrice('AAPL'))).toBe(190);
        expect(getQuote).not.toHaveBeenCalled();
    });

    it('최근 주가가 없으면 시세를 읽어 6시간 남긴다', async () => {
        expect(await runWithRenderBudget(() => loadFmpPrice('AAPL'))).toBe(200);
        expect(fakeRedis.set).toHaveBeenCalledWith(
            KEY,
            { data: 200 },
            { ex: SECONDS_PER_QUARTER_DAY }
        );
    });

    it.each([0, -1, Number.NaN])(
        '쓸 수 없는 주가(%d)는 null이고 남기지 않는다',
        async price => {
            getQuote.mockResolvedValue(quoteAt(price));

            expect(await loadFmpPrice('AAPL')).toBeNull();
            expect(
                await runWithRenderBudget(() => loadFmpPrice('AAPL'))
            ).toBeNull();
            await rememberRecentPrice('AAPL', quoteAt(price));
            expect(store.has(KEY)).toBe(false);
        }
    );

    it('시세가 없으면 null이다', async () => {
        getQuote.mockResolvedValue(null);

        expect(await loadFmpPrice('AAPL')).toBeNull();
    });

    it('시세 조회가 던져도 던지지 않고 null이다', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        getQuote.mockRejectedValue(new Error('redis down'));

        expect(await loadFmpPrice('AAPL')).toBeNull();
        expect(warn).toHaveBeenCalledTimes(1);
    });
});
