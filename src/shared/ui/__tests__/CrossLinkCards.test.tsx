import { render, screen } from '@testing-library/react';
import { catalogTranslator } from '@/shared/test-utils/catalogTranslator';
import { koMessage } from '@/shared/test-utils/koMessage';
import { CrossLinkCards } from '@/shared/ui/CrossLinkCards';

/** 차트 분석 카드 제목 — 화면 문구를 다시 적지 않고 카탈로그에서 꺼낸다. */
const CHART_TITLE = koMessage('shared.crossLink.title.chart');
const tCard = catalogTranslator('shared.crossLink');

vi.mock('next/link', () => ({
    default: ({
        href,
        children,
        ...rest
    }: {
        href: string;
        children: React.ReactNode;
        [key: string]: unknown;
    }) => (
        <a href={href} {...rest}>
            {children}
        </a>
    ),
}));

describe('CrossLinkCards', () => {
    it('renders a section with accessible label', () => {
        render(<CrossLinkCards symbol="AAPL" current="chart" />);
        const section = screen.getByRole('region', {
            name: koMessage('shared.ui.CrossLinkCards.be1af0'),
        });
        expect(section).toBeInTheDocument();
    });

    it('renders 9 cards (all pages including financials, congress and flows) for us-equity', () => {
        const { container } = render(
            <CrossLinkCards
                symbol="AAPL"
                current="chart"
                marketProfile="us-equity"
            />
        );
        // sr-only h2가 첫 자식이므로 카드만 센다 — 그 h2는 문서 개요에서
        // 카드 제목(h3) 여러 개가 앞 섹션의 h2 밑으로 들어가던 것을 고친다.
        const section = container.querySelector('section')!;
        expect(section.querySelector('h2.sr-only')).not.toBeNull();
        expect(section.getAttribute('aria-labelledby')).toBe(
            section.querySelector('h2')!.id
        );
        expect(section.querySelectorAll('h3')).toHaveLength(9);
    });

    it('두 번 렌더돼도 구역 제목 id가 겹치지 않는다', () => {
        const { container } = render(
            <>
                <CrossLinkCards symbol="AAPL" current="chart" />
                <CrossLinkCards symbol="MSFT" current="news" />
            </>
        );
        const [first, second] = container.querySelectorAll('section h2');
        expect(first?.id).not.toBe('');
        expect(first?.id).not.toBe(second?.id);
    });

    it('marks the current page card with aria-current="page"', () => {
        render(<CrossLinkCards symbol="AAPL" current="chart" />);
        const current = screen.getByText(CHART_TITLE).closest('[aria-current]');
        expect(current?.getAttribute('aria-current')).toBe('page');
    });

    it('renders the current page label text', () => {
        render(<CrossLinkCards symbol="AAPL" current="chart" />);
        expect(
            screen.getByText(koMessage('shared.ui.CrossLinkCards.7863c7'))
        ).toBeInTheDocument();
    });

    it('renders non-current pages as links', () => {
        render(<CrossLinkCards symbol="AAPL" current="chart" />);
        const newsLink = screen.getByText('뉴스 분석').closest('a');
        expect(newsLink).not.toBeNull();
        expect(newsLink!.getAttribute('href')).toBe('/AAPL/news');
    });

    it('does not render current page as a link', () => {
        render(<CrossLinkCards symbol="AAPL" current="chart" />);
        const chartEl = screen.getByText(CHART_TITLE).closest('a');
        expect(chartEl).toBeNull();
    });

    it('builds correct hrefs for all non-current pages', () => {
        render(<CrossLinkCards symbol="TSLA" current="news" />);
        const chartLink = screen.getByText(CHART_TITLE).closest('a');
        expect(chartLink!.getAttribute('href')).toBe('/TSLA');

        const fundamentalLink = screen
            .getByText(koMessage('shared.crossLink.title.fundamental'))
            .closest('a');
        expect(fundamentalLink!.getAttribute('href')).toBe('/TSLA/fundamental');
    });

    it('renders descriptions for all pages', () => {
        render(<CrossLinkCards symbol="AAPL" current="chart" />);
        expect(
            screen.getByText(koMessage('shared.crossLink.description.chart'))
        ).toBeInTheDocument();
        expect(
            screen.getByText(koMessage('shared.crossLink.description.news'))
        ).toBeInTheDocument();
    });
});

