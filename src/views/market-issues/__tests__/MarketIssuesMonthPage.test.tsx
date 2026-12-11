import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import type { IssueListItem } from '@/entities/market-issue/lib/issueSummaries';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import { MarketIssuesMonthPage } from '../MarketIssuesMonthPage';

const ITEMS: IssueListItem[] = ['b-20261210', 'a-20261203'].map(slug => ({
    market: 'us',
    slug,
    titleKo: `${slug} 제목`,
    summaryKo: '첫 문장이에요.',
    firstSeen: '2026-12-10T13:20:00.000Z',
    lastSeen: '2026-12-10T15:40:00.000Z',
    modifiedAt: '2026-12-10T15:40:00.000Z',
    publishedAt: '2026-12-10T14:00:00.000Z',
    indexable: true,
}));

const KR_ITEMS: IssueListItem[] = [
    { ...(ITEMS[0] as IssueListItem), market: 'kr', slug: 'kr-20261205' },
];

async function renderMonth(items: IssueListItem[] = ITEMS) {
    const tree = await MarketIssuesMonthPage({
        archive: { year: 2026, month: 12 },
        items,
    });
    return renderWithIntl((await resolveAsyncServerTree(tree)) as ReactElement);
}

describe('MarketIssuesMonthPage', () => {
    it('연월이 든 h1 하나와 소개를 그린다', async () => {
        await renderMonth();

        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(
            screen.getByRole('heading', {
                level: 1,
                name: '2026년 12월 시장을 움직인 주요 이슈',
            })
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                '2026년 12월에 처음 보도된 미국과 한국 시장 이슈를 모았어요.'
            )
        ).toBeInTheDocument();
    });

    it('그 달의 이슈를 줄마다 이슈 페이지 링크로 그린다', async () => {
        await renderMonth();

        const list = document.querySelector('main ul') as HTMLElement;
        expect(
            within(list)
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toEqual(['/market/issues/b-20261210', '/market/issues/a-20261203']);
    });

    it('미국과 한국 이슈를 시장 이름이 붙은 구역으로 나누고 미국이 먼저다', async () => {
        await renderMonth([...KR_ITEMS, ...ITEMS]);

        const headings = screen.getAllByRole('heading', { level: 2 });
        expect(headings.map(heading => heading.textContent)).toEqual([
            '미국 시장 이슈',
            '한국 시장 이슈',
        ]);
        const sections = headings.map(
            heading => heading.closest('section') as HTMLElement
        );
        expect(
            sections.map(section =>
                within(section)
                    .getAllByRole('link')
                    .map(link => link.getAttribute('href'))
            )
        ).toEqual([
            ['/market/issues/b-20261210', '/market/issues/a-20261203'],
            ['/market/issues/kr-20261205'],
        ]);
    });

    it('이슈가 있는 시장의 구역만 그린다', async () => {
        await renderMonth(KR_ITEMS);

        expect(
            screen
                .getAllByRole('heading', { level: 2 })
                .map(heading => heading.textContent)
        ).toEqual(['한국 시장 이슈']);
    });

    it('이동 경로는 시장 분석, 이슈 인덱스, 이 달 순이다', async () => {
        await renderMonth();

        const nav = screen.getAllByRole('navigation')[0] as HTMLElement;
        expect(
            within(nav)
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toEqual(expect.arrayContaining(['/market', '/market/issues']));
    });

    it('나갈 길은 이슈 인덱스로 돌아가는 링크 하나다', async () => {
        await renderMonth();

        expect(
            screen.getByRole('link', { name: /주요 이슈 전체 보기/ })
        ).toHaveAttribute('href', '/market/issues');
    });
});
