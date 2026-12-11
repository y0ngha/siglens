import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import type { IssueMonthCount } from '@/entities/market-issue/lib/issueArchive';
import type { IssueListItem } from '@/entities/market-issue/lib/issueSummaries';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import ko from '../../../../messages/ko.json';
import { MarketIssuesIndexPage } from '../MarketIssuesIndexPage';

const t = ko.views['market-issues'];

function item(
    slug: string,
    overrides: Partial<IssueListItem> = {}
): IssueListItem {
    return {
        market: 'us',
        slug,
        titleKo: `${slug} 제목`,
        summaryKo: `${slug} 첫 문장이에요. 둘째 문장이에요.`,
        firstSeen: '2026-12-10T13:20:00.000Z',
        lastSeen: '2026-12-10T15:40:00.000Z',
        modifiedAt: overrides.lastSeen ?? '2026-12-10T15:40:00.000Z',
        publishedAt: '2026-12-10T14:00:00.000Z',
        indexable: true,
        ...overrides,
    };
}

function month(year: number, m: number): IssueMonthCount {
    return {
        archive: { year, month: m },
        total: 1,
        indexable: 1,
        lastChangedAt: '2026-12-10T15:40:00.000Z',
    };
}

/** `active`·`recent`를 주면 미국 구역 하나이고, 한국 구역은 `kr`로 따로 준다. 아무것도 없으면 구역이 없다. */
async function renderIndex(props: {
    active?: IssueListItem[];
    recent?: IssueListItem[];
    kr?: { active?: IssueListItem[]; recent?: IssueListItem[] };
    months?: IssueMonthCount[];
}) {
    const us = [props.active, props.recent].some(list => list !== undefined);
    const tree = await MarketIssuesIndexPage({
        markets: [
            ...(us
                ? [
                      {
                          market: 'us' as const,
                          active: props.active ?? [],
                          recent: props.recent ?? [],
                      },
                  ]
                : []),
            ...(props.kr === undefined
                ? []
                : [
                      {
                          market: 'kr' as const,
                          active: props.kr.active ?? [],
                          recent: props.kr.recent ?? [],
                      },
                  ]),
        ],
        months: props.months ?? [],
    });
    return renderWithIntl((await resolveAsyncServerTree(tree)) as ReactElement);
}

