import { screen, within } from '@testing-library/react';
import { marketArticleListItem } from '@/__tests__/fixtures/marketArticleFixtures';
import type { MarketArticleListItem } from '@/entities/market-article/model';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import ko from '../../../../../../messages/ko.json';
import type { HomeMarketReportsData } from '../../_lib/loadHomeMarketReports';
import { HomeMarketReports } from '../HomeMarketReports';

const c = ko.app.home.marketReports;

function item(
    market: 'us' | 'kr',
    kind: 'close' | 'preopen',
    sessionDate: string
): MarketArticleListItem {
    return marketArticleListItem({
        market,
        kind,
        sessionDate,
        slug: sessionDate,
        title: `${market} ${kind} ${sessionDate}`,
    });
}

const FULL: HomeMarketReportsData = {
    us: [
        item('us', 'close', '2026-12-11'),
        item('us', 'preopen', '2026-12-10'),
    ],
    kr: [item('kr', 'close', '2026-12-11')],
};

function renderSection(reports: HomeMarketReportsData = FULL) {
    return renderWithIntl(<HomeMarketReports locale="ko" reports={reports} />, {
        locale: 'ko',
    });
}

describe('HomeMarketReports', () => {
    it('미국이 먼저, 한국이 다음인 두 반쪽을 그리고 각 글로 링크한다', () => {
        renderSection();

        const headings = screen
            .getAllByRole('heading', { level: 3 })
            .map(h => h.textContent);
        expect(headings).toEqual([c.marketUs, c.marketKr]);

        const us = screen.getByRole('link', { name: /us close 2026-12-11/ });
        expect(us).toHaveAttribute('href', '/market/daily/us/2026-12-11');
        expect(
            screen.getByRole('link', { name: /us preopen 2026-12-10/ })
        ).toHaveAttribute('href', '/market/daily/us/2026-12-10/preopen');
        expect(
            screen.getByRole('link', { name: /kr close 2026-12-11/ })
        ).toHaveAttribute('href', '/market/daily/kr/2026-12-11');
    });

    it('한 시장의 같은 세션 마감·장 시작 전 글을 입력 순서대로 둘 다 그린다', () => {
        renderSection({
            us: [
                item('us', 'close', '2026-12-11'),
                item('us', 'preopen', '2026-12-11'),
            ],
            kr: [],
        });

        const hrefs = screen
            .getAllByRole('link')
            .map(a => a.getAttribute('href'))
            .filter(href => href?.startsWith('/market/daily/'));
        expect(hrefs).toEqual([
            '/market/daily/us/2026-12-11',
            '/market/daily/us/2026-12-11/preopen',
        ]);
    });

    it('줄마다 제목(한국어 표기)과 날짜·종류 보조 문구를 보인다', () => {
        renderSection();

        const close = screen.getByRole('link', { name: /us close 2026-12-11/ });
        expect(within(close).getByText('us close 2026-12-11')).toHaveAttribute(
            'lang',
            'ko'
        );
        expect(
            within(close).getByText(
                c.captionClose.replace('{date}', '2026년 12월 11일')
            )
        ).toBeInTheDocument();
        const preopen = screen.getByRole('link', {
            name: /us preopen 2026-12-10/,
        });
        expect(
            within(preopen).getByText(
                c.captionPreopen.replace('{date}', '2026년 12월 10일')
            )
        ).toBeInTheDocument();
    });

    it('두 시장이 다 있으면 넓은 화면에서 두 칸, 한 시장뿐이면 한 칸이다', () => {
        const { container, unmount } = renderSection();
        expect(container.querySelector('.grid')).toHaveClass('sm:grid-cols-2');
        unmount();

        const { container: single } = renderSection({ us: [], kr: FULL.kr });
        expect(single.querySelector('.grid')).not.toHaveClass('sm:grid-cols-2');
    });

    it('시황 글 전체 보기는 허브로 간다', () => {
        renderSection();

        expect(
            screen.getByRole('link', { name: new RegExp(c.viewAll) })
        ).toHaveAttribute('href', '/market/daily');
    });

    it('글이 없는 시장은 반쪽을 빼고 남은 시장만 그린다', () => {
        renderSection({ us: [], kr: FULL.kr });

        expect(
            screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)
        ).toEqual([c.marketKr]);
        expect(screen.queryByText(c.marketUs)).not.toBeInTheDocument();
    });

    it('두 시장 모두 글이 없으면 아무것도 그리지 않는다', () => {
        const { container } = renderSection({ us: [], kr: [] });

        expect(container).toBeEmptyDOMElement();
    });
});