describe('CrossLinkCards — crypto profile', () => {
    it('renders only 4 cards (chart, news, fear-greed, overall) for crypto', () => {
        const { container } = render(
            <CrossLinkCards
                symbol="BTCUSD"
                current="chart"
                marketProfile="crypto"
            />
        );
        const section = container.querySelector('section')!;
        expect(section.querySelectorAll('h3')).toHaveLength(4);
    });

    it('does not render equity-only tabs (fundamental, financials, options, congress) for crypto', () => {
        render(
            <CrossLinkCards
                symbol="BTCUSD"
                current="chart"
                marketProfile="crypto"
            />
        );
        expect(
            screen.queryByText(koMessage('shared.crossLink.title.fundamental'))
        ).toBeNull();
        expect(
            screen.queryByText(koMessage('shared.crossLink.title.financials'))
        ).toBeNull();
        expect(
            screen.queryByText(koMessage('shared.crossLink.title.options'))
        ).toBeNull();
        expect(
            screen.queryByText(koMessage('shared.crossLink.title.congress'))
        ).toBeNull();
    });

    it('renders crypto-specific overall description instead of 4축 copy', () => {
        render(
            <CrossLinkCards
                symbol="BTCUSD"
                current="chart"
                marketProfile="crypto"
            />
        );
        expect(
            screen.queryByText(
                koMessage('shared.crossLink.description.overall')
            )
        ).toBeNull();
        expect(
            screen.getByText(
                koMessage('shared.crossLink.descriptionOverallCrypto')
            )
        ).toBeInTheDocument();
    });

    it('still renders chart, news, fear-greed, overall tabs for crypto', () => {
        render(
            <CrossLinkCards
                symbol="BTCUSD"
                current="chart"
                marketProfile="crypto"
            />
        );
        expect(screen.getByText('뉴스 분석')).toBeInTheDocument();
        expect(
            screen.getByText(koMessage('shared.crossLink.title.fear-greed'))
        ).toBeInTheDocument();
        expect(
            screen.getByText(koMessage('shared.crossLink.title.overall'))
        ).toBeInTheDocument();
    });

    describe('indexableOnly', () => {
        it('색인되는 탭(차트·뉴스·공포탐욕) 3카드만 내고 항상-noindex 탭 링크는 없다', () => {
            const { container } = render(
                <CrossLinkCards
                    symbol="AAPL"
                    current="news"
                    marketProfile="us-equity"
                    indexableOnly
                />
            );
            const hrefs = [...container.querySelectorAll('a')].map(a =>
                a.getAttribute('href')
            );
            expect(container.querySelectorAll('h3')).toHaveLength(3);
            expect(hrefs.sort()).toEqual(['/AAPL', '/AAPL/fear-greed']);
            for (const tab of [
                'overall',
                'fundamental',
                'financials',
                'options',
                'congress',
            ]) {
                expect(hrefs).not.toContain(`/AAPL/${tab}`);
            }
        });

        it('크립토에서도 overall 카드를 빼 3카드가 된다', () => {
            const { container } = render(
                <CrossLinkCards
                    symbol="BTCUSD"
                    current="fear-greed"
                    marketProfile="crypto"
                    indexableOnly
                />
            );
            expect(container.querySelectorAll('h3')).toHaveLength(3);
            expect(container.querySelector('a[href$="/overall"]')).toBeNull();
        });

        it('플래그를 주지 않으면 기존대로 전체 카드를 낸다', () => {
            const { container } = render(
                <CrossLinkCards symbol="AAPL" current="news" />
            );
            expect(container.querySelectorAll('h3')).toHaveLength(9);
        });
    });

    describe('flows(수급) 카드', () => {
        it('us-equity에서는 /flows 링크 카드를 낸다', () => {
            const { container } = render(
                <CrossLinkCards symbol="AAPL" current="chart" />
            );
            expect(
                container.querySelector('a[href="/AAPL/flows"]')
            ).not.toBeNull();
        });

        it('현재 페이지가 flows면 링크 대신 aria-current 카드다', () => {
            const { container } = render(
                <CrossLinkCards symbol="AAPL" current="flows" />
            );
            expect(container.querySelector('a[href="/AAPL/flows"]')).toBeNull();
            expect(
                container.querySelector('[aria-current="page"]')
            ).not.toBeNull();
        });

        it('kr-equity에서도 /flows 링크 카드를 낸다(DART 지분공시 탭)', () => {
            const { container } = render(
                <CrossLinkCards
                    symbol="005930.KS"
                    current="chart"
                    marketProfile="kr-equity"
                />
            );
            expect(
                container.querySelector('a[href="/005930.KS/flows"]')
            ).not.toBeNull();
        });

        it('kr-equity의 flows 카드는 DART 지분공시 제목·설명이다(기관·공매도 카피 아님)', () => {
            const { container } = render(
                <CrossLinkCards
                    symbol="005930.KS"
                    current="chart"
                    marketProfile="kr-equity"
                />
            );
            const card = container.querySelector(
                'a[href="/005930.KS/flows"]'
            ) as HTMLElement;
            expect(card).toHaveTextContent(
                koMessage('shared.crossLink.titleFlowsKr')
            );
            expect(card).toHaveTextContent('5% 대량보유, 임원 소유 공시');
            expect(card).not.toHaveTextContent('공매도');
        });

        it('crypto에는 없는 탭이라 카드를 내지 않는다', () => {
            const { container } = render(
                <CrossLinkCards
                    symbol="X"
                    current="chart"
                    marketProfile="crypto"
                />
            );
            expect(container.querySelector('a[href$="/flows"]')).toBeNull();
        });

        it('색인되는 탭만 내는 모드(indexableOnly)에서는 noindex인 flows 카드를 뺀다', () => {
            const { container } = render(
                <CrossLinkCards symbol="AAPL" current="news" indexableOnly />
            );
            expect(container.querySelector('a[href$="/flows"]')).toBeNull();
        });
    });

    describe('links 모드 (이어서 볼 분석)', () => {
        it('준 순서대로 화살표 링크만 내고 카드와 현재 페이지 표시는 그리지 않는다', () => {
            const { container } = render(
                <CrossLinkCards
                    symbol="AAPL"
                    current="overall"
                    marketProfile="us-equity"
                    links={['chart', 'news']}
                />
            );
            const nav = screen.getByRole('navigation', {
                name: koMessage('shared.ui.CrossLinkCards.next'),
            });
            const links = nav.querySelectorAll('a');
            expect([...links].map(a => a.getAttribute('href'))).toEqual([
                '/AAPL',
                '/AAPL/news',
            ]);
            expect(links[0]).toHaveTextContent(
                tCard('viewLink', { v0: CHART_TITLE })
            );
            expect(links[1]).toHaveTextContent('뉴스 분석 보기');
            // 설명 문장은 크롤러가 읽는 내부 링크 맥락이라 남긴다.
            expect(nav).toHaveTextContent(
                koMessage('shared.crossLink.description.chart')
            );
            expect(container.querySelector('[aria-current]')).toBeNull();
            expect(container.querySelectorAll('h3')).toHaveLength(0);
        });

        it('현재 페이지와 이 종목에 없는 탭은 뺀다', () => {
            render(
                <CrossLinkCards
                    symbol="BTCUSD"
                    current="news"
                    marketProfile="crypto"
                    links={['news', 'options', 'chart']}
                />
            );
            const hrefs = [
                ...screen
                    .getByRole('navigation', {
                        name: koMessage('shared.ui.CrossLinkCards.next'),
                    })
                    .querySelectorAll('a'),
            ].map(a => a.getAttribute('href'));
            expect(hrefs).toEqual(['/BTCUSD']);
        });

        it('남는 링크가 없으면 아무것도 그리지 않는다', () => {
            const { container } = render(
                <CrossLinkCards
                    symbol="AAPL"
                    current="news"
                    marketProfile="us-equity"
                    links={['news']}
                />
            );
            expect(container).toBeEmptyDOMElement();
        });
    });

    /**
     * 미국 ETF는 미국 주식 프로필을 쓰지만 탭 레일에 재무제표가 없다(`tabsFor`). 페이지가 넘긴 레일 탭 키로 걸러
     * 레일에 없는 탭 카드를 내지 않는다.
     */
    it('tabKeys를 주면 그 탭만 카드로 낸다(ETF는 재무제표 없음)', () => {
        const { container } = render(
            <CrossLinkCards
                symbol="SPY"
                current="news"
                tabKeys={[
                    'chart',
                    'overall',
                    'news',
                    'fundamental',
                    'congress',
                    'flows',
                    'options',
                    'fear-greed',
                    'position',
                ]}
            />
        );
        expect(container.querySelector('a[href="/SPY/financials"]')).toBeNull();
        expect(
            container.querySelector('a[href="/SPY/fundamental"]')
        ).not.toBeNull();
    });

    it('links 모드도 tabKeys를 따른다', () => {
        const { container } = render(
            <CrossLinkCards
                symbol="SPY"
                current="overall"
                links={['financials', 'fundamental']}
                tabKeys={['chart', 'overall', 'fundamental']}
            />
        );
        expect(container.querySelector('a[href="/SPY/financials"]')).toBeNull();
        expect(
            container.querySelector('a[href="/SPY/fundamental"]')
        ).not.toBeNull();
    });
});
