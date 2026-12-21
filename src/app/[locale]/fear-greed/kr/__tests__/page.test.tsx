// 게이지 아래 종목 검색은 앱 라우터·React Query가 필요한 클라이언트 아일랜드다. 이 파일은 본문 배치만 본다.
// 공포 탐욕 카드 버튼은 받는 중 상태를 React Query로 읽는다. 이 테스트는 루트 프로바이더 없이 페이지만 렌더한다.
vi.mock('@/features/mail-alert/hooks/useFearGreedAlertState', () => ({
    useFearGreedAlertState: () => ({
        query: { data: undefined },
        queryKey: [],
    }),
}));
vi.mock('@/features/ticker-search/ui/TickerAutocomplete', () => ({
    TickerAutocomplete: () => null,
}));
// 종목 목록 정렬용 조회수(DB) — 이 파일의 관심사가 아니라 "집계 없음"으로 둔다.
vi.mock(
    '@/app/[locale]/fear-greed/_lib/symbolViewOrder',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/app/[locale]/fear-greed/_lib/symbolViewOrder')
        >()),
        loadSymbolViewOrder: vi.fn(async () => null),
    })
);
vi.mock('@/widgets/market-fear-greed/MarketFearGreedPage', () => ({
    MarketFearGreedPage: () => null,
}));

vi.mock(
    '@/entities/market-fear-greed/api/marketFearGreedKrStaticCache',
    () => ({
        getMarketFearGreedKrStatic: vi.fn(),
    })
);

import { render, screen, within } from '@testing-library/react';
import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    type MockedFunction,
} from 'vitest';
import FearGreedKrRoutePage, {
    generateMetadata,
} from '@/app/[locale]/fear-greed/kr/page';
import { getMarketFearGreedKrStatic } from '@/entities/market-fear-greed/api/marketFearGreedKrStaticCache';
import type { MarketFearGreedHubView } from '@/entities/market-fear-greed/model';
import { SITE_URL } from '@/shared/lib/seo';
import { INDEXABLE_PAGE_ROBOTS } from '@/shared/test-utils/indexablePageRobots';
import { koMessage } from '@/shared/test-utils/koMessage';

const mockLoader = getMarketFearGreedKrStatic as MockedFunction<
    typeof getMarketFearGreedKrStatic
>;

const READY: MarketFearGreedHubView = {
    snapshot: {
        score: 41,
        label: 'FEAR',
        factors: [],
        confidence: 'normal',
        sampleSize: 200,
        asOf: '2026-08-14',
    },
    comparisons: [],
    history: [],
};

const EMPTY: MarketFearGreedHubView = {
    snapshot: null,
    comparisons: [],
    history: [],
};

describe('/fear-greed/kr page', () => {
    beforeEach(() => {
        mockLoader.mockResolvedValue(EMPTY);
    });

    it('self-canonicals when the reading is available', async () => {
        mockLoader.mockResolvedValue(READY);

        const meta = await generateMetadata({
            params: Promise.resolve({ locale: 'ko' }),
        });
        expect(meta.alternates?.canonical).toBe(`${SITE_URL}/fear-greed/kr`);
        expect(meta.robots).toMatchObject(INDEXABLE_PAGE_ROBOTS);
    });

    it('noindexes but keeps following when the sample is insufficient', async () => {
        // 설명문만 남는 상태를 색인시키지 않는다. follow는 유지해 내부 링크로
        // 주스가 계속 흐르게 한다.
        const meta = await generateMetadata({
            params: Promise.resolve({ locale: 'ko' }),
        });
        // degraded(noindex)도 self-canonical — null로 비우면 신호가 사라진다. hreflang은 없다.
        expect(meta.alternates).toEqual({
            canonical: 'https://siglens.io/fear-greed/kr',
        });
        expect(meta.robots).toEqual({ index: false, follow: true });
    });

    it('degrades to noindex when the loader throws', async () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        mockLoader.mockRejectedValue(new Error('redis down'));

        const meta = await generateMetadata({
            params: Promise.resolve({ locale: 'ko' }),
        });
        expect(meta.robots).toEqual({ index: false, follow: true });
        spy.mockRestore();
    });

    it('renders a KR-specific title, never the US one', async () => {
        mockLoader.mockResolvedValue(READY);

        render(
            await FearGreedKrRoutePage({
                params: Promise.resolve({ locale: 'ko' }),
            })
        );
        const h1 = screen.getByRole('heading', { level: 1 });
        expect(h1).toHaveTextContent('코스피');
        expect(h1).not.toHaveTextContent('미국');
    });

    it('renders the region tab strip with 한국 as the current page', async () => {
        mockLoader.mockResolvedValue(READY);

        render(
            await FearGreedKrRoutePage({
                params: Promise.resolve({ locale: 'ko' }),
            })
        );
        const nav = screen.getByRole('navigation', {
            name: koMessage('shared.ui.MarketSectionNav.regionLabel'),
        });
        expect(nav).toHaveTextContent('미국');
        expect(within(nav).getByText('한국')).toHaveAttribute(
            'aria-current',
            'page'
        );
    });

    it('discloses the derived volatility input in the FAQ', async () => {
        // VKOSPI가 아니라 실현변동성이라는 사실을 감추면 화면이 거짓말을 한다.
        mockLoader.mockResolvedValue(READY);

        render(
            await FearGreedKrRoutePage({
                params: Promise.resolve({ locale: 'ko' }),
            })
        );
        expect(screen.getAllByText(/VKOSPI/).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/실현변동성/).length).toBeGreaterThan(0);
    });

    it('renders a 200 page rather than throwing when the loader fails', async () => {
        // Suspense 안 notFound()가 soft-404를 만든 이력이 있다 — 절대 쓰지 않는다.
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        mockLoader.mockRejectedValue(new Error('yahoo down'));

        render(
            await FearGreedKrRoutePage({
                params: Promise.resolve({ locale: 'ko' }),
            })
        );
        expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
        spy.mockRestore();
    });
});

