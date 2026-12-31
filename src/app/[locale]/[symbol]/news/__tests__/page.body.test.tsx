/**
 * News page body section-gating tests — verifies isEquity branching hides
 * EventCalendarSection + AnalystActionsSection for crypto and shows them for
 * equity. These are the sections introduced in Phase 2 (crypto branch) that
 * were NOT covered by the existing page.test.ts (which only checks revalidate).
 *
 * Strategy: invoke the RSC directly (no DOM render) and traverse the returned
 * element tree with findElementByType, mirroring page.factlayer.test.tsx.
 */

// TESTING.md#TE-1: all vi.mock + vi.hoisted above imports.
vi.mock('@/shared/ui/JsonLd', () => ({ JsonLd: () => null }));
vi.mock('next/navigation', () => ({
    notFound: vi.fn(),
}));

vi.mock('@/entities/ticker/lib/assetClassification', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/entities/ticker/lib/assetClassification')
    >()),
    buildAssetAboutNode: vi.fn().mockReturnValue(undefined),
}));
vi.mock('@/entities/ticker/lib/ticker', () => ({
    pickAssetName: (info: { name: string; koreanName?: string }) =>
        info.koreanName ?? info.name,
    buildDisplayName: vi.fn((assetInfo: { name: string }) => assetInfo.name),
}));
vi.mock('@/entities/ticker/server/getAssetInfoResilient', () => ({
    getAssetInfoResilient: vi.fn(),
}));

// staticSymbolCache wraps unstable_cache — bypass I/O entirely and call
// fetcher() directly so the test stays pure and fast.
vi.mock('@/shared/cache/staticSymbolCache', () => ({
    staticSymbolCache: vi.fn(
        (
            _key: readonly string[],
            _symbol: string,
            fetcher: () => Promise<unknown>
        ) => fetcher()
    ),
}));

// newsData functions return empty arrays — we only care about section presence
vi.mock('@/app/[locale]/[symbol]/news/newsData', () => ({
    getEarningsReportComparison: vi.fn().mockResolvedValue([]),
    getGradeEvents: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/entities/news-article/lib/cacheKeys', () => ({
    NEWS_LIST_CACHE_KEY: 'news-list',
}));
vi.mock('@/entities/news-article/api', () => ({
    getNewsList: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/entities/seo-snapshot/server/getSnapshotStatic', () => ({
    getSeoSnapshotsStatic: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/widgets/news/NewsAiSummary', () => ({
    NewsAiSummary: () => null,
}));
vi.mock('@/widgets/news/NewsAiSummaryErrorBoundary', () => ({
    NewsAiSummaryErrorBoundary: ({ children }: { children: unknown }) =>
        children,
}));
vi.mock('@/widgets/news/NewsAiSummarySkeleton', () => ({
    NewsAiSummarySkeleton: () => null,
}));
vi.mock('@/widgets/news/NewsFactsSummary', () => ({
    NewsFactsSummary: () => null,
}));
vi.mock('@/widgets/news/sections/NewsList', () => ({
    NewsList: () => null,
}));
vi.mock('@/widgets/news/sections/EventCalendar', () => ({
    EventCalendar: () => null,
}));
vi.mock('@/entities/company-filings/server/getCompanyFilings', () => ({
    // 기본은 SEC 공시 대상이 아님 — 섹션을 그리지 않는다. DB·SEC에 나가지 않는다.
    listCompanyFilings: vi.fn(async () => ({ status: 'no_sec_filer' })),
}));
vi.mock('@/entities/analyst-views/server/getAnalystActionHistory', () => ({
    // 기본은 "Yahoo 이력 없음"(한국 종목·E2E와 같은 경로) — 기존 등급 목록으로 그린다. 네트워크에 나가지 않는다.
    getAnalystActionHistory: vi.fn(async () => null),
}));
vi.mock('@/widgets/news/sections/AnalystActions', () => ({
    AnalystActions: () => null,
}));
vi.mock('@/views/symbol/ui/SymbolPageHeading', () => ({
    SymbolPageHeading: ({ children }: { children: unknown }) => children,
}));
vi.mock('@/shared/ui/CrossLinkCards', () => ({
    CrossLinkCards: () => null,
}));
vi.mock('@/views/symbol/SectionSkeleton', () => ({
    SectionSkeleton: () => null,
}));

