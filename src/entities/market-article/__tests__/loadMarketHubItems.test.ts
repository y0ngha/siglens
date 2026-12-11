const {
    loadRecentMarketArticlesStatic,
    loadRecentPreopenArticlesStatic,
    loadRecentKrArticlesStatic,
    loadRecentKrPreopenArticlesStatic,
} = vi.hoisted(() => ({
    loadRecentMarketArticlesStatic: vi.fn(),
    loadRecentPreopenArticlesStatic: vi.fn(),
    loadRecentKrArticlesStatic: vi.fn(),
    loadRecentKrPreopenArticlesStatic: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('../api/marketArticleStaticCache', () => ({
    MARKET_ARTICLE_LIST_LIMIT: 60,
    loadRecentMarketArticlesStatic,
    loadRecentPreopenArticlesStatic,
    loadRecentKrArticlesStatic,
    loadRecentKrPreopenArticlesStatic,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadMarketHubItemsStatic } from '../api/loadMarketHubItems';
import type { MarketArticleListItem } from '../model';

function item(
    market: 'us' | 'kr',
    kind: 'close' | 'preopen',
    sessionDate: string
): MarketArticleListItem {
    return {
        id: `${market}-${kind}-${sessionDate}`,
        kind,
        market,
        slug: sessionDate,
        sessionDate,
        locale: 'ko',
        title: `${market} ${kind} ${sessionDate}`,
        summary: null,
        narrative: null,
        status: 'published',
        model: null,
        promptVersion: null,
        indexable: true,
        attempts: 1,
        publishedAt: `${sessionDate}T00:00:00.000Z`,
        updatedAt: `${sessionDate}T00:00:00.000Z`,
    };
}

const found = (items: MarketArticleListItem[]) => ({
    status: 'found' as const,
    value: items,
});

beforeEach(() => {
    vi.clearAllMocks();
    loadRecentMarketArticlesStatic.mockResolvedValue({ status: 'missing' });
    loadRecentPreopenArticlesStatic.mockResolvedValue({ status: 'missing' });
    loadRecentKrArticlesStatic.mockResolvedValue({ status: 'missing' });
    loadRecentKrPreopenArticlesStatic.mockResolvedValue({ status: 'missing' });
});

describe('loadMarketHubItemsStatic', () => {
    it('미국은 미국 마감·개장 전 목록만 합쳐 최신순으로 돌려준다', async () => {
        loadRecentMarketArticlesStatic.mockResolvedValue(
            found([item('us', 'close', '2026-12-09')])
        );
        loadRecentPreopenArticlesStatic.mockResolvedValue(
            found([item('us', 'preopen', '2026-12-10')])
        );
        loadRecentKrArticlesStatic.mockResolvedValue(
            found([item('kr', 'close', '2026-12-11')])
        );

        const hub = await loadMarketHubItemsStatic('us');

        expect(hub.status).toBe('found');
        expect(hub.items.map(entry => entry.id)).toEqual([
            'us-preopen-2026-12-10',
            'us-close-2026-12-09',
        ]);
        expect(loadRecentKrArticlesStatic).not.toHaveBeenCalled();
    });

    it('한국은 한국 마감·개장 전 목록만 읽는다', async () => {
        loadRecentKrArticlesStatic.mockResolvedValue(
            found([item('kr', 'close', '2026-12-11')])
        );
        loadRecentKrPreopenArticlesStatic.mockResolvedValue(
            found([item('kr', 'preopen', '2026-12-11')])
        );

        const hub = await loadMarketHubItemsStatic('kr');

        expect(hub.items.map(entry => entry.id)).toEqual([
            'kr-close-2026-12-11',
            'kr-preopen-2026-12-11',
        ]);
        expect(loadRecentMarketArticlesStatic).not.toHaveBeenCalled();
    });

    it('한쪽 목록이 없어도(missing) 나머지로 선다', async () => {
        loadRecentKrArticlesStatic.mockResolvedValue(
            found([item('kr', 'close', '2026-12-11')])
        );

        await expect(loadMarketHubItemsStatic('kr')).resolves.toMatchObject({
            status: 'found',
        });
    });

    it('둘 다 없으면 missing이다', async () => {
        await expect(loadMarketHubItemsStatic('us')).resolves.toEqual({
            status: 'missing',
            items: [],
        });
    });

    it('한쪽이라도 읽지 못했으면 degraded이고 읽은 글은 그대로 돌려준다', async () => {
        loadRecentMarketArticlesStatic.mockResolvedValue(
            found([item('us', 'close', '2026-12-09')])
        );
        loadRecentPreopenArticlesStatic.mockResolvedValue({
            status: 'degraded',
        });

        const hub = await loadMarketHubItemsStatic('us');

        expect(hub.status).toBe('degraded');
        expect(hub.items).toHaveLength(1);
    });

    it('마감 목록만 읽지 못해도 degraded이고 개장 전 글은 그대로 돌려준다', async () => {
        loadRecentKrArticlesStatic.mockResolvedValue({ status: 'degraded' });
        loadRecentKrPreopenArticlesStatic.mockResolvedValue(
            found([item('kr', 'preopen', '2026-12-11')])
        );

        const hub = await loadMarketHubItemsStatic('kr');

        expect(hub.status).toBe('degraded');
        expect(hub.items.map(entry => entry.id)).toEqual([
            'kr-preopen-2026-12-11',
        ]);
    });
});
