// staticSymbolCache: return a few headlines per category so CategoryCards render previews.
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
    staticSymbolCache: vi.fn().mockResolvedValue([
        {
            id: 'r1',
            symbol: '__NEWS_GENERAL__',
            source: 'Reuters',
            url: 'https://example.com/news1',
            publishedAt: '2026-06-15T10:00:00.000Z',
            titleEn: 'Markets rally on Fed comments',
            titleKo: '연준 발언에 시장 랠리',
            bodyEn: null,
            bodyKo: null,
            summaryKo: null,
            sentiment: null,
            category: null,
            priceImpact: null,
            tickers: [],
            analyzedAt: null,
        },
    ]),
}));

vi.mock('@/entities/market-news/api/marketNewsRepository', () => ({
    getMarketNewsCards: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateIfDatabaseMissingAtBuild: vi.fn(async () => undefined),
}));

import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { loadLatestArticleLinkStatic } from '@/entities/market-article/api/marketArticleStaticCache';
import { loadActiveIssueSummaries } from '@/entities/market-issue/api/marketIssueStaticCache';
import { shortenRevalidateIfDatabaseMissingAtBuild } from '@/shared/cache/buildDegradedRevalidate';
import { staticSymbolCache } from '@/shared/cache/staticSymbolCache';
import { defined } from '@/shared/test-utils/defined';
import { koMessage } from '@/shared/test-utils/koMessage';
import NewsHubPage, { generateMetadata } from '../page';

describe('/news hub page는', () => {
    // 배포 빌드에는 DB가 없어 미리보기이 빈 채로 구워진다 — 60초 revalidate 배선.
    // DB 판정 자체는 헬퍼 테스트가 고정하므로 여기서는 호출 여부만 본다.
    it('빌드타임 DB 부재 degrade revalidate 헬퍼를 부른다', async () => {
        vi.mocked(shortenRevalidateIfDatabaseMissingAtBuild).mockClear();

        await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) });

        expect(shortenRevalidateIfDatabaseMissingAtBuild).toHaveBeenCalled();
    });

    it('5개 카테고리 딥링크를 SSR 렌더한다', async () => {
        render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        const allLinks = screen.getAllByRole('link');
        const hrefs = allLinks.map(l => l.getAttribute('href'));

        // Each CategoryCard renders <a href="/news/{slug}"> as a deep link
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

    /**
     * D6 — 미국 지역 카드 미리보기는 `stock` 센티널을 읽어야 한다. `general`을
     * 그대로 쓰면 이 카드가 `/news/us` 첫 카드(`general`)와 같은 피드를
     * 미리보기로 중복 노출한다.
     */
    it('미국 지역 카드 미리보기는 general이 아니라 stock 센티널을 조회한다 (D6)', async () => {
        render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        const sentinelsQueried = vi
            .mocked(staticSymbolCache)
            .mock.calls.map(call => call[1]);

        expect(sentinelsQueried).toContain('__NEWS_STOCK__');
        expect(sentinelsQueried).not.toContain('__NEWS_GENERAL__');
    });
});

describe('/news hub page 활성 이슈 띠는', () => {
    const issue = {
        slug: 'us-ppi-2026-11-20261210',
        titleKo: '미국 도매물가 급등',
        summaryKo: '도매물가가 올랐어요. 선물은 내렸어요.',
        lastSeen: '2026-12-10T15:40:00.000Z',
        indexable: true,
    };

    it('이슈가 있으면 지역 카드 아래에 이슈 페이지 링크로 놓인다(주 행동이 먼저)', async () => {
        vi.mocked(loadActiveIssueSummaries).mockResolvedValueOnce([issue]);

        render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        const link = screen.getByRole('link', { name: /미국 도매물가 급등/ });
        expect(link).toHaveAttribute(
            'href',
            '/market/issues/us-ppi-2026-11-20261210'
        );
        const regionLink = screen
            .getAllByRole('link')
            .find(a => a.getAttribute('href')?.startsWith('/news/'));
        // 지역 카드 링크가 띠 링크보다 앞이다: 띠가 지역 카드를 밀어내지 않는다.
        expect(
            Boolean(
                defined(regionLink).compareDocumentPosition(link) &
                Node.DOCUMENT_POSITION_FOLLOWING
            )
        ).toBe(true);
    });

    it('이슈가 없으면 이슈 구역도 링크도 없다', async () => {
        vi.mocked(loadActiveIssueSummaries).mockResolvedValueOnce([]);

        const { container } = render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        expect(container.innerHTML).not.toContain('/market/issues/');
        expect(container.querySelector('#news-hub-active-issues')).toBeNull();
    });
});