vi.mock('@/shared/lib/seo', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/lib/seo')>()),
    buildWebPageJsonLd: () => ({}),
    buildBreadcrumbJsonLd: vi.fn().mockReturnValue({}),
    SITE_URL: 'https://siglens.io',
}));
vi.mock('@/shared/lib/seoSymbol', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/lib/seoSymbol')>()),
    buildSymbolSeoContent: vi.fn().mockReturnValue({
        title: 'T',
        fullTitle: 'T | SIGLENS',
        description: 'd',
        url: 'https://siglens.io/AAPL',
        keywords: [],
    }),
    resolveSymbolNewsSeoContent: vi.fn().mockReturnValue({
        title: 'T',
        fullTitle: 'T | SIGLENS',
        description: 'd',
        url: 'https://siglens.io/AAPL',
        keywords: [],
    }),
}));

vi.mock('@/shared/api/fmp/fmpUserMessage', () => ({
    getFmpUserFacingKey: vi.fn().mockReturnValue(null),
    translateFmpError: vi.fn().mockReturnValue(null),
}));

import { Suspense, isValidElement, type ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { collectJsonLdData } from '@/__tests__/utils/collectJsonLdData';
import { expectSymbolBreadcrumbName } from '@/__tests__/utils/expectSymbolBreadcrumbName';
import { findElementByType } from '@/__tests__/utils/findElementByType';
import NewsPage from '@/app/[locale]/[symbol]/news/page';
import { getNewsList } from '@/entities/news-article/api';
import { getSeoSnapshotsStatic } from '@/entities/seo-snapshot/server/getSnapshotStatic';
import { getAssetInfoResilient } from '@/entities/ticker/server/getAssetInfoResilient';
import { SuppressSymbolBottomAd } from '@/features/ad-slot/model/SymbolBottomAdContext';
import { AdSlot } from '@/features/ad-slot/ui/AdSlot';
import { NEWS_LIST_PAGE_SIZE } from '@/shared/config/newsSerialization';
import { ORGANIZATION_JSON_LD_ID } from '@/shared/lib/seo';
import type { NewsDisplayItem } from '@/shared/lib/types';
import { NewsFactsSummary } from '@/widgets/news/NewsFactsSummary';

const mockGetAssetInfoResilient = vi.mocked(getAssetInfoResilient);
const mockGetNewsList = vi.mocked(getNewsList);

/**
 * Find an element whose type name matches `fnName` anywhere in the element tree.
 *
 * EventCalendarSection and AnalystActionsSection are local async RSC functions
 * defined in page.tsx. When the page is invoked in a test (not rendered), they
 * appear as JSX elements whose `type` is the local function. Since we can't
 * import those local functions, we check the function names via `.type.name`.
 *
 * 서버 섹션은 더는 Suspense로 감싸지 않는다(2026-10-05) — 그래서 "Suspense 자식"이 아니라
 * 트리 어디에든 직접 있는지 본다. 재귀는 모듈 레벨 함수로 둔다(CONVENTIONS.md#CP-7).
 */
function findElementByName(node: ReactNode, fnName: string): boolean {
    if (Array.isArray(node)) {
        return node.some(n => findElementByName(n, fnName));
    }
    if (!isValidElement(node)) return false;
    const t = node.type as { name?: string } | string;
    if (typeof t === 'function' && t.name === fnName) return true;
    const childProp = (node.props as { children?: ReactNode }).children;
    return childProp ? findElementByName(childProp, fnName) : false;
}

/** 서버 섹션이 Suspense 경계 **안에** 들어 있는가 — 이 탭에서는 없어야 한다. */
function hasSuspenseAround(node: ReactNode, fnName: string): boolean {
    if (Array.isArray(node)) {
        return node.some(n => hasSuspenseAround(n, fnName));
    }
    if (!isValidElement(node)) return false;
    const children = (node.props as { children?: ReactNode }).children;
    if (node.type === Suspense && findElementByName(children, fnName)) {
        return true;
    }
    return children ? hasSuspenseAround(children, fnName) : false;
}

const EQUITY_ASSET_INFO = {
    assetInfo: {
        symbol: 'AAPL',
        name: 'Apple Inc.',
        koreanName: '애플',
        fmpSymbol: 'AAPL',
        marketProfile: 'us-equity' as const,
    },
    degraded: false,
} as Awaited<ReturnType<typeof getAssetInfoResilient>>;

const CRYPTO_ASSET_INFO = {
    assetInfo: {
        symbol: 'BTCUSD',
        name: 'Bitcoin',
        koreanName: '비트코인',
        // fmpSymbol is null for crypto — the type requires string|undefined, so we
        // cast through unknown to represent the real runtime shape that the DB returns.
        fmpSymbol: null as unknown as string | undefined,
        marketProfile: 'crypto' as const,
    },
    degraded: false,
} as Awaited<ReturnType<typeof getAssetInfoResilient>>;

const READY_NEWS: Awaited<ReturnType<typeof getNewsList>> = [
    {
        id: 'news-1',
        publishedAt: '2026-05-06T00:00:00.000Z',
        titleEn: 'Apple announces new product',
        titleKo: '애플, 신제품 발표',
        sentiment: 'bullish',
        category: 'earnings',
        bodyKo: '애플은 신제품 발표 이후 수요 기대가 커졌다고 밝혔습니다.',
        summaryKo: '신제품 발표가 투자심리에 긍정적으로 작용했습니다.',
        priceImpact: 'medium',
        url: 'https://example.com/news-1',
        source: 'Example',
    },
];

describe('NewsPage — NewsFactsSummary SSR props', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetNewsList.mockResolvedValue([]);
    });

    it('equity page passes displayName, assetClass, and fetched news items', async () => {
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);
        mockGetNewsList.mockResolvedValue(READY_NEWS);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        const facts = findElementByType(tree, NewsFactsSummary);

        expect(facts).not.toBeNull();
        expect(facts?.props).toMatchObject({
            // `symbol` prop은 제거했다 — `displayName`이 이미 티커를 품어
            // `Apple Inc. (AAPL) (AAPL)`로 두 번 렌더됐다.
            displayName: 'Apple Inc.',
            assetClass: 'equity',
            items: READY_NEWS,
        });
    });

    it('degraded news fetch passes an empty items array to NewsFactsSummary', async () => {
        const errorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => undefined);
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);
        mockGetNewsList.mockRejectedValueOnce(new Error('news fetch failed'));

        try {
            const tree = await NewsPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });

            const facts = findElementByType(tree, NewsFactsSummary);

            expect(facts).not.toBeNull();
            expect(
                (facts?.props as { items: NewsDisplayItem[] }).items
            ).toEqual([]);
        } finally {
            errorSpy.mockRestore();
        }
    });
});

