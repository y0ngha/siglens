/** 카드 자체(열림 판정·버튼)는 `MarketWrapMailCard.test.tsx`가 본다. 여기서는 자리와 로케일 조건만 본다. */
vi.mock('@/features/mail-alert/ui/MarketWrapMailCard', () => ({
    MarketWrapMailCard: () => <div data-testid="market-wrap-mail-card" />,
}));

import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import {
    krCloseArticleDbRow,
    marketArticleListItem,
} from '@/__tests__/fixtures/marketArticleFixtures';
import { toArticleListItem } from '@/entities/market-article/lib/mapArticleRow';
import type { MarketArticleMarketValue } from '@/shared/db/constants';
import type { Locale } from '@/shared/i18n/locales';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import ko from '../../../../messages/ko.json';
import { MarketDailyMarketHubPage } from '../MarketDailyMarketHubPage';

const t = ko.views['market-daily'];
const nav = ko.shared.ui.MarketSectionNav;

async function renderHub(
    items: ReturnType<typeof marketArticleListItem>[],
    {
        market = 'us',
        months = [{ year: 2026, month: 12 }],
        locale = 'ko',
    }: {
        market?: MarketArticleMarketValue;
        locale?: Locale;
        months?: { year: number; month: number }[];
    } = {}
) {
    const tree = await MarketDailyMarketHubPage({
        locale,
        market,
        items,
        months,
    });
    return renderWithIntl((await resolveAsyncServerTree(tree)) as ReactElement);
}

const LATEST = marketArticleListItem();
const EARLIER = marketArticleListItem({
    slug: '2026-12-08',
    sessionDate: '2026-12-08',
    title: '12월 8일 미국 증시 마감: S&P 500 0.21% 하락, 나스닥 0.40% 하락',
});

