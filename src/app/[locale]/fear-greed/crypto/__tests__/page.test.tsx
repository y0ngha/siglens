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
    '@/entities/market-fear-greed/api/marketFearGreedCryptoStaticCache',
    () => ({
        getMarketFearGreedCryptoStatic: vi.fn(),
    })
);

import { render, screen, within } from '@testing-library/react';
import { CRYPTO_FEAR_GREED_FACTOR_KEYS } from '@y0ngha/siglens-core';
import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    type MockedFunction,
} from 'vitest';
import FearGreedCryptoRoutePage, {
    generateMetadata,
} from '@/app/[locale]/fear-greed/crypto/page';
import { getMarketFearGreedCryptoStatic } from '@/entities/market-fear-greed/api/marketFearGreedCryptoStaticCache';
import type { MarketFearGreedCryptoHubView } from '@/entities/market-fear-greed/model';
import { SITE_URL } from '@/shared/lib/seo';
import { INDEXABLE_PAGE_ROBOTS } from '@/shared/test-utils/indexablePageRobots';
import { koMessage } from '@/shared/test-utils/koMessage';

const mockLoader = getMarketFearGreedCryptoStatic as MockedFunction<
    typeof getMarketFearGreedCryptoStatic
>;

const READY: MarketFearGreedCryptoHubView = {
    snapshot: {
        score: 27.877412031782065,
        label: 'FEAR',
        factors: [],
        confidence: 'normal',
        sampleSize: 900,
        asOf: '2026-09-24',
    },
    comparisons: [],
    history: [],
};

const EMPTY: MarketFearGreedCryptoHubView = {
    snapshot: null,
    comparisons: [],
    history: [],
};

const PARAMS = { params: Promise.resolve({ locale: 'ko' }) };

async function renderPage() {
    return render(
        await FearGreedCryptoRoutePage({
            params: Promise.resolve({ locale: 'ko' }),
        })
    );
}

function jsonLdBlocks(container: HTMLElement): Record<string, unknown>[] {
    return Array.from(
        container.querySelectorAll('script[type="application/ld+json"]')
    ).map(s => JSON.parse(s.textContent ?? '{}'));
}