describe('/news hub page 주요 이슈 인덱스 링크는', () => {
    const issue = {
        slug: 'us-ppi-2026-11-20261210',
        titleKo: '미국 도매물가 급등',
        summaryKo: '도매물가가 올랐어요.',
        lastSeen: '2026-12-10T15:40:00.000Z',
        indexable: true,
    };

    it('이슈가 없는 날에도 인덱스로 가는 링크를 둔다(고아 페이지 금지)', async () => {
        vi.mocked(loadActiveIssueSummaries).mockResolvedValueOnce([]);

        render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        expect(
            screen.getAllByRole('link', { name: /주요 이슈 전체 보기/ })
        ).toHaveLength(1);
        expect(
            screen.getByRole('link', { name: /주요 이슈 전체 보기/ })
        ).toHaveAttribute('href', '/market/issues');
    });

    it('이슈 띠가 있으면 띠 안의 링크 하나뿐이다(같은 링크를 두 번 그리지 않는다)', async () => {
        vi.mocked(loadActiveIssueSummaries).mockResolvedValueOnce([issue]);

        render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        const links = screen.getAllByRole('link', {
            name: /주요 이슈 전체 보기/,
        });
        expect(links).toHaveLength(1);
        expect(
            links[0]?.closest('#news-hub-active-issues, section')
        ).not.toBeNull();
    });
});

describe('/news hub page 가장 최근 마감 시황 글 링크는', () => {
    it('글이 있으면 시황 글 주소로 가는 한 줄 링크를 지역 카드 뒤에 둔다', async () => {
        vi.mocked(loadLatestArticleLinkStatic).mockResolvedValueOnce({
            slug: '2026-12-10',
            title: '12월 10일 미국 증시 마감',
            summary: null,
        });

        render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        const link = screen.getByRole('link', {
            name: /12월 10일 미국 증시 마감/,
        });
        expect(link).toHaveAttribute('href', '/market/daily/us/2026-12-10');
        const regionLink = screen
            .getAllByRole('link')
            .find(a => a.getAttribute('href')?.startsWith('/news/'));
        // 지역 카드가 이 화면의 주 행동이라 시황 링크는 그 뒤다.
        expect(
            Boolean(
                defined(regionLink).compareDocumentPosition(link) &
                Node.DOCUMENT_POSITION_FOLLOWING
            )
        ).toBe(true);
    });

    it('글이 없으면 링크도 없다', async () => {
        vi.mocked(loadLatestArticleLinkStatic).mockResolvedValueOnce(null);

        const { container } = render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        // 글 주소는 `/market/daily/us/<날짜>`다. 시장 구역 줄의 시황 항목(`/market/daily/us`)은 늘 있다.
        expect(container.innerHTML).not.toContain('/market/daily/us/');
    });
});

describe('/news hub page 시장 구역 줄은', () => {
    it('지역 없이 뉴스 항목을 켜고 지역 전환은 세 지역 뉴스로 간다', async () => {
        render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        const regions = screen.getByRole('navigation', {
            name: koMessage('shared.ui.MarketSectionNav.regionLabel'),
        });
        expect(
            Array.from(regions.querySelectorAll('a')).map(a =>
                a.getAttribute('href')
            )
        ).toEqual(['/news/us', '/news/kr', '/news/crypto']);
        expect(
            screen.getByRole('navigation', {
                name: koMessage('shared.ui.MarketSectionNav.label'),
            })
        ).toBeInTheDocument();
    });
});

