import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import {
    krCloseArticleDbRow,
    marketArticleListItem,
} from '@/__tests__/fixtures/marketArticleFixtures';
import { toArticleListItem } from '@/entities/market-article/lib/mapArticleRow';
import type { MarketArticleMarketValue } from '@/shared/db/constants';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import ko from '../../../../messages/ko.json';
import { MarketDailyMarketHubPage } from '../MarketDailyMarketHubPage';

const t = ko.views['market-daily'];

async function renderHub(
    items: ReturnType<typeof marketArticleListItem>[],
    {
        market = 'us',
        months = [{ year: 2026, month: 12 }],
    }: {
        market?: MarketArticleMarketValue;
        months?: { year: number; month: number }[];
    } = {}
) {
    const tree = await MarketDailyMarketHubPage({ market, items, months });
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

    it('이동 경로는 전체 허브를 거쳐 이 허브까지다', async () => {
        await renderHub([LATEST]);

        const nav = screen.getAllByRole('navigation')[0] as HTMLElement;
        const crumbs = within(nav).getAllByRole('link');
        expect(crumbs.map(link => link.getAttribute('href'))).toContain(
            '/market/daily'
        );
        expect(within(nav).getByText('미국 증시 마감 시황 모음')).toBeVisible();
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

    it('글이 하나도 없으면 한 문장과 전체 허브 링크로 끝난다', async () => {
        await renderHub([], { months: [] });

        expect(screen.getByText(t.hubEmpty)).toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: new RegExp(t.marketHubEmptyLink) })
        ).toHaveAttribute('href', '/market/daily');
        expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
        expect(document.querySelector('main ul')).toBeNull();
    });

    it('아침 메일 카드와 광고는 두지 않는다(전체 허브의 몫이다)', async () => {
        await renderHub([LATEST, EARLIER]);

        expect(screen.queryByTestId('market-wrap-mail-card')).toBeNull();
    });
});