describe('NewsPage — ad slot', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);
    });

    it('places the news ad when the server fetched articles', async () => {
        mockGetNewsList.mockResolvedValue(READY_NEWS);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(findElementByType(tree, AdSlot)?.props).toMatchObject({
            placement: 'news',
        });
        expect(findElementByType(tree, SuppressSymbolBottomAd)).toBeNull();
    });

    it('leaves the ad out and turns off the layout bottom ad when there are no articles', async () => {
        mockGetNewsList.mockResolvedValue([]);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(findElementByType(tree, AdSlot)).toBeNull();
        expect(findElementByType(tree, SuppressSymbolBottomAd)).not.toBeNull();
    });
});

describe('NewsPage — isEquity body section-gating', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetNewsList.mockResolvedValue([]);
    });

    it('equity symbol → EventCalendarSection present (no Suspense wrapper)', async () => {
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(findElementByName(tree, 'EventCalendarSection')).toBe(true);
    });

    it('서버 섹션(뉴스 목록·캘린더·의견)은 Suspense 경계 안에 있지 않다', async () => {
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        for (const name of [
            'NewsListSection',
            'EventCalendarSection',
            'AnalystActionsSection',
        ]) {
            expect(findElementByName(tree, name)).toBe(true);
            expect(hasSuspenseAround(tree, name)).toBe(false);
        }
    });

    it('equity symbol → AnalystActionsSection present (no Suspense wrapper)', async () => {
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(findElementByName(tree, 'AnalystActionsSection')).toBe(true);
    });

    it('crypto symbol → EventCalendarSection NOT present (hidden by isEquity gate)', async () => {
        mockGetAssetInfoResilient.mockResolvedValue(CRYPTO_ASSET_INFO);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'BTCUSD' }),
        });

        expect(findElementByName(tree, 'EventCalendarSection')).toBe(false);
    });

    it('crypto symbol → AnalystActionsSection NOT present (hidden by isEquity gate)', async () => {
        mockGetAssetInfoResilient.mockResolvedValue(CRYPTO_ASSET_INFO);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'BTCUSD' }),
        });

        expect(findElementByName(tree, 'AnalystActionsSection')).toBe(false);
    });

    it('crypto symbol → page heading uses crypto copy (최신 코인 뉴스)', async () => {
        mockGetAssetInfoResilient.mockResolvedValue(CRYPTO_ASSET_INFO);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'BTCUSD' }),
        });

        const treeStr = JSON.stringify(tree);
        expect(treeStr).toContain('최신 코인 뉴스');
        expect(treeStr).not.toContain('최신 뉴스와 어닝 일정');
    });

    it('equity symbol → page heading uses equity copy (최신 뉴스와 어닝 일정)', async () => {
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        const treeStr = JSON.stringify(tree);
        expect(treeStr).toContain('최신 뉴스와 어닝 일정');
        expect(treeStr).not.toContain('최신 코인 뉴스');
    });
});

