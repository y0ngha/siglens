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
import { MarketDailyMonthPage } from '../MarketDailyMonthPage';

const t = ko.views['market-daily'];

async function renderMonth(
    items: ReturnType<typeof marketArticleListItem>[],
    market: MarketArticleMarketValue = 'us'
) {
    const tree = await MarketDailyMonthPage({
        market,
        archive: { year: 2026, month: 12 },
        items,
    });
    return renderWithIntl((await resolveAsyncServerTree(tree)) as ReactElement);
}

const CLOSE = marketArticleListItem();
const PREOPEN = marketArticleListItem({
    kind: 'preopen',
    slug: '2026-12-09',
    sessionDate: '2026-12-09',
    title: '12월 9일 미국 증시 개장 전',
});
const DATA_ONLY = marketArticleListItem({
    slug: '2026-12-07',
    sessionDate: '2026-12-07',
    title: '12월 7일 미국 증시 마감',
    status: 'data_only',
    narrative: null,
    summary: null,
    indexable: false,
    publishedAt: null,
});

describe('MarketDailyMonthPage', () => {
    it('연월과 시장 이름이 든 h1 하나와 소개를 그린다', async () => {
        await renderMonth([CLOSE]);

        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(
            screen.getByRole('heading', {
                level: 1,
                name: '2026년 12월 미국 증시 마감 시황',
            })
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                '2026년 12월에 올라온 미국 증시 마감 시황과 개장 전 시황이에요.'
            )
        ).toBeInTheDocument();
    });

    it('한국은 코스피 이름으로 만든다', async () => {
        await renderMonth([toArticleListItem(krCloseArticleDbRow())], 'kr');

        expect(
            screen.getByRole('heading', {
                level: 1,
                name: '2026년 12월 코스피 마감 시황',
            })
        ).toBeInTheDocument();
    });

    it('그 달의 글을 모두 목록으로 그리고 개장 전 글과 표만 있는 글도 그렇다고 밝힌다', async () => {
        await renderMonth([CLOSE, PREOPEN, DATA_ONLY]);

        const list = document.querySelector('main ul') as HTMLElement;
        const items = within(list).getAllByRole('listitem');
        expect(items).toHaveLength(3);
        expect(
            within(items[1] as HTMLElement).getByRole('link')
        ).toHaveAttribute('href', '/market/daily/us/2026-12-09/preopen');
        expect(
            screen.getByText(
                t.hubItemDataOnly.replace('{date}', '2026년 12월 7일')
            )
        ).toBeInTheDocument();
    });

    it('이동 경로는 홈, 시장 허브, 이 달 순이고 마디마다 주소가 다르다', async () => {
        await renderMonth([CLOSE]);

        const nav = screen.getByRole('navigation', {
            name: /경로|breadcrumb/i,
        });
        const hrefs = within(nav)
            .getAllByRole('link')
            .map(link => link.getAttribute('href'));
        // 같은 허브를 가리키는 "시황" 마디를 따로 두지 않는다.
        expect(hrefs).toEqual(['/', '/market/daily/us']);
        expect(
            within(nav).getByText('2026년 12월 미국 증시 마감 시황')
        ).toBeInTheDocument();
    });

    it('나갈 길은 시장 허브로 돌아가는 링크 하나다', async () => {
        await renderMonth([CLOSE]);

        expect(
            screen.getByRole('link', { name: /미국 증시 시황 모음 보기/ })
        ).toHaveAttribute('href', '/market/daily/us');
    });
});