describe('MarketIssuesIndexPage', () => {
    it('h1 하나와 소개를 한국어 영역에 그린다', async () => {
        await renderIndex({ active: [item('live-20261210')] });

        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        const h1 = screen.getByRole('heading', {
            level: 1,
            name: t.indexTitle,
        });
        expect(h1.closest('[lang="ko"]')).not.toBeNull();
        expect(screen.getByText(t.indexIntro)).toBeInTheDocument();
    });

    it('시장 구역 안에 지금 이어지는 이슈와 최근 이슈를, 맨 끝에 월별 보관함을 그린다', async () => {
        await renderIndex({
            active: [item('live-20261210')],
            recent: [item('recent-20261201')],
            months: [month(2026, 12)],
        });

        expect(
            screen
                .getAllByRole('heading', { level: 2 })
                .map(heading => heading.textContent)
        ).toEqual([t.marketHeadingUs, t.marketHeadingKr, t.indexMonthsHeading]);
        expect(
            screen
                .getAllByRole('heading', { level: 3 })
                .map(heading => heading.textContent)
        ).toEqual([t.indexActiveHeading, t.indexRecentHeading]);
    });

    it('두 시장의 이슈는 시장 이름이 붙은 구역으로 나뉘고 미국이 먼저다', async () => {
        await renderIndex({
            active: [item('us-live-20261210')],
            kr: { recent: [item('kr-old-20261201', { market: 'kr' })] },
        });

        expect(
            screen
                .getAllByRole('heading', { level: 2 })
                .map(heading => heading.textContent)
        ).toEqual([t.marketHeadingUs, t.marketHeadingKr]);
        const krSection = screen
            .getByRole('heading', { name: t.marketHeadingKr })
            .closest('section') as HTMLElement;
        expect(
            within(krSection)
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toEqual(['/market/issues/kr-old-20261201']);
        // 미국 이슈는 한국 구역에 섞이지 않는다.
        expect(within(krSection).queryByText(/us-live/)).toBeNull();
    });

    it('한 시장에 이슈가 없어도 구역은 남고 짧은 안내가 나온다', async () => {
        await renderIndex({
            kr: { active: [item('kr-live-20261212', { market: 'kr' })] },
        });

        expect(
            screen
                .getAllByRole('heading', { level: 2 })
                .map(heading => heading.textContent)
        ).toEqual([t.marketHeadingUs, t.marketHeadingKr]);
        const usSection = screen
            .getByRole('heading', { name: t.marketHeadingUs })
            .closest('section') as HTMLElement;
        expect(
            within(usSection).getByText(t.indexMarketEmpty)
        ).toBeInTheDocument();
        const krSection = screen
            .getByRole('heading', { name: t.marketHeadingKr })
            .closest('section') as HTMLElement;
        expect(within(krSection).queryByText(t.indexMarketEmpty)).toBeNull();
    });

    it('이슈가 있는 시장에는 빈 안내가 없다', async () => {
        await renderIndex({
            active: [item('us-live-20261210')],
            kr: { recent: [item('kr-old-20261201', { market: 'kr' })] },
        });

        expect(screen.queryByText(t.indexMarketEmpty)).toBeNull();
    });

    it('이슈 줄은 제목, 요약 첫 문장, 처음 보도된 날짜와 이슈 페이지 링크다', async () => {
        await renderIndex({ active: [item('live-20261210')] });

        const link = screen.getByRole('link', { name: /live-20261210 제목/ });
        expect(link).toHaveAttribute('href', '/market/issues/live-20261210');
        expect(
            within(link).getByText('live-20261210 첫 문장이에요.')
        ).toBeVisible();
        expect(within(link).queryByText(/둘째 문장/)).toBeNull();
        expect(within(link).getByText('2026년 12월 10일')).toBeVisible();
    });

    it('월별 보관함 링크는 연월 주소이고 최근 달이 먼저다', async () => {
        await renderIndex({
            active: [item('live-20261210')],
            months: [month(2027, 1), month(2026, 12)],
        });

        const nav = screen
            .getByRole('heading', { name: t.indexMonthsHeading })
            .closest('nav') as HTMLElement;
        expect(
            within(nav)
                .getAllByRole('link')
                .map(link => [link.textContent, link.getAttribute('href')])
        ).toEqual([
            ['2027년 1월', '/market/issues/2027/01'],
            ['2026년 12월', '/market/issues/2026/12'],
        ]);
    });

    it('활성 이슈가 없으면 그 구역만 빠진다', async () => {
        await renderIndex({ recent: [item('recent-20261201')] });

        expect(
            screen.queryByRole('heading', { name: t.indexActiveHeading })
        ).toBeNull();
        expect(
            screen.getByRole('heading', { name: t.indexRecentHeading })
        ).toBeInTheDocument();
    });

    it('최근 이슈가 없으면 최근 구역만 빠진다', async () => {
        await renderIndex({ active: [item('live-20261210')] });

        expect(
            screen.queryByRole('heading', { name: t.indexRecentHeading })
        ).toBeNull();
        expect(
            screen.getByRole('heading', { name: t.indexActiveHeading })
        ).toBeInTheDocument();
    });

    it('이슈가 있으면 빈 화면 문구와 링크를 그리지 않는다', async () => {
        await renderIndex({ active: [item('live-20261210')] });

        expect(screen.queryByText(t.indexEmpty)).toBeNull();
        expect(
            screen.queryByRole('link', { name: new RegExp(t.indexEmptyLink) })
        ).toBeNull();
    });

    it('시장 구역은 첫 구역만 위 간격이 좁고 뒤 구역은 넓다', async () => {
        await renderIndex({
            active: [item('us-live-20261210')],
            kr: { active: [item('kr-live-20261212', { market: 'kr' })] },
        });

        const usSection = screen
            .getByRole('heading', { name: t.marketHeadingUs })
            .closest('section') as HTMLElement;
        const krSection = screen
            .getByRole('heading', { name: t.marketHeadingKr })
            .closest('section') as HTMLElement;
        expect(usSection).toHaveClass('mt-8');
        expect(usSection).not.toHaveClass('mt-12');
        expect(krSection).toHaveClass('mt-12');
        expect(krSection).not.toHaveClass('mt-8');
    });

    it('이슈가 하나도 없으면 한 문장과 /market 링크로 끝난다', async () => {
        await renderIndex({});

        expect(screen.getByText(t.indexEmpty)).toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: new RegExp(t.indexEmptyLink) })
        ).toHaveAttribute('href', '/market');
        expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    });

    it('이동 경로는 시장 분석을 거쳐 이 화면까지다', async () => {
        await renderIndex({ active: [item('live-20261210')] });

        const nav = screen.getAllByRole('navigation')[0] as HTMLElement;
        expect(
            within(nav)
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toContain('/market');
        expect(within(nav).getByText(t.indexTitle)).toBeInTheDocument();
    });
});