describe('NewsPage — aiArticleJsonLd headline/description isEquity branch', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetNewsList.mockResolvedValue([]);
        // Article JSON-LD는 화면에 보이는 AI 산문이 있을 때만 실린다(2026-09-17
        // 정책 감사 M5). headline 분기를 보려면 산문 스냅샷이 있어야 한다.
        vi.mocked(getSeoSnapshotsStatic).mockResolvedValue([
            {
                tab: 'news',
                locale: 'ko',
                content: { currentDriverKo: '테스트용 뉴스 동인' },
                generatedAt: new Date('2026-09-01'),
            },
        ] as unknown as Awaited<ReturnType<typeof getSeoSnapshotsStatic>>);
    });

    it('crypto → aiArticleJsonLd headline uses 최근 코인 뉴스 AI 요약', async () => {
        mockGetAssetInfoResilient.mockResolvedValue(CRYPTO_ASSET_INFO);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'BTCUSD' }),
        });

        const treeStr = JSON.stringify(tree);
        // crypto headline
        expect(treeStr).toContain('최근 코인 뉴스 AI 요약');
        // equity-only headline must be absent
        expect(treeStr).not.toContain('최근 뉴스 AI 요약\\"');
    });

    it('equity → aiArticleJsonLd headline uses 최근 뉴스 AI 요약 (not 코인)', async () => {
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        const treeStr = JSON.stringify(tree);
        // equity headline (ends before 코인)
        expect(treeStr).toContain('최근 뉴스 AI 요약');
        // crypto-only headline must be absent
        expect(treeStr).not.toContain('최근 코인 뉴스 AI 요약');
    });
});

