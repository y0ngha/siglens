import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { IssueMonthCount } from '@/entities/market-issue/lib/issueArchive';
import type { IssueListItem } from '@/entities/market-issue/lib/issueSummaries';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import ko from '../../../../messages/ko.json';
import { MarketIssuesIndexPage } from '../MarketIssuesIndexPage';

const t = ko.views['market-issues'];
const nav = ko.shared.ui.MarketSectionNav;

/** 한국 주요 이슈 단계(`isMarketIssuesKrEnabled`)를 켠다. 시장 구역 줄이 이 값으로 한국 주요 이슈를 싣는다. */
function enableKrIssues() {
    vi.stubEnv('MARKET_ISSUES_ENABLED', 'true');
    vi.stubEnv('MARKET_ISSUES_KR_ENABLED', 'true');
}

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

async function renderIndex(props: {
    market?: 'us' | 'kr';
    active?: IssueListItem[];
    recent?: IssueListItem[];
    months?: IssueMonthCount[];
}) {
    const tree = await MarketIssuesIndexPage({
        market: props.market ?? 'us',
        active: props.active ?? [],
        recent: props.recent ?? [],
        months: props.months ?? [],
    });
    return renderWithIntl((await resolveAsyncServerTree(tree)) as ReactElement);
}

function linkRows(container: HTMLElement) {
    return within(container)
        .getAllByRole('link')
        .map(link => [link.textContent, link.getAttribute('href')]);
}

