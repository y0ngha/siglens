const state = vi.hoisted(() => ({
    insideCache: false,
    readerRanInside: [] as boolean[],
    cacheKeys: [] as unknown[],
    cacheOptions: [] as unknown[],
}));
const resolve = vi.hoisted(() => ({ fn: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({
    unstable_cache:
        (fn: () => Promise<unknown>, keys: unknown, options: unknown) =>
        async () => {
            state.cacheKeys.push(keys);
            state.cacheOptions.push(options);
            state.insideCache = true;
            try {
                return await fn();
            } finally {
                state.insideCache = false;
            }
        },
}));
vi.mock('@/entities/market-expectations/api/resolvePeekMarketOptions', () => ({
    resolvePeekMarketOptions: resolve.fn,
}));
vi.mock('@/entities/market-expectations/lib/peekMarketContextDigest', () => ({
    peekMarketContextDigest: vi.fn(() => 'digest-1'),
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    getPeekMarketContextStatic,
    PEEK_MARKET_CONTEXT_REVALIDATE_SECONDS,
} from '@/entities/market-expectations/api/getPeekMarketContextStatic';

const OPTIONS = {
    marketContext: { events: [] },
    assetClass: 'equity' as const,
};

beforeEach(() => {
    state.readerRanInside = [];
    state.cacheKeys = [];
    state.cacheOptions = [];
    resolve.fn.mockReset();
    resolve.fn.mockImplementation(async () => {
        state.readerRanInside.push(state.insideCache);
        return OPTIONS;
    });
});
afterEach(() => {
    vi.unstubAllEnvs();
});

describe('getPeekMarketContextStatic', () => {
    it('스위치가 꺼져 있으면 캐시도 읽기도 없이 빈 값이다', async () => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', '');

        await expect(
            getPeekMarketContextStatic({
                symbol: 'AAPL',
                kind: 'chart',
                timeframe: '1Day',
            })
        ).resolves.toEqual({ marketOptions: {}, digest: '' });
        expect(resolve.fn).not.toHaveBeenCalled();
        expect(state.cacheKeys).toEqual([]);
    });

    it('켜져 있으면 Redis 읽기는 unstable_cache 콜백 안에서만 돈다', async () => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', 'true');

        await expect(
            getPeekMarketContextStatic({
                symbol: 'AAPL',
                kind: 'chart',
                timeframe: '1Day',
            })
        ).resolves.toEqual({ marketOptions: OPTIONS, digest: 'digest-1' });
        expect(state.readerRanInside).toEqual([true]);
    });

    it('키에 심볼·종류·타임프레임·UTC 날짜가 있고 market-expectations 태그와 12h TTL을 단다', async () => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', 'true');
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-11T23:59:00Z'));
        try {
            await getPeekMarketContextStatic({
                symbol: 'BTC',
                kind: 'overall',
                timeframe: '1Hour',
            });
        } finally {
            vi.useRealTimers();
        }

        expect(state.cacheKeys).toEqual([
            ['peek-market-context-v2', 'BTC', 'overall', '1Hour', '2026-12-11'],
        ]);
        expect(PEEK_MARKET_CONTEXT_REVALIDATE_SECONDS).toBe(43200);
        expect(state.cacheOptions).toEqual([
            {
                revalidate: PEEK_MARKET_CONTEXT_REVALIDATE_SECONDS,
                tags: ['market-expectations'],
            },
        ]);
    });

    it('UTC 날짜가 바뀌면 키가 달라진다', async () => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', 'true');
        vi.useFakeTimers();
        try {
            for (const iso of [
                '2026-12-11T10:00:00Z',
                '2026-12-12T00:00:01Z',
            ]) {
                vi.setSystemTime(new Date(iso));
                await getPeekMarketContextStatic({
                    symbol: 'AAPL',
                    kind: 'chart',
                    timeframe: '1Day',
                });
            }
        } finally {
            vi.useRealTimers();
        }
        expect(state.cacheKeys.map(k => (k as string[])[4])).toEqual([
            '2026-12-11',
            '2026-12-12',
        ]);
    });
});
