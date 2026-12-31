vi.mock('server-only', () => ({}));

const { fmpGet, cache } = vi.hoisted(() => ({
    fmpGet: vi.fn(),
    cache: { calls: [] as { key: string; ttl: number }[] },
}));
vi.mock('@/shared/api/fmp/httpClient', () => ({ fmpGet }));
vi.mock('@/shared/cache/getOrSetCache', () => ({
    getOrSetCache: async (
        key: string,
        ttl: () => number,
        fetcher: () => Promise<unknown>
    ) => {
        const value = await fetcher();
        cache.calls = [...cache.calls, { key, ttl: ttl() }];
        return value;
    },
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    getFmpMarketMovers,
    normalizeMarketMovers,
} from '@/shared/api/fmp/marketMoversClient';

/** 실제 `biggest-gainers` 응답의 첫 행. */
const ROW = {
    symbol: 'WNW',
    price: 5.7,
    name: 'Meiwu Technology Company Limited',
    change: 5.0919,
    changesPercentage: 837.34583,
    exchange: 'NASDAQ',
};

beforeEach(() => {
    fmpGet.mockReset().mockResolvedValue([ROW]);
    cache.calls = [];
    vi.useFakeTimers({ toFake: ['Date'] });
});
afterEach(() => vi.useRealTimers());

const ttlAt = async (iso: string): Promise<number | undefined> => {
    vi.setSystemTime(new Date(iso));
    await getFmpMarketMovers('gainers');
    return cache.calls.at(-1)?.ttl;
};

describe('getFmpMarketMovers', () => {
    it.each([
        ['gainers', 'biggest-gainers'],
        ['losers', 'biggest-losers'],
        ['actives', 'most-actives'],
    ] as const)('%s → %s', async (kind, endpoint) => {
        vi.setSystemTime(new Date('2027-01-05T15:00:00Z'));
        await expect(getFmpMarketMovers(kind)).resolves.toEqual({
            fetchedAt: '2027-01-05T15:00:00.000Z',
            rows: [
                {
                    symbol: 'WNW',
                    name: 'Meiwu Technology Company Limited',
                    price: 5.7,
                    changePct: 837.34583,
                    exchange: 'NASDAQ',
                },
            ],
        });
        expect(fmpGet).toHaveBeenCalledWith(endpoint);
        expect(cache.calls.at(0)?.key).toBe(`market:movers:v1:${kind}`);
    });

    it('정규장 5분, 장외 30분이고 다음 개장을 넘기지 않는다', async () => {
        await expect(ttlAt('2027-01-05T15:00:00Z')).resolves.toBe(300);
        await expect(ttlAt('2027-01-05T22:00:00Z')).resolves.toBe(1800);
        // 09:20 ET: 개장까지 10분.
        await expect(ttlAt('2027-01-05T14:20:00Z')).resolves.toBe(600);
    });

    it('실패는 그대로 던진다', async () => {
        fmpGet.mockRejectedValue(new Error('FMP 429'));
        await expect(getFmpMarketMovers('gainers')).rejects.toThrow('FMP 429');
        expect(cache.calls).toEqual([]);
    });
});

describe('normalizeMarketMovers', () => {
    it('FMP 표기(BRK-B)를 앱 정식 표기(BRK.B)로 바꾼다', () => {
        expect(
            normalizeMarketMovers([{ ...ROW, symbol: 'BRK-B' }], 'x')[0]?.symbol
        ).toBe('BRK.B');
    });

    it('심볼만 있으면 나머지는 null로 둔다', () => {
        expect(
            normalizeMarketMovers(
                [{ symbol: 'ABC', price: '1.2' }, { name: 'no symbol' }, 7],
                'biggest-gainers'
            )
        ).toEqual([
            {
                symbol: 'ABC',
                name: null,
                price: null,
                changePct: null,
                exchange: null,
            },
        ]);
    });

    it.each([
        ['오류 본문', { 'Error Message': 'x' }, 'not an array'],
        ['빈 배열', [], 'no usable row'],
        ['깨진 행뿐', [{}], 'no usable row'],
    ])('%s은 던진다', (_label, raw, message) => {
        expect(() => normalizeMarketMovers(raw, 'most-actives')).toThrow(
            message
        );
    });
});