describe('MarketIssuesIndexPage', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('h1 하나와 소개를 한국어 영역에 그린다', async () => {
        await renderIndex({ active: [item('live-20261210')] });

        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        const h1 = screen.getByRole('heading', {
            level: 1,
            name: t.indexTitle,
        });
        expect(h1.closest('[lang="ko"]')).not.toBeNull();
        expect(screen.getByText(t.indexIntroUs)).toBeInTheDocument();
        expect(screen.queryByText(t.indexIntroKr)).toBeNull();
    });

    it('한국 탭의 소개는 한국 시장 문구다', async () => {
        await renderIndex({
            market: 'kr',
            active: [item('kr-live-20261212', { market: 'kr' })],
        });

        expect(screen.getByText(t.indexIntroKr)).toBeInTheDocument();
        expect(screen.queryByText(t.indexIntroUs)).toBeNull();
    });

    it('한국 이슈 단계가 꺼져 있으면 지역 전환의 한국은 없는 목록이 아니라 한국 요약으로 간다', async () => {
        await renderIndex({ active: [item('live-20261210')] });

        const regions = screen.getByRole('navigation', {
            name: nav.regionLabel,
        });
        expect(
            within(regions).getByRole('link', { name: nav.regionKr })
        ).toHaveAttribute('href', '/market/kr');
        expect(
            document.querySelector('a[href="/market/issues/kr"]')
        ).toBeNull();
    });

    it('첫 브레드크럼은 그 시장의 요약 화면이다', async () => {
        await renderIndex({ active: [item('live-20261210')] });
        const crumbs = screen.getByRole('navigation', {
            name: /경로|breadcrumb/i,
        });
        expect(
            within(crumbs).getByRole('link', { name: t.breadcrumbMarketUs })
        ).toHaveAttribute('href', '/market');
    });

    it('한국 탭의 첫 브레드크럼은 한국 시장이다', async () => {
        enableKrIssues();
        await renderIndex({
            market: 'kr',
            active: [item('kr-live-20261212', { market: 'kr' })],
        });
        const crumbs = screen.getByRole('navigation', {
            name: /경로|breadcrumb/i,
        });
        expect(
            within(crumbs).getByRole('link', { name: t.breadcrumbMarketKr })
        ).toHaveAttribute('href', '/market/kr');
    });

    it('한국 탭의 제목은 한국 시장 제목이다', async () => {
        await renderIndex({
            market: 'kr',
            active: [item('kr-live-20261212', { market: 'kr' })],
        });

        expect(
            screen.getByRole('heading', { level: 1, name: t.indexTitleKr })
        ).toBeInTheDocument();
    });

    it('지금 이어지는 이슈와 최근 이슈 구역을, 맨 끝에 월별 보관함을 그린다', async () => {
        await renderIndex({
            active: [item('live-20261210')],
            recent: [item('recent-20261201')],
            months: [month(2026, 12)],
        });

        expect(
            screen
                .getAllByRole('heading', { level: 2 })
                .map(heading => heading.textContent)
        ).toEqual([
            t.indexActiveHeading,
            t.indexRecentHeading,
            t.indexMonthsHeading,
        ]);
    });

    describe('시장 구역 줄', () => {
        it('미국 화면은 주요 이슈와 미국이 현재 화면이고 한국은 /market/issues/kr 링크다', async () => {
            enableKrIssues();
            await renderIndex({ active: [item('live-20261210')] });

            const items = screen.getByRole('navigation', { name: nav.label });
            expect(
                within(items).getByText(nav.issues, { selector: 'span' })
            ).toHaveAttribute('aria-current', 'page');
            const regions = screen.getByRole('navigation', {
                name: nav.regionLabel,
            });
            expect(
                within(regions).getByText(nav.regionUs, { selector: 'span' })
            ).toHaveAttribute('aria-current', 'page');
            expect(
                within(regions).getByRole('link', { name: nav.regionKr })
            ).toHaveAttribute('href', '/market/issues/kr');
        });

        it('한국 화면은 한국이 현재 화면이고 미국은 /market/issues 링크다', async () => {
            enableKrIssues();
            await renderIndex({
                market: 'kr',
                active: [item('kr-live-20261212', { market: 'kr' })],
            });

            const regions = screen.getByRole('navigation', {
                name: nav.regionLabel,
            });
            expect(
                within(regions).getByText(nav.regionKr, { selector: 'span' })
            ).toHaveAttribute('aria-current', 'page');
            expect(
                within(regions).getByRole('link', { name: nav.regionUs })
            ).toHaveAttribute('href', '/market/issues');
        });

        it('이슈가 없는 화면에도 줄은 남는다', async () => {
            enableKrIssues();
            await renderIndex({ market: 'kr' });

            expect(
                screen.getByRole('navigation', { name: nav.label })
            ).toBeInTheDocument();
        });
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
        expect(linkRows(nav)).toEqual([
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
        // 최근 이슈만 있어도 빈 화면이 아니다.
        expect(screen.queryByText(t.indexEmpty)).toBeNull();
        expect(screen.queryByText(t.indexMarketEmpty)).toBeNull();
    });

    it('최근 이슈가 없으면 최근 구역만 빠진다', async () => {
        await renderIndex({ active: [item('live-20261210')] });

        expect(
            screen.queryByRole('heading', { name: t.indexRecentHeading })
        ).toBeNull();
        expect(
            screen.getByRole('heading', { name: t.indexActiveHeading })
        ).toBeInTheDocument();
        // 활성 이슈만 있어도 빈 화면이 아니다.
        expect(screen.queryByText(t.indexEmpty)).toBeNull();
        expect(screen.queryByText(t.indexMarketEmpty)).toBeNull();
    });

    it('두 구역이 함께 있으면 최근 구역은 넓은 간격이고 하나뿐이면 좁은 간격이다', async () => {
        await renderIndex({
            active: [item('live-20261210')],
            recent: [item('recent-20261201')],
        });
        const both = screen
            .getByRole('heading', { name: t.indexRecentHeading })
            .closest('section') as HTMLElement;
        expect(both).toHaveClass('mt-10');
        expect(both).not.toHaveClass('mt-8');
    });

    it('최근 구역만 있으면 첫 구역이라 위 간격이 좁다', async () => {
        await renderIndex({ recent: [item('recent-20261201')] });

        const only = screen
            .getByRole('heading', { name: t.indexRecentHeading })
            .closest('section') as HTMLElement;
        expect(only).toHaveClass('mt-8');
        expect(only).not.toHaveClass('mt-10');
    });

    it('이슈가 있으면 빈 화면 문구와 링크를 그리지 않는다', async () => {
        await renderIndex({ active: [item('live-20261210')] });

        expect(screen.queryByText(t.indexEmpty)).toBeNull();
        expect(screen.queryByText(t.indexMarketEmpty)).toBeNull();
        expect(
            screen.queryByRole('link', { name: new RegExp(t.indexEmptyLink) })
        ).toBeNull();
    });

    describe('이슈가 하나도 없는 탭', () => {
        it('미국 탭은 한 문장 뒤에 오늘의 미국 시장이 먼저이고 한국 시장 링크가 뒤따른다', async () => {
            await renderIndex({});

            const empty = screen.getByText(t.indexEmpty)
                .parentElement as HTMLElement;
            expect(linkRows(empty)).toEqual([
                [`${t.indexEmptyLink} →`, '/market'],
                [`${t.indexEmptyLinkKr} →`, '/market/kr'],
            ]);
            // 주 링크만 강조 색이고 보조 링크는 한 단계 낮춘다.
            const [primary, secondary] = within(empty).getAllByRole('link');
            expect(primary).not.toHaveClass('text-secondary-300');
            expect(secondary).toHaveClass('text-secondary-300');
            expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
        });

        it('한국 탭은 오늘의 한국 시장이 먼저이고 미국 시장 링크가 뒤따른다', async () => {
            await renderIndex({ market: 'kr' });

            const empty = screen.getByText(t.indexEmpty)
                .parentElement as HTMLElement;
            expect(linkRows(empty)).toEqual([
                [`${t.indexEmptyLinkKr} →`, '/market/kr'],
                [`${t.indexEmptyLink} →`, '/market'],
            ]);
        });

        it('지난 달에만 이슈가 있으면 두 달 안 이슈 없음 안내와 달 링크를 함께 둔다', async () => {
            await renderIndex({ market: 'kr', months: [month(2026, 11)] });

            expect(screen.getByText(t.indexMarketEmpty)).toBeInTheDocument();
            expect(screen.queryByText(t.indexEmpty)).toBeNull();
            expect(
                screen.getByRole('link', { name: '2026년 11월' })
            ).toHaveAttribute('href', '/market/issues/2026/11');
        });
    });

    it('이동 경로는 그 시장의 요약을 거쳐 이 화면까지다', async () => {
        await renderIndex({ active: [item('live-20261210')] });

        const nav = screen.getByRole('navigation', {
            name: /경로|breadcrumb/i,
        });
        expect(
            within(nav)
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toContain('/market');
        expect(within(nav).getByText(t.indexTitle)).toBeInTheDocument();
    });
});
