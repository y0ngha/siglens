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

const hrefsOf = (container: HTMLElement): (string | null)[] =>
    [...container.querySelectorAll('a')].map(a => a.getAttribute('href'));

describe('CrossLinkCards', () => {
    it('보이는 제목 아래 큰 카드 하나와 나머지 링크를 낸다', () => {
        const { container } = render(
            <CrossLinkCards isFund={false} symbol="AAPL" current="chart" />
        );
        expect(
            screen.getByRole('region', {
                name: koMessage('shared.ui.CrossLinkCards.next'),
            })
        ).toBeInTheDocument();
        // 첫 링크가 큰 카드다. 설명은 그 카드에만 있다.
        expect(hrefsOf(container)).toEqual([
            '/AAPL/overall',
            '/AAPL/news',
            '/AAPL/fundamental',
            '/AAPL/financials',
            '/AAPL/options',
            '/AAPL/fear-greed',
            '/AAPL/congress',
            '/AAPL/flows',
        ]);
        expect(
            screen.getByText(koMessage('shared.crossLink.description.overall'))
        ).toBeInTheDocument();
        expect(
            screen.queryByText(koMessage('shared.crossLink.description.news'))
        ).toBeNull();
    });

    it('종합 탭에서는 차트를 권하고, 지금 화면은 링크하지 않는다', () => {
        const { container } = render(
            <CrossLinkCards isFund={false} symbol="AAPL" current="overall" />
        );
        const hrefs = hrefsOf(container);
        expect(hrefs[0]).toBe('/AAPL');
        expect(hrefs).not.toContain('/AAPL/overall');
    });

    it('두 번 렌더돼도 구역 제목 id가 겹치지 않는다', () => {
        const { container } = render(
            <>
                <CrossLinkCards isFund={false} symbol="AAPL" current="chart" />
                <CrossLinkCards isFund={false} symbol="MSFT" current="news" />
            </>
        );
        const [first, second] = container.querySelectorAll('section h2');
        expect(first?.id).not.toBe('');
        expect(first?.id).not.toBe(second?.id);
    });
});