/**
 * 가시 브레드크럼과 `BreadcrumbList` 마크업은 **같은 문자열**이어야 한다 —
 * 구글은 둘이 다르면 마크업을 무시하고, 그 어긋남은 화면에 표시가 나지 않는다.
 */
describe('/fear-greed/kr 가시 브레드크럼', () => {
    it('BreadcrumbList와 같은 마디를 그린다', async () => {
        mockLoader.mockResolvedValue(READY);

        const { expectVisibleBreadcrumbMatchesJsonLdDom } =
            await import('@/__tests__/utils/expectVisibleBreadcrumb');
        const { koMessage } = await import('@/shared/test-utils/koMessage');

        const { container } = render(
            await FearGreedKrRoutePage({
                params: Promise.resolve({ locale: 'ko' }),
            })
        );

        expectVisibleBreadcrumbMatchesJsonLdDom(
            container,
            koMessage('shared.ui.Breadcrumb.46c31f')
        );
    });
});

/**
 * 지난 점수 기록 카드와 극단 구간 기록은 하한(`hasPublishableHistory`)을 통과할 때만 나온다.
 * 표본이 부족하거나 기록이 짧거나 마지막 날짜가 기준일과 어긋나면 카드 전체를 생략한다.
 */
describe('/fear-greed/kr 지난 점수 기록', () => {
    const ASOF = READY.snapshot?.asOf ?? '';
    const renderWith = async (view: typeof READY) => {
        mockLoader.mockResolvedValue(view);
        return render(
            await FearGreedKrRoutePage({
                params: Promise.resolve({ locale: 'ko' }),
            })
        );
    };

    it('하한을 통과하면 기록 카드와 극단 구간 기록을 그린다', async () => {
        const { scoredHistory } =
            await import('@/__tests__/utils/marketFearGreedHubView');
        await renderWith({
            ...READY,
            history: scoredHistory(30, ASOF),
        });

        expect(
            screen.getByRole('heading', {
                level: 2,
                name: koMessage('app.fear-greed.history.title'),
            })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('group', {
                name: koMessage('views.symbol.fearGreedFacts.extremeZoneTitle'),
            })
        ).toBeInTheDocument();
        expect(
            screen.getByText(/이 지수 점수가 계산된 날/)
        ).toBeInTheDocument();
    });

    it('판독값이 없으면(snapshot: null) 카드를 그리지 않는다', async () => {
        const { scoredHistory } =
            await import('@/__tests__/utils/marketFearGreedHubView');
        await renderWith({
            snapshot: null,
            comparisons: [],
            history: scoredHistory(30, ASOF),
        });

        expect(
            screen.queryByRole('heading', {
                name: koMessage('app.fear-greed.history.title'),
            })
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole('group', {
                name: koMessage('views.symbol.fearGreedFacts.extremeZoneTitle'),
            })
        ).not.toBeInTheDocument();
    });

    it('점수 있는 날이 19개면 카드를 그리지 않는다', async () => {
        const { scoredHistory } =
            await import('@/__tests__/utils/marketFearGreedHubView');
        await renderWith({
            ...READY,
            history: scoredHistory(19, ASOF),
        });

        expect(
            screen.queryByRole('heading', {
                name: koMessage('app.fear-greed.history.title'),
            })
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole('group', {
                name: koMessage('views.symbol.fearGreedFacts.extremeZoneTitle'),
            })
        ).not.toBeInTheDocument();
    });

    it('마지막 기록 날짜가 기준일과 다르면 카드를 그리지 않는다', async () => {
        const { scoredHistory } =
            await import('@/__tests__/utils/marketFearGreedHubView');
        await renderWith({
            ...READY,
            history: scoredHistory(30, '2020-01-01'),
        });

        expect(
            screen.queryByRole('heading', {
                name: koMessage('app.fear-greed.history.title'),
            })
        ).not.toBeInTheDocument();
    });
});
