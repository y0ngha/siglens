const mocks = vi.hoisted(() => ({
    loadRecentMarketArticlesStatic: vi.fn(),
    loadRecentKrArticlesStatic: vi.fn(),
    loadGuideCatalog: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    MARKET_ARTICLE_LIST_LIMIT: 60,
    loadRecentMarketArticlesStatic: mocks.loadRecentMarketArticlesStatic,
    loadRecentKrArticlesStatic: mocks.loadRecentKrArticlesStatic,
}));
vi.mock('@/entities/guide/api', () => ({
    loadGuideCatalog: mocks.loadGuideCatalog,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketArticleListItem } from '@/__tests__/fixtures/marketArticleFixtures';
import {
    loadLlmsLatestCloseArticles,
    loadLlmsMacroGuideIndexable,
} from '@/app/api/llms/_lib/loadLlmsMarket';

const found = (...items: ReturnType<typeof marketArticleListItem>[]) => ({
    status: 'found',
    value: items,
});

beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('loadLlmsLatestCloseArticles', () => {
    it('시장마다 가장 최근 색인 대상 마감 글을 미국, 한국 순서로 돌려준다', async () => {
        mocks.loadRecentMarketArticlesStatic.mockResolvedValue(
            found(marketArticleListItem())
        );
        mocks.loadRecentKrArticlesStatic.mockResolvedValue(
            found(
                marketArticleListItem({
                    market: 'kr',
                    slug: '2026-12-11',
                    sessionDate: '2026-12-11',
                    title: '12월 11일 코스피 마감',
                })
            )
        );

        await expect(loadLlmsLatestCloseArticles()).resolves.toEqual([
            {
                market: 'us',
                slug: '2026-12-09',
                title: marketArticleListItem().title,
            },
            {
                market: 'kr',
                slug: '2026-12-11',
                title: '12월 11일 코스피 마감',
            },
        ]);
    });

    it('색인 대상이 아닌 최신 글은 건너뛰고 그 전의 색인 대상 글을 싣는다', async () => {
        mocks.loadRecentMarketArticlesStatic.mockResolvedValue(
            found(
                marketArticleListItem({
                    slug: '2026-12-10',
                    sessionDate: '2026-12-10',
                    indexable: false,
                }),
                marketArticleListItem()
            )
        );
        mocks.loadRecentKrArticlesStatic.mockResolvedValue({
            status: 'missing',
        });

        const entries = await loadLlmsLatestCloseArticles();

        expect(entries.map(entry => entry.slug)).toEqual(['2026-12-09']);
    });

    it('한 시장에 색인 대상 글이 없어도 다른 시장의 글은 싣는다(그 시장만 빠진다)', async () => {
        mocks.loadRecentMarketArticlesStatic.mockResolvedValue(
            found(marketArticleListItem({ indexable: false }))
        );
        mocks.loadRecentKrArticlesStatic.mockResolvedValue(
            found(
                marketArticleListItem({
                    market: 'kr',
                    slug: '2026-12-11',
                    sessionDate: '2026-12-11',
                    title: '12월 11일 코스피 마감',
                })
            )
        );

        await expect(loadLlmsLatestCloseArticles()).resolves.toEqual([
            {
                market: 'kr',
                slug: '2026-12-11',
                title: '12월 11일 코스피 마감',
            },
        ]);
    });

    it('색인 대상 글이 없거나 한 시장을 못 읽어도 나머지는 싣고 던지지 않는다', async () => {
        mocks.loadRecentMarketArticlesStatic.mockResolvedValue(
            found(marketArticleListItem({ indexable: false }))
        );
        mocks.loadRecentKrArticlesStatic.mockResolvedValue({
            status: 'degraded',
        });

        await expect(loadLlmsLatestCloseArticles()).resolves.toEqual([]);
    });

    it('로더가 던져도 빈 배열이다(안내 파일 전체가 500이 되지 않는다)', async () => {
        mocks.loadRecentMarketArticlesStatic.mockRejectedValue(
            new Error('cache down')
        );
        mocks.loadRecentKrArticlesStatic.mockResolvedValue({
            status: 'missing',
        });

        await expect(loadLlmsLatestCloseArticles()).resolves.toEqual([]);
    });
});

describe('loadLlmsMacroGuideIndexable', () => {
    function catalog(indexable: number, thin = 0) {
        const entry = (slug: string, isIndexable: boolean) => ({
            slug,
            category: 'macro',
            indexable: isIndexable,
        });
        return {
            entries: [
                ...Array.from({ length: indexable }, (_, i) =>
                    entry(`ok-${i}`, true)
                ),
                ...Array.from({ length: thin }, (_, i) =>
                    entry(`thin-${i}`, false)
                ),
                { slug: 'rsi', category: 'indicators', indexable: true },
            ],
        };
    }

    it('색인 대상 시장 용어 해설이 3개 이상이면 참이다', async () => {
        mocks.loadGuideCatalog.mockResolvedValue(catalog(3));

        await expect(loadLlmsMacroGuideIndexable()).resolves.toBe(true);
    });

    it('2개뿐이면 거짓이다(허브가 noindex다). 색인 대상이 아닌 해설과 차트 가이드는 세지 않는다', async () => {
        mocks.loadGuideCatalog.mockResolvedValue(catalog(2, 5));

        await expect(loadLlmsMacroGuideIndexable()).resolves.toBe(false);
    });

    it('카탈로그가 없거나 읽다 던지면 거짓이다', async () => {
        mocks.loadGuideCatalog.mockResolvedValueOnce(null);
        await expect(loadLlmsMacroGuideIndexable()).resolves.toBe(false);
        // 카탈로그가 없는 것은 오류가 아니라 정상 분기라 오류 로그를 남기지 않는다.
        expect(console.error).not.toHaveBeenCalled();

        mocks.loadGuideCatalog.mockRejectedValueOnce(new Error('db down'));
        await expect(loadLlmsMacroGuideIndexable()).resolves.toBe(false);
    });
});
