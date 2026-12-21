/** 미리보기 목의 기본값 — 목 팩토리(호이스팅)와 테스트별 복원이 같은 값을 쓴다. */
const { DEFAULT_PREVIEWS } = vi.hoisted(() => ({
    DEFAULT_PREVIEWS: ['헤드라인 1'],
}));

vi.mock('@/app/[locale]/news/_lib/categoryDigests', () => ({
    // 새 의존성 — mock하지 않으면 실제 peek가 테스트 DB를 건드려
    // `[MarketNewsDigest/PeekStatic] failed:` 로그가 매 실행마다 찍힌다.
    fetchCategoryDigestLines: vi.fn(async (categories: readonly string[]) =>
        categories.map(() => null)
    ),
}));

vi.mock('@/app/[locale]/news/_lib/categoryPreviews', () => ({
    fetchCategoryPreviews: vi.fn(async () => DEFAULT_PREVIEWS),
}));

vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateIfDatabaseMissingAtBuild: vi.fn(async () => undefined),
}));

import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchCategoryPreviews } from '@/app/[locale]/news/_lib/categoryPreviews';
import UsNewsHubPage, { generateMetadata } from '@/app/[locale]/news/us/page';
import {
    categoriesInRegion,
    CATEGORY_CONFIG,
} from '@/entities/market-news/lib/categoryConfig';
import { shortenRevalidateIfDatabaseMissingAtBuild } from '@/shared/cache/buildDegradedRevalidate';
import { koMessage } from '@/shared/test-utils/koMessage';

describe('/news/us hub', () => {
    beforeEach(() => {
        vi.mocked(fetchCategoryPreviews).mockClear();
    });

    // 배포 빌드에는 DB가 없어 미리보기이 빈 채로 구워진다 — 60초 revalidate 배선.
    // DB 판정 자체는 헬퍼 테스트가 고정하므로 여기서는 호출 여부만 본다.
    it('빌드타임 DB 부재 degrade revalidate 헬퍼를 부른다', async () => {
        vi.mocked(shortenRevalidateIfDatabaseMissingAtBuild).mockClear();

        await UsNewsHubPage({ params: Promise.resolve({ locale: 'ko' }) });

        expect(shortenRevalidateIfDatabaseMissingAtBuild).toHaveBeenCalled();
    });

    it('self-canonicals to /news/us', async () => {
        expect(
            (
                await generateMetadata({
                    params: Promise.resolve({ locale: 'ko' }),
                })
            ).alternates?.canonical
        ).toBe('https://siglens.io/news/us');
    });

    it('비-ko 로케일의 공유 카드 이미지는 그 로케일의 허브 이미지를 가리킨다', async () => {
        const meta = await generateMetadata({
            params: Promise.resolve({ locale: 'en' }),
        });

        expect(meta.openGraph?.images).toEqual([
            'https://siglens.io/en/news/opengraph-image',
        ]);
        expect(meta.twitter?.images).toEqual([
            'https://siglens.io/en/news/opengraph-image',
        ]);
    });

    it('inherits the legacy US news queries from the old /news hub', async () => {
        // 2026-08 리브랜딩 전 유입 질의를 잃지 않으려고 이쪽이 승계한다.
        const keywords = (
            await generateMetadata({
                params: Promise.resolve({ locale: 'ko' }),
            })
        ).keywords as string[];
        expect(keywords).toContain('미국 시장 뉴스');
        expect(keywords).toContain('미국 마켓 뉴스');
    });

    it('renders exactly the US categories, not the KR or crypto ones', async () => {
        render(
            await UsNewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        for (const cat of categoriesInRegion('us')) {
            expect(
                screen.getByRole('heading', {
                    name: CATEGORY_CONFIG[cat].koLabel,
                })
            ).toBeInTheDocument();
        }
        expect(
            screen.queryByRole('heading', {
                name: koMessage('app.symbol.page.marketLabelKr'),
            })
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole('heading', {
                name: koMessage('app.home.todayMarket.marketCrypto'),
            })
        ).not.toBeInTheDocument();
    });

    it('links each card at its category page', async () => {
        render(
            await UsNewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        expect(
            screen.getByRole('link', {
                name: koMessage('app.home.todayMarket.marketUs'),
            })
        ).toHaveAttribute('href', '/news/stock');
    });

    it('renders the market section bar with 뉴스 and 미국 as the current page', async () => {
        render(
            await UsNewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        const items = screen.getByRole('navigation', {
            name: koMessage('shared.ui.MarketSectionNav.label'),
        });
        expect(
            within(items).getByText(
                koMessage('shared.ui.MarketSectionNav.news')
            )
        ).toHaveAttribute('aria-current', 'page');
        const regions = screen.getByRole('navigation', {
            name: koMessage('shared.ui.MarketSectionNav.regionLabel'),
        });
        expect(
            within(regions).getByRole('link', {
                name: koMessage('shared.ui.MarketSectionNav.regionKr'),
            })
        ).toHaveAttribute('href', '/news/kr');
        expect(
            within(regions).getByRole('link', {
                name: koMessage('shared.ui.MarketSectionNav.regionCrypto'),
            })
        ).toHaveAttribute('href', '/news/crypto');
    });

    it('places itself under the top hub in the breadcrumb', async () => {
        const { container } = render(
            await UsNewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );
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

        // `buildBreadcrumbJsonLd`가 사이트명을 맨 앞에 붙인다.
        const names = breadcrumb.itemListElement.map(
            (i: { name: string }) => i.name
        );
        expect(names.slice(-2)).toEqual(['시장 뉴스', '미국 시장 뉴스']);
    });
});

function jsonLdTypes(container: HTMLElement): string[] {
    return Array.from(
        container.querySelectorAll('script[type="application/ld+json"]')
    ).map(s => JSON.parse(s.textContent ?? '{}')['@type']);
}

describe('/news/us 미리보기가 전부 빈 렌더는', () => {
    beforeEach(() => {
        vi.mocked(fetchCategoryPreviews).mockResolvedValue([]);
    });
    afterEach(() => {
        vi.mocked(fetchCategoryPreviews).mockResolvedValue(DEFAULT_PREVIEWS);
    });

    it('metadata는 noindex, follow다', async () => {
        const meta = await generateMetadata({
            params: Promise.resolve({ locale: 'ko' }),
        });

        expect(meta.robots).toEqual({ index: false, follow: true });
    });

    it('같은 판정으로 WebPage·BreadcrumbList 구조화데이터를 내지 않는다', async () => {
        const { container } = render(
            await UsNewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        expect(jsonLdTypes(container)).toEqual([]);
    });
});

/**
 * 가시 브레드크럼과 `BreadcrumbList` 마크업은 **같은 문자열**이어야 한다 —
 * 구글은 둘이 다르면 마크업을 무시하고, 그 어긋남은 화면에 표시가 나지 않는다.
 */
describe('/news/us 가시 브레드크럼', () => {
    it('BreadcrumbList와 같은 마디를 그린다', async () => {
        const { expectVisibleBreadcrumbMatchesJsonLdDom } =
            await import('@/__tests__/utils/expectVisibleBreadcrumb');
        const { koMessage } = await import('@/shared/test-utils/koMessage');

        const { container } = render(
            await UsNewsHubPage({ params: Promise.resolve({ locale: 'ko' }) })
        );

        expectVisibleBreadcrumbMatchesJsonLdDom(
            container,
            koMessage('shared.ui.Breadcrumb.46c31f')
        );
    });
});