/**
 * 회귀 가드: `ItemList` 구조화데이터는 **초기 DOM에 실제로 그려지는 뉴스 수**를
 * 넘으면 안 된다. `NewsList`는 `NEWS_LIST_PAGE_SIZE`개만 그리고 나머지는 "더보기"
 * 클릭으로 클라이언트 상태에만 들어오는데, 구글은 버튼을 누르지 않는다. 예전에는
 * 페이지가 자체 상한(10)을 따로 들고 있어 마크업이 10건을 주장하면서 DOM에는
 * 5건만 있었다 — 리터럴이 두 벌이라 조용히 갈렸다.
 */
describe('NewsPage — ItemList 상한은 렌더 개수와 같은 상수를 쓴다', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);
    });

    it(`뉴스가 많아도 itemListElement는 NEWS_LIST_PAGE_SIZE(${NEWS_LIST_PAGE_SIZE})건이다`, async () => {
        const manyItems = Array.from(
            { length: NEWS_LIST_PAGE_SIZE * 3 },
            (_, i) => ({
                id: `news-${i}`,
                publishedAt: '2026-05-06T00:00:00.000Z',
                titleEn: `Headline ${i}`,
                titleKo: `헤드라인 ${i}`,
                sentiment: 'bullish',
                category: 'earnings',
                bodyKo: null,
                summaryKo: null,
                priceImpact: 'medium',
                url: `https://example.com/news-${i}`,
                source: 'Example',
            })
        ) as NewsDisplayItem[];
        mockGetNewsList.mockResolvedValue(manyItems);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        const itemList = collectJsonLdData(tree).find(
            d => d['@type'] === 'ItemList'
        );
        expect(itemList).toBeDefined();
        expect(itemList?.itemListElement).toHaveLength(NEWS_LIST_PAGE_SIZE);
    });

    /**
     * 2026-10-04 감사: 항목 URL은 외부 매체의 기사인데 `NewsArticle`로 선언하면
     * 이 페이지가 호스팅하지 않는 콘텐츠의 저작을 주장하게 된다. `ListItem`에는
     * `position`·`url`·`name`만 남긴다.
     */
    it('항목은 NewsArticle이 아니라 position·url·name만 가진 ListItem이다', async () => {
        mockGetNewsList.mockResolvedValue(READY_NEWS);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        const itemList = collectJsonLdData(tree).find(
            d => d['@type'] === 'ItemList'
        );
        const elements = itemList?.itemListElement as Record<string, unknown>[];
        expect(elements).toHaveLength(READY_NEWS.length);
        elements.forEach((element, idx) => {
            expect(element).toEqual({
                '@type': 'ListItem',
                position: idx + 1,
                url: READY_NEWS[idx].url,
                name: READY_NEWS[idx].titleKo,
            });
        });
        expect(JSON.stringify(itemList)).not.toContain('NewsArticle');
    });
});

describe('NewsPage — BreadcrumbList 이름', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetNewsList.mockResolvedValue([]);
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);
    });

    /**
     * 회귀 가드: BreadcrumbList position 2는 화면 브레드크럼과 같은 이름이어야 한다.
     * 근거는 `expectSymbolBreadcrumbName` JSDoc 참고.
     */
    it('BreadcrumbList가 티커가 아니라 displayName을 쓴다', async () => {
        await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expectSymbolBreadcrumbName('Apple Inc.');
    });
});