describe('/news hub page generateMetadata는', () => {
    it('canonical = /news 를 설정한다', async () => {
        const meta = await generateMetadata({
            params: Promise.resolve({ locale: 'ko' }),
        });
        expect(meta.alternates?.canonical).toBe('https://siglens.io/news');
    });

    it('title이 3지역 커버리지를 밝힌다', async () => {
        // 2026-08: 이 페이지는 미국 허브에서 3지역 상위 허브로 승격됐다.
        // 미국 카테고리 목록과 미국 질의 키워드는 `/news/us`가 승계한다.
        const meta = await generateMetadata({
            params: Promise.resolve({ locale: 'ko' }),
        });
        expect(String(meta.title)).toContain('미국');
        expect(String(meta.title)).toContain('한국');
        expect(String(meta.title)).toContain('암호화폐');
    });
});

describe('/news hub page JSON-LD는', () => {
    it('WebPage JSON-LD 스크립트를 렌더한다', async () => {
        const { container } = render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );
        const scripts = Array.from(
            container.querySelectorAll('script[type="application/ld+json"]')
        );
        const webPageScript = scripts.find(s => {
            try {
                return JSON.parse(s.textContent ?? '')['@type'] === 'WebPage';
            } catch {
                return false;
            }
        });
        expect(webPageScript).toBeDefined();
    });

    it('BreadcrumbList JSON-LD 스크립트를 렌더한다', async () => {
        const { container } = render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );
        const scripts = Array.from(
            container.querySelectorAll('script[type="application/ld+json"]')
        );
        const breadcrumbScript = scripts.find(s => {
            try {
                return (
                    JSON.parse(s.textContent ?? '')['@type'] ===
                    'BreadcrumbList'
                );
            } catch {
                return false;
            }
        });
        expect(breadcrumbScript).toBeDefined();
    });

    it('h1·breadcrumb·title이 같은 이름을 쓴다', async () => {
        // 허브 이름이 다섯 군데(NEWS_HUB_TITLE, h1, breadcrumb, OG 본문, OG alt)에
        // 손으로 중복돼 있다. 메타 title만 고정하면 탭 제목과 화면 제목이 서로
        // 다른 어휘로 갈라져도 아무도 모른다 — 실제로 이 리네임이 다섯 군데를
        // 전부 손으로 고쳐야 했다.
        const { container } = render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );
        const h1 = container.querySelector('h1')?.textContent?.trim();
        expect(h1).toBe('시장 뉴스');

        const breadcrumb = Array.from(
            container.querySelectorAll('script[type="application/ld+json"]')
        )
            .map(s => {
                try {
                    return JSON.parse(s.textContent ?? '');
                } catch {
                    return null;
                }
            })
            .find(d => d?.['@type'] === 'BreadcrumbList');
        const last = breadcrumb.itemListElement.at(-1).name;
        expect(last).toBe(h1);
        expect(
            String(
                (
                    await generateMetadata({
                        params: Promise.resolve({ locale: 'ko' }),
                    })
                ).title
            )
        ).toContain(h1);
    });
});

describe('/news 미리보기가 전부 빈 렌더는', () => {
    it('metadata의 noindex와 같은 판정으로 WebPage·BreadcrumbList 구조화데이터를 내지 않는다', async () => {
        vi.mocked(staticSymbolCache).mockResolvedValueOnce([]);
        vi.mocked(staticSymbolCache).mockResolvedValueOnce([]);
        vi.mocked(staticSymbolCache).mockResolvedValueOnce([]);
        const { container } = render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        expect(
            container.querySelectorAll('script[type="application/ld+json"]')
        ).toHaveLength(0);
    });
});

/**
 * 가시 브레드크럼과 `BreadcrumbList` 마크업은 **같은 문자열**이어야 한다 —
 * 구글은 둘이 다르면 마크업을 무시하고, 그 어긋남은 화면에 표시가 나지 않는다.
 */
describe('/news 가시 브레드크럼', () => {
    it('BreadcrumbList와 같은 마디를 그린다', async () => {
        const { expectVisibleBreadcrumbMatchesJsonLdDom } =
            await import('@/__tests__/utils/expectVisibleBreadcrumb');
        const { koMessage } = await import('@/shared/test-utils/koMessage');

        const { container } = render(
            await NewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        expectVisibleBreadcrumbMatchesJsonLdDom(
            container,
            koMessage('shared.ui.Breadcrumb.46c31f')
        );
    });
});