describe('CrossLinkCards — crypto profile', () => {
    it('links only the crypto tabs besides the current one', () => {
        const { container } = render(
            <CrossLinkCards
                isFund={false}
                symbol="BTCUSD"
                current="chart"
                marketProfile="crypto"
            />
        );
        expect(hrefsOf(container)).toEqual([
            '/BTCUSD/overall',
            '/BTCUSD/news',
            '/BTCUSD/fear-greed',
        ]);
    });

    it('does not render equity-only tabs (fundamental, financials, options, congress) for crypto', () => {
        render(
            <CrossLinkCards
                isFund={false}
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
                isFund={false}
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
                isFund={false}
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
        it('색인되는 탭(차트·뉴스·공포탐욕) 만 링크하고 항상-noindex 탭 링크는 없다', () => {
            const { container } = render(
                <CrossLinkCards
                    isFund={false}
                    symbol="AAPL"
                    current="news"
                    marketProfile="us-equity"
                    indexableOnly
                />
            );
            const hrefs = [...container.querySelectorAll('a')].map(a =>
                a.getAttribute('href')
            );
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

        it('크립토에서도 overall 링크를 뺀다', () => {
            const { container } = render(
                <CrossLinkCards
                    isFund={false}
                    symbol="BTCUSD"
                    current="fear-greed"
                    marketProfile="crypto"
                    indexableOnly
                />
            );
            expect(container.querySelector('a[href$="/overall"]')).toBeNull();
        });

        it('플래그를 주지 않으면 다른 탭을 모두 링크한다', () => {
            const { container } = render(
                <CrossLinkCards isFund={false} symbol="AAPL" current="news" />
            );
            expect(hrefsOf(container)).toHaveLength(8);
        });
    });

    describe('flows(수급) 카드', () => {
        it('us-equity에서는 /flows 링크 카드를 낸다', () => {
            const { container } = render(
                <CrossLinkCards isFund={false} symbol="AAPL" current="chart" />
            );
            expect(
                container.querySelector('a[href="/AAPL/flows"]')
            ).not.toBeNull();
        });

        it('현재 페이지가 flows면 링크하지 않는다', () => {
            const { container } = render(
                <CrossLinkCards isFund={false} symbol="AAPL" current="flows" />
            );
            expect(container.querySelector('a[href="/AAPL/flows"]')).toBeNull();
        });

        it('kr-equity에서도 /flows 링크 카드를 낸다(DART 지분공시 탭)', () => {
            const { container } = render(
                <CrossLinkCards
                    isFund={false}
                    symbol="005930.KS"
                    current="chart"
                    marketProfile="kr-equity"
                />
            );
            expect(
                container.querySelector('a[href="/005930.KS/flows"]')
            ).not.toBeNull();
        });

        it('kr-equity의 flows 카드는 DART 지분공시 제목이다(기관·공매도 카피 아님)', () => {
            const { container } = render(
                <CrossLinkCards
                    isFund={false}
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
            expect(card).not.toHaveTextContent('공매도');
        });

        it('crypto에는 없는 탭이라 카드를 내지 않는다', () => {
            const { container } = render(
                <CrossLinkCards
                    isFund={false}
                    symbol="X"
                    current="chart"
                    marketProfile="crypto"
                />
            );
            expect(container.querySelector('a[href$="/flows"]')).toBeNull();
        });

        it('색인되는 탭만 내는 모드(indexableOnly)에서는 noindex인 flows 카드를 뺀다', () => {
            const { container } = render(
                <CrossLinkCards
                    isFund={false}
                    symbol="AAPL"
                    current="news"
                    indexableOnly
                />
            );
            expect(container.querySelector('a[href$="/flows"]')).toBeNull();
        });
    });

    describe('links 모드 (이어서 볼 분석)', () => {
        it('준 순서대로 화살표 링크만 내고 카드와 현재 페이지 표시는 그리지 않는다', () => {
            const { container } = render(
                <CrossLinkCards
                    isFund={false}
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
                    isFund={false}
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
                    isFund={false}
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
                isFund={false}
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
                isFund={false}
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

describe('CrossLinkCards — 펀드', () => {
    const FUND_TITLE = koMessage('shared.crossLink.titleFundamentalFund');

    it('종합 설명에서 실적을 빼고, 펀더멘털 링크를 펀드 화면의 이름으로 부른다', () => {
        const { container } = render(
            <CrossLinkCards symbol="SPY" current="chart" isFund />
        );
        expect(
            screen.getByText(
                koMessage('shared.crossLink.descriptionOverallFund')
            )
        ).toBeInTheDocument();
        expect(container).not.toHaveTextContent('실적');
        expect(screen.getByRole('link', { name: FUND_TITLE })).toHaveAttribute(
            'href',
            '/SPY/fundamental'
        );
        expect(
            screen.queryByText(koMessage('shared.crossLink.title.fundamental'))
        ).toBeNull();
    });

    it('links 모드도 펀드용 이름과 설명을 쓴다', () => {
        render(
            <CrossLinkCards
                symbol="SPY"
                current="chart"
                links={['overall', 'fundamental']}
                isFund
            />
        );
        const nav = screen.getByRole('navigation');
        expect(nav).toHaveTextContent(tCard('viewLink', { v0: FUND_TITLE }));
        expect(nav).toHaveTextContent(
            koMessage('shared.crossLink.descriptionFundamentalFund')
        );
        expect(nav).toHaveTextContent(
            koMessage('shared.crossLink.descriptionOverallFund')
        );
    });

    it('나머지 링크의 이름은 회사와 같다', () => {
        const titles = (isFund: boolean) => {
            const { container, unmount } = render(
                <CrossLinkCards
                    symbol="SPY"
                    current="overall"
                    isFund={isFund}
                />
            );
            const names = [...container.querySelectorAll('a')]
                .filter(a => a.getAttribute('href') !== '/SPY/fundamental')
                .map(a => a.textContent);
            unmount();
            return names;
        };
        expect(titles(true)).toEqual(titles(false));
    });

    it('한국 펀드의 탭 목록이면 펀드 화면을 링크하지 않고 종합 설명은 펀드용이다', () => {
        const { container } = render(
            <CrossLinkCards
                symbol="069500.KS"
                current="chart"
                marketProfile="kr-equity"
                // `symbolTabKeys`가 한국 펀드에 주는 목록(`symbolTabsConfig.extra.test.ts`가 지킨다).
                tabKeys={['chart', 'overall', 'news', 'flows', 'fear-greed']}
                isFund
            />
        );
        expect(hrefsOf(container)).toEqual([
            '/069500.KS/overall',
            '/069500.KS/news',
            '/069500.KS/fear-greed',
            '/069500.KS/flows',
        ]);
        expect(
            screen.getByText(
                koMessage('shared.crossLink.descriptionOverallFund')
            )
        ).toBeInTheDocument();
    });
});
