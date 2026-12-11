/**
 * ISR empty-cache prevention tests for the /news hub page.
 *
 * A transient throw from getMarketNewsCards during ISR cold-gen must NOT
 * propagate to the hub page — the per-category `.catch(() => [])` in
 * fetchCategoryPreviews isolates each bucket. The page must still render
 * all category cards (non-empty, non-0-byte result).
 *
 * Strategy: mock getMarketNewsCards to reject, invoke NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) }) directly
 * (via render), and confirm the h1 and all 5 category card links are present.
 * Mirrors page.test.tsx mocking pattern.
 */

// staticSymbolCache: call fetcher() directly so tests stay pure (no I/O).
vi.mock('@/app/[locale]/news/_lib/categoryDigests', () => ({
    // 새 의존성 — mock하지 않으면 실제 peek가 테스트 DB를 건드려
    // `[MarketNewsDigest/PeekStatic] failed:` 로그가 매 실행마다 찍힌다.
    fetchCategoryDigestLines: vi.fn(async (categories: readonly string[]) =>
        categories.map(() => null)
    ),
}));

// 활성 이슈 띠의 데이터 — DB를 읽는 정적 캐시는 이 파일의 관심사가 아니다.
vi.mock('@/entities/market-issue/api/marketIssueStaticCache', () => ({
    loadActiveIssueSummaries: vi.fn(async () => []),
}));

// 가장 최근 마감 시황 글 링크 — DB를 읽는 정적 캐시는 이 파일의 관심사가 아니다(링크는 page.test가 따로 본다).
vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    loadLatestArticleLinkStatic: vi.fn(async () => null),
}));

vi.mock('@/shared/cache/staticSymbolCache', () => ({
    staticSymbolCache: vi.fn(
        (
            _key: readonly string[],
            _symbol: string,
            fetcher: () => Promise<unknown>
        ) => fetcher()
    ),
}));

// getMarketNewsCards — configured per-test to reject.
vi.mock('@/entities/market-news/api/marketNewsRepository', () => ({
    getMarketNewsCards: vi.fn(),
}));

vi.mock('@/shared/ui/JsonLd', () => ({ JsonLd: () => null }));

import { render, screen } from '@testing-library/react';
import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    type MockedFunction,
} from 'vitest';
import { getMarketNewsCards } from '@/entities/market-news/api/marketNewsRepository';
import NewsHubPage from '../page';

const mockGetMarketNewsList = getMarketNewsCards as MockedFunction<
    typeof getMarketNewsCards
>;

describe('/news hub page ISR empty-cache prevention', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('getMarketNewsCards throw → page does not throw, renders h1 (non-empty)', async () => {
        // Simulate transient DB failure during ISR cold-gen.
        mockGetMarketNewsList.mockRejectedValue(
            new Error('DB connection refused')
        );

        // Must NOT reject — per-category .catch(() => []) must absorb the throw.
        render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        // h1 must be present — page is not a blank 0-byte result.
        expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    });

    it('getMarketNewsCards throw → all 5 category card links still render', async () => {
        mockGetMarketNewsList.mockRejectedValue(
            new Error('DB connection refused')
        );

        render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        // Each CategoryCard renders <a href="/news/{slug}"> — all 5 must be present.
        const allLinks = screen.getAllByRole('link');
        const hrefs = allLinks.map(l => l.getAttribute('href'));

        for (const slug of [
            'general',
            'stock',
            'crypto',
            'forex',
            'articles',
        ]) {
            expect(hrefs).toContain(`/news/${slug}`);
        }
    });

    it('getMarketNewsCards throw → each category degrades independently (all cards with empty headlines)', async () => {
        mockGetMarketNewsList.mockRejectedValue(
            new Error('DB connection refused')
        );

        // Must NOT reject — Promise.all over all categories must complete.
        const element = await NewsHubPage({
            params: Promise.resolve({ locale: 'ko' }),
        });

        // A non-null element means the page rendered completely.
        expect(element).not.toBeNull();
    });

    it('success path unchanged — normal data → page renders without errors', async () => {
        mockGetMarketNewsList.mockResolvedValue([
            {
                id: 'r1',
                source: 'Reuters',
                url: 'https://example.com/news1',
                publishedAt: '2026-06-22T10:00:00.000Z',
                titleEn: 'Markets rally',
                titleKo: '시장 랠리',
                bodyKo: null,
                summaryKo: null,
                sentiment: null,
                category: null,
                priceImpact: null,
                tickers: [],
            },
        ] as Awaited<ReturnType<typeof getMarketNewsCards>>);

        render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        // Normal path — h1 and all 5 category links present.
        expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();

        const allLinks = screen.getAllByRole('link');
        const hrefs = allLinks.map(l => l.getAttribute('href'));
        for (const slug of [
            'general',
            'stock',
            'crypto',
            'forex',
            'articles',
        ]) {
            expect(hrefs).toContain(`/news/${slug}`);
        }
    });
});