/**
 * Article JSON-LD의 노출 조건과 `dateModified` 출처(2026-09-17 정책 감사 M2·M5).
 *
 * - 화면에 보이는 AI 산문이 없으면 Article 노드 자체를 싣지 않는다(마크업이
 *   페이지에 없는 콘텐츠를 주장하지 않는다).
 * - `dateModified`는 **이 페이지에 실린 산문이 만들어진 시각**, 곧 스냅샷 `generatedAt`이다
 *   (WebPage·sitemap과 같은 값, 2026-10-05). 예전에는 `getTodayIsoDay()`(오늘 0시)라 전
 *   종목이 매일 갱신된다고 주장했고, 그다음엔 외부 기사의 발행 시각을 써서 같은 문서의
 *   WebPage와 Article이 서로 다른 수정 시각을 말했다.
 */
describe('NewsPage — Article JSON-LD 게이트와 dateModified', () => {
    const PROSE_SNAPSHOT = [
        {
            tab: 'news',
            locale: 'ko',
            content: { currentDriverKo: '실적 기대가 가격을 끌고 있다.' },
            generatedAt: new Date('2026-09-01T03:04:05.000Z'),
        },
    ] as unknown as Awaited<ReturnType<typeof getSeoSnapshotsStatic>>;

    beforeEach(() => {
        vi.clearAllMocks();
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);
        mockGetNewsList.mockResolvedValue([]);
        vi.mocked(getSeoSnapshotsStatic).mockResolvedValue([]);
    });

    const findArticle = (tree: ReactNode) =>
        collectJsonLdData(tree).find(d => d['@type'] === 'Article');

    it('산문이 없으면 Article 노드를 싣지 않는다', async () => {
        mockGetNewsList.mockResolvedValue(READY_NEWS);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(findArticle(tree)).toBeUndefined();
    });

    it('Article.author는 /about(운영 주체·방법 페이지)을 가리키고, author·publisher 모두 사이트 Organization @id를 단다', async () => {
        vi.mocked(getSeoSnapshotsStatic).mockResolvedValue(PROSE_SNAPSHOT);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        const article = findArticle(tree);
        expect(article?.author).toEqual({
            '@type': 'Organization',
            '@id': ORGANIZATION_JSON_LD_ID,
            name: 'SIGLENS',
            url: 'https://siglens.io/about',
        });
        expect(article?.publisher).toEqual({
            '@type': 'Organization',
            '@id': ORGANIZATION_JSON_LD_ID,
            name: 'SIGLENS',
            url: 'https://siglens.io',
            logo: {
                '@type': 'ImageObject',
                url: 'https://siglens.io/icon512.png',
            },
        });
    });

    it('산문이 있으면 스냅샷 생성 시각을 dateModified로 쓴다 — 최신 기사 발행 시각이 아니다', async () => {
        vi.mocked(getSeoSnapshotsStatic).mockResolvedValue(PROSE_SNAPSHOT);
        mockGetNewsList.mockResolvedValue(READY_NEWS);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(findArticle(tree)?.dateModified).toBe(
            '2026-09-01T03:04:05.000Z'
        );
        expect(findArticle(tree)?.dateModified).not.toBe(
            READY_NEWS[0].publishedAt
        );
    });

    it('뉴스가 없어도 스냅샷 생성 시각을 쓴다', async () => {
        vi.mocked(getSeoSnapshotsStatic).mockResolvedValue(PROSE_SNAPSHOT);

        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(findArticle(tree)?.dateModified).toBe(
            '2026-09-01T03:04:05.000Z'
        );
    });

    /**
     * `datePublished`는 `firstGeneratedAt`(이 조합의 본문이 처음 만들어진 시각)에서만
     * 온다. 예전에는 필드를 통째로 생략했는데, 근거였던 "ticker별 최초 시각을 알 수
     * 없다"가 사실이 아니었다(`first_generated_at` 컬럼 + 1회 백필).
     */
    it('firstGeneratedAt이 있으면 datePublished로 싣는다', async () => {
        vi.mocked(getSeoSnapshotsStatic).mockResolvedValue([
            {
                ...PROSE_SNAPSHOT![0],
                // 픽스처의 최신 기사(2026-05-06)보다 **앞선** 시각이어야 한다 —
                // 뒤면 아래 클램프 규칙에 걸려 필드가 생략된다.
                firstGeneratedAt: new Date('2026-04-02T03:00:00.000Z'),
            },
        ] as unknown as Awaited<ReturnType<typeof getSeoSnapshotsStatic>>);
        mockGetNewsList.mockResolvedValue(READY_NEWS);

        const article = findArticle(
            await NewsPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            })
        );

        expect(article?.datePublished).toBe('2026-04-02T03:00:00.000Z');
        expect(article?.dateModified).toBe('2026-09-01T03:04:05.000Z');
    });

    it('firstGeneratedAt이 없으면 datePublished를 생략한다 — 모르는 발행일을 지어내지 않는다', async () => {
        vi.mocked(getSeoSnapshotsStatic).mockResolvedValue(PROSE_SNAPSHOT);
        mockGetNewsList.mockResolvedValue(READY_NEWS);

        const article = findArticle(
            await NewsPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            })
        );

        expect(article).toBeDefined();
        expect('datePublished' in article!).toBe(false);
    });

    /**
     * 백필된 최초 생성 시각이 현재 스냅샷의 생성 시각보다 **늦을** 수 있다. 발행이 수정보다
     * 늦다고 주장하는 마크업은 스스로 모순이라 그때는 `datePublished`를 생략한다.
     */
    it('datePublished가 dateModified보다 늦으면 생략한다', async () => {
        vi.mocked(getSeoSnapshotsStatic).mockResolvedValue([
            {
                ...PROSE_SNAPSHOT![0],
                firstGeneratedAt: new Date('2026-09-10T00:00:00.000Z'),
            },
        ] as unknown as Awaited<ReturnType<typeof getSeoSnapshotsStatic>>);
        mockGetNewsList.mockResolvedValue(READY_NEWS);

        const article = findArticle(
            await NewsPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            })
        );

        expect(article?.dateModified).toBe('2026-09-01T03:04:05.000Z');
        expect('datePublished' in article!).toBe(false);
    });

    it('WebPage 노드는 산문이 있을 때만 dateModified를 주장하고, publisher는 항상 @id 참조다', async () => {
        vi.mocked(getSeoSnapshotsStatic).mockResolvedValue(PROSE_SNAPSHOT);

        // 이 파일은 `buildWebPageJsonLd`를 `{}`로 스텁하므로 `@type`이 없다 —
        // `buildSymbolWebPageJsonLd`가 얹는 `publisher`로 그 노드를 집는다.
        const findWebPage = (tree: ReactNode) =>
            collectJsonLdData(tree).find(d => 'publisher' in d);

        const withProse = findWebPage(
            await NewsPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            })
        );
        expect(withProse?.dateModified).toBe('2026-09-01T03:04:05.000Z');
        expect(withProse?.publisher).toEqual({
            '@type': 'Organization',
            '@id': ORGANIZATION_JSON_LD_ID,
        });

        vi.mocked(getSeoSnapshotsStatic).mockResolvedValue([]);
        const withoutProse = findWebPage(
            await NewsPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            })
        );
        expect(withoutProse).toBeDefined();
        expect('dateModified' in withoutProse!).toBe(false);
    });
});

/**
 * 크롤러 전용 `sr-only` 개요 제거(2026-09-17 정책 감사 M3 — Google "숨겨진 텍스트").
 * 같은 사실은 `NewsFactsSummary`가 화면에 보이는 텍스트로 이미 말한다.
 */
describe('NewsPage — sr-only 개요 부재', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);
        mockGetNewsList.mockResolvedValue([]);
        vi.mocked(getSeoSnapshotsStatic).mockResolvedValue([]);
    });

    it('sr-only 섹션을 렌더하지 않는다', async () => {
        const tree = await NewsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(JSON.stringify(tree)).not.toContain('sr-only');
    });
});