describe('/fear-greed/crypto page', () => {
    beforeEach(() => {
        mockLoader.mockResolvedValue(EMPTY);
    });

    describe('generateMetadata', () => {
        it('uses the crypto title and keywords', async () => {
            mockLoader.mockResolvedValue(READY);

            const meta = await generateMetadata(PARAMS);

            // 판독값이 있으면 점수형 제목(브랜드 접미사 없음).
            expect(meta.title).toEqual({
                absolute: '코인 공포탐욕지수 28점(공포) 9월 24일 기준',
            });
            expect(meta.keywords).toContain('코인 공포지수');
            expect(meta.openGraph?.images).toEqual([
                expect.objectContaining({ url: '/og-image.png' }),
            ]);
        });

        it('판독값이 없으면 템플릿 제목으로 돌아간다', async () => {
            mockLoader.mockResolvedValue(EMPTY);
            const meta = await generateMetadata(PARAMS);
            expect(meta.title).toBe(
                '코인 공포탐욕지수: 오늘 암호화폐 시장 심리'
            );
        });

        it('self-canonicals when the reading is available', async () => {
            mockLoader.mockResolvedValue(READY);

            const meta = await generateMetadata(PARAMS);

            expect(meta.alternates?.canonical).toBe(
                `${SITE_URL}/fear-greed/crypto`
            );
            expect(meta.robots).toMatchObject(INDEXABLE_PAGE_ROBOTS);
        });

        it('noindexes without canonical when the sample is insufficient', async () => {
            const meta = await generateMetadata(PARAMS);

            // degraded(noindex)도 self-canonical — null로 비우면 신호가 사라진다. hreflang은 없다.
            expect(meta.alternates).toEqual({
                canonical: 'https://siglens.io/fear-greed/crypto',
            });
            expect(meta.robots).toEqual({ index: false, follow: true });
        });

        it('degrades to noindex when the loader throws, logging the alarm prefix', async () => {
            const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
            mockLoader.mockRejectedValue(new Error('FMP down'));

            const meta = await generateMetadata(PARAMS);

            expect(meta.robots).toEqual({ index: false, follow: true });
            // CloudWatch 필터(`siglens-market-data-loader-failed`)가 이 문자열을 본다.
            expect(
                spy.mock.calls.some(args =>
                    String(args[0]).startsWith(
                        '[FearGreedCryptoRoute] getMarketFearGreedCryptoStatic failed'
                    )
                )
            ).toBe(true);
            spy.mockRestore();
        });
    });

    describe('body', () => {
        it('renders the crypto h1 and 코인 as the current region', async () => {
            mockLoader.mockResolvedValue(READY);

            await renderPage();

            expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
                '코인 공포탐욕지수'
            );
            const nav = screen.getByRole('navigation', {
                name: koMessage('shared.ui.MarketSectionNav.regionLabel'),
            });
            expect(nav).toHaveTextContent('미국');
            expect(nav).toHaveTextContent('한국');
            expect(
                within(nav)
                    .getByText(
                        koMessage('shared.ui.MarketSectionNav.regionCrypto')
                    )
                    .closest('[aria-current]')
            ).toHaveAttribute('aria-current', 'page');
        });

        // 판독값이 없어도 "읽는 법"은 시장의 요인 목록을 그대로 보여야 한다.
        it('lists the six crypto factors with crypto labels, even when degraded', async () => {
            await renderPage();

            for (const key of CRYPTO_FEAR_GREED_FACTOR_KEYS) {
                const label = koMessage(
                    `shared.lib.fearGreedFactor.label.${key}`
                );
                const description = koMessage(
                    `shared.lib.fearGreedFactor.descriptionCrypto.${key}`
                );
                expect(
                    screen.getByText(new RegExp(`^${label}: `))
                ).toHaveTextContent(description);
            }
            // 미국·한국 전용 요인은 나오지 않는다.
            expect(screen.queryByText(/하이일드 수요/)).not.toBeInTheDocument();
            expect(screen.queryByText(/^시장 변동성/)).not.toBeInTheDocument();
        });

        it('FAQ discloses alternative.me, survivorship bias, gold weekends, UTC close and no advice', async () => {
            await renderPage();

            const faq = screen.getByRole('heading', {
                level: 2,
                name: koMessage('app.economy.page.ae2ce9'),
            }).parentElement as HTMLElement;
            for (const needle of [
                /alternative\.me/,
                /생존 편향/,
                /주말/,
                /00:00 UTC/,
                /투자 조언이 아니에요/,
            ]) {
                expect(within(faq).getAllByText(needle).length).toBeGreaterThan(
                    0
                );
            }
        });

        it('renders a 200 page rather than throwing when the loader fails', async () => {
            const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
            mockLoader.mockRejectedValue(new Error('FMP down'));

            await renderPage();

            expect(
                screen.getByRole('heading', { level: 1 })
            ).toBeInTheDocument();
            spy.mockRestore();
        });
    });

    describe('JSON-LD', () => {
        it('emits WebPage (dateModified = asOf), BreadcrumbList, Dataset and FAQPage when ready', async () => {
            mockLoader.mockResolvedValue(READY);

            const { container } = await renderPage();
            const blocks = jsonLdBlocks(container);

            expect(blocks.map(b => b['@type'])).toEqual([
                'WebPage',
                'BreadcrumbList',
                'Dataset',
                'FAQPage',
            ]);
            const webPage = blocks.find(b => b['@type'] === 'WebPage');
            expect(webPage?.dateModified).toBe('2026-09-24');
            const dataset = blocks.find(b => b['@type'] === 'Dataset');
            expect(dataset?.dateModified).toBe('2026-09-24');
            const faq = blocks.find(b => b['@type'] === 'FAQPage') as {
                mainEntity: unknown[];
            };
            expect(faq.mainEntity).toHaveLength(5);
        });

        it('keeps only FAQPage when degraded', async () => {
            const { container } = await renderPage();

            expect(jsonLdBlocks(container).map(b => b['@type'])).toEqual([
                'FAQPage',
            ]);
        });

        it('visible breadcrumb matches BreadcrumbList', async () => {
            mockLoader.mockResolvedValue(READY);
            const { expectVisibleBreadcrumbMatchesJsonLdDom } =
                await import('@/__tests__/utils/expectVisibleBreadcrumb');

            const { container } = await renderPage();

            expectVisibleBreadcrumbMatchesJsonLdDom(
                container,
                koMessage('shared.ui.Breadcrumb.46c31f')
            );
        });
    });
});

/**
 * 지난 점수 기록 카드와 극단 구간 기록은 하한(`hasPublishableHistory`)을 통과할 때만 나온다.
 * 표본이 부족하거나 기록이 짧거나 마지막 날짜가 기준일과 어긋나면 카드 전체를 생략한다.
 */
describe('/fear-greed/crypto 지난 점수 기록', () => {
    const ASOF = READY.snapshot?.asOf ?? '';
    const renderWith = async (view: typeof READY) => {
        mockLoader.mockResolvedValue(view);
        return render(
            await FearGreedCryptoRoutePage({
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