describe('MarketDailyMarketHubPage', () => {
    it('미국 허브는 시장 이름이 든 제목 h1 하나와 소개를 그린다', async () => {
        await renderHub([LATEST, EARLIER]);

        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(
            screen.getByRole('heading', {
                level: 1,
                name: '미국 증시 마감 시황 모음',
            })
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                '미국 증시 마감 시황과 개장 전 시황을 최신 글부터 모았어요.'
            )
        ).toBeInTheDocument();
    });

    it('한국 허브는 코스피 이름으로 제목을 만든다', async () => {
        await renderHub([toArticleListItem(krCloseArticleDbRow())], {
            market: 'kr',
        });

        expect(
            screen.getByRole('heading', {
                level: 1,
                name: '코스피 마감 시황 모음',
            })
        ).toBeInTheDocument();
    });

    it('이동 경로는 홈 다음에 이 허브 하나이고 자기 자신으로 가는 마디가 없다', async () => {
        await renderHub([LATEST]);

        const nav = screen.getByRole('navigation', {
            name: /경로|breadcrumb/i,
        });
        expect(
            within(nav)
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toEqual(['/']);
        expect(
            within(nav).getByText('미국 증시 마감 시황 모음')
        ).toHaveAttribute('aria-current', 'page');
    });

    it('한국 허브도 미국 허브를 거치지 않고 홈 다음에 이 허브다', async () => {
        await renderHub([toArticleListItem(krCloseArticleDbRow())], {
            market: 'kr',
        });

        const nav = screen.getByRole('navigation', {
            name: /경로|breadcrumb/i,
        });
        expect(
            within(nav)
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toEqual(['/']);
        expect(within(nav).getByText('코스피 마감 시황 모음')).toHaveAttribute(
            'aria-current',
            'page'
        );
    });

    it('최신 글은 카드로 앞에 있고 나머지는 지난 시황 목록이다', async () => {
        await renderHub([LATEST, EARLIER]);

        expect(
            screen.getByRole('heading', { level: 2, name: LATEST.title })
        ).toBeInTheDocument();
        const list = screen
            .getByRole('heading', { name: t.hubListHeading })
            .closest('section') as HTMLElement;
        expect(
            within(list).getByRole('link', { name: new RegExp(EARLIER.title) })
        ).toHaveAttribute('href', '/market/daily/us/2026-12-08');
    });

    it('글이 하나뿐이면 목록 구역이 없다', async () => {
        await renderHub([LATEST]);

        expect(
            screen.queryByRole('heading', { name: t.hubListHeading })
        ).not.toBeInTheDocument();
    });

    it('글이 있는 달마다 월별 보관함 링크를 둔다(최근 달이 먼저)', async () => {
        await renderHub([LATEST], {
            months: [
                { year: 2027, month: 1 },
                { year: 2026, month: 12 },
            ],
        });

        const nav = screen
            .getByRole('heading', { name: t.marketHubMonthsHeading })
            .closest('nav') as HTMLElement;
        const links = within(nav).getAllByRole('link');
        expect(links.map(link => link.getAttribute('href'))).toEqual([
            '/market/daily/us/2027/01',
            '/market/daily/us/2026/12',
        ]);
        expect(links[0]).toHaveTextContent('2027년 1월');
    });

    it('한국 허브의 월 링크는 /kr/ 주소다', async () => {
        await renderHub([toArticleListItem(krCloseArticleDbRow())], {
            market: 'kr',
        });

        expect(
            screen.getByRole('link', { name: /2026년 12월/ })
        ).toHaveAttribute('href', '/market/daily/kr/2026/12');
    });

    it('달 정보가 없으면 월별 구역을 그리지 않는다', async () => {
        await renderHub([LATEST], { months: [] });

        expect(
            screen.queryByRole('heading', { name: t.marketHubMonthsHeading })
        ).not.toBeInTheDocument();
    });

    describe('시장 구역 줄', () => {
        it('미국 허브는 시황과 미국이 현재 화면이고 한국은 /market/daily/kr 링크다', async () => {
            await renderHub([LATEST]);

            const items = screen.getByRole('navigation', { name: nav.label });
            expect(
                within(items).getByText(nav.daily, { selector: 'span' })
            ).toHaveAttribute('aria-current', 'page');
            const regions = screen.getByRole('navigation', {
                name: nav.regionLabel,
            });
            expect(
                within(regions).getByText(nav.regionUs, { selector: 'span' })
            ).toHaveAttribute('aria-current', 'page');
            expect(
                within(regions).getByRole('link', { name: nav.regionKr })
            ).toHaveAttribute('href', '/market/daily/kr');
        });

        it('한국 허브는 한국이 현재 화면이고 미국은 /market/daily/us 링크다', async () => {
            await renderHub([toArticleListItem(krCloseArticleDbRow())], {
                market: 'kr',
            });

            const regions = screen.getByRole('navigation', {
                name: nav.regionLabel,
            });
            expect(
                within(regions).getByText(nav.regionKr, { selector: 'span' })
            ).toHaveAttribute('aria-current', 'page');
            expect(
                within(regions).getByRole('link', { name: nav.regionUs })
            ).toHaveAttribute('href', '/market/daily/us');
        });

        it('글이 없는 화면에도 줄은 남는다(다른 시장으로 바로 갈 수 있다)', async () => {
            await renderHub([], { market: 'kr', months: [] });

            expect(
                screen.getByRole('navigation', { name: nav.regionLabel })
            ).toBeInTheDocument();
        });
    });

    describe('글이 하나도 없는 화면', () => {
        it('미국 탭은 오늘의 미국 시장이 먼저이고 한국 시장 링크가 뒤따른다', async () => {
            await renderHub([], { months: [] });

            expect(screen.getByText(t.hubEmpty)).toBeInTheDocument();
            const empty = screen.getByText(t.hubEmpty)
                .parentElement as HTMLElement;
            const links = within(empty).getAllByRole('link');
            expect(
                links.map(link => [link.textContent, link.getAttribute('href')])
            ).toEqual([
                [`${t.hubEmptyLink} →`, '/market'],
                [`${t.linkKrMarket} →`, '/market/kr'],
            ]);
            // 주 링크만 강조 색이고 보조 링크는 한 단계 낮춘다.
            const [primary, secondary] = within(empty).getAllByRole('link');
            expect(primary).not.toHaveClass('text-secondary-300');
            expect(secondary).toHaveClass('text-secondary-300');
            expect(document.querySelector('main ul')).toBeNull();
            expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
        });

        it('한국 탭은 오늘의 한국 시장이 먼저이고 미국 시장 링크가 뒤따른다', async () => {
            await renderHub([], { market: 'kr', months: [] });

            const empty = screen.getByText(t.hubEmpty)
                .parentElement as HTMLElement;
            const links = within(empty).getAllByRole('link');
            expect(
                links.map(link => [link.textContent, link.getAttribute('href')])
            ).toEqual([
                [`${t.linkKrMarket} →`, '/market/kr'],
                [`${t.hubEmptyLink} →`, '/market'],
            ]);
        });

        it('카드를 두지 않는다(그 화면의 한 가지는 시장 화면 링크다)', async () => {
            await renderHub([], { months: [] });

            expect(screen.queryByTestId('market-wrap-mail-card')).toBeNull();
        });
    });

    describe('아침 메일 카드', () => {
        it('맨 끝에 있다(늦게 열려도 아래에 밀릴 내용이 없다)', async () => {
            await renderHub([LATEST, EARLIER]);

            const card = screen.getByTestId('market-wrap-mail-card');
            const main = card.closest('main') as HTMLElement;
            const after = Array.from(
                main.querySelectorAll('h1, h2, h3, a')
            ).filter(
                element =>
                    card.compareDocumentPosition(element) &
                    Node.DOCUMENT_POSITION_FOLLOWING
            );
            expect(after).toEqual([]);
        });

        it.each(['en', 'ja', 'zh'] as const)(
            '%s 화면에는 두지 않는다(메일 항목이 한국어다)',
            async locale => {
                await renderHub([LATEST, EARLIER], { locale });

                expect(
                    screen.queryByTestId('market-wrap-mail-card')
                ).toBeNull();
            }
        );
    });
});
