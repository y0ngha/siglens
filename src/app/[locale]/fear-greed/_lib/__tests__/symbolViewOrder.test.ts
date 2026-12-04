const { mockTopViewed, mockGetDb, mockShorten, cacheKeys } = vi.hoisted(() => ({
    mockTopViewed: vi.fn(),
    mockGetDb: vi.fn(() => ({ db: {} })),
    mockShorten: vi.fn(async () => undefined),
    cacheKeys: [] as unknown[][],
}));
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForRuntimeDegrade: mockShorten,
}));
vi.mock('next/cache', () => ({
    unstable_cache:
        <A extends unknown[], R>(
            fn: (...args: A) => Promise<R>,
            keyParts: unknown[]
        ) =>
        (...args: A) => {
            cacheKeys.push(keyParts);
            return fn(...args);
        },
}));
vi.mock('@/shared/db/client', () => ({ getDatabaseClient: mockGetDb }));
vi.mock('@/entities/symbol-view/api', () => ({
    DrizzleSymbolViewRepository: class {
        topViewed = mockTopViewed;
    },
}));

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    hasViewedSymbol,
    loadSymbolViewOrder,
    orderBySymbolViews,
    SYMBOL_VIEW_ORDER_LOOKBACK_DAYS,
} from '../symbolViewOrder';

const ITEMS = [
    { symbol: 'AAPL', label: '애플 (AAPL)' },
    { symbol: 'AMZN', label: '아마존 (AMZN)' },
    { symbol: 'NVDA', label: '엔비디아 (NVDA)' },
    { symbol: 'TSLA', label: '테슬라 (TSLA)' },
];

describe('orderBySymbolViews', () => {
    it('많이 본 순으로 세우고 조회 없는 종목은 원래 순서로 뒤에 둔다', () => {
        const ordered = orderBySymbolViews(
            ITEMS,
            new Map([
                ['NVDA', 30],
                ['TSLA', 12],
            ])
        );
        expect(ordered.map(item => item.symbol)).toEqual([
            'NVDA',
            'TSLA',
            'AAPL',
            'AMZN',
        ]);
    });

    it('조회수가 같으면 원래 순서를 지키고 항목 수는 그대로다', () => {
        const ordered = orderBySymbolViews(
            ITEMS,
            new Map([
                ['AMZN', 5],
                ['TSLA', 5],
            ])
        );
        expect(ordered.map(item => item.symbol)).toEqual([
            'AMZN',
            'TSLA',
            'AAPL',
            'NVDA',
        ]);
        expect(ordered).toHaveLength(ITEMS.length);
    });
});

describe('hasViewedSymbol', () => {
    it('목록 중 조회가 있는 종목이 있을 때만 true다', () => {
        expect(hasViewedSymbol(ITEMS, new Map([['NVDA', 3]]))).toBe(true);
        expect(hasViewedSymbol(ITEMS, new Map([['MSFT', 3]]))).toBe(false);
        expect(hasViewedSymbol(ITEMS, new Map())).toBe(false);
    });
});

describe('loadSymbolViewOrder', () => {
    afterEach(() => {
        vi.useRealTimers();
        cacheKeys.length = 0;
    });

    it('오늘 포함 창의 첫날부터 집계를 읽고, 허브 목록 밖 종목은 캐시에 싣지 않는다', async () => {
        vi.useFakeTimers({ now: new Date('2026-12-04T03:00:00.000Z') });
        mockTopViewed.mockResolvedValueOnce([
            { symbol: 'nvda', views: 9 },
            { symbol: 'ZZZQ', views: 50 },
            { symbol: 'AAPL', views: 3 },
        ]);
        const views = await loadSymbolViewOrder();
        expect(views).toEqual(
            new Map([
                ['NVDA', 9],
                ['AAPL', 3],
            ])
        );
        expect(SYMBOL_VIEW_ORDER_LOOKBACK_DAYS).toBe(7);
        expect(mockTopViewed).toHaveBeenCalledWith('2026-11-28', 1);
        expect(cacheKeys).toContainEqual([
            'fear-greed-symbol-view-order-v1',
            '2026-11-28',
        ]);
    });

    it('집계가 비거나 읽지 못하면 null이고, 실패는 짧은 재생성 핀을 건다', async () => {
        mockTopViewed.mockResolvedValueOnce([]);
        expect(await loadSymbolViewOrder()).toBeNull();
        expect(mockShorten).not.toHaveBeenCalled();

        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        mockTopViewed.mockRejectedValueOnce(new Error('db down'));
        expect(await loadSymbolViewOrder()).toBeNull();
        expect(warn).toHaveBeenCalled();
        expect(mockShorten).toHaveBeenCalledOnce();
        warn.mockRestore();
    });
});
