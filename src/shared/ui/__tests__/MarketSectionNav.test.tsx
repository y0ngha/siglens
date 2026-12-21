import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { koMessage } from '@/shared/test-utils/koMessage';
import { MarketSectionNav } from '../MarketSectionNav';

const ITEMS_NAV = koMessage('shared.ui.MarketSectionNav.label');
const REGION_NAV = koMessage('shared.ui.MarketSectionNav.regionLabel');

function itemsNav() {
    return screen.getByRole('navigation', { name: ITEMS_NAV });
}

function regionNav() {
    return screen.getByRole('navigation', { name: REGION_NAV });
}

function enableKrIssues() {
    vi.stubEnv('MARKET_ISSUES_ENABLED', 'true');
    vi.stubEnv('MARKET_ISSUES_KR_ENABLED', 'true');
}

describe('MarketSectionNav', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('미국 줄은 일곱 항목을 그리고 지금 화면만 링크가 아닌 aria-current 글자다', () => {
        render(
            <MarketSectionNav
                item="summary"
                region="us"
                currentPath="/market"
            />
        );

        const nav = itemsNav();
        expect([...nav.children].map(el => el.textContent)).toEqual([
            '요약',
            '시황',
            '주요 이슈',
            '뉴스',
            '경제',
            '공포 탐욕',
            '시장 기대',
        ]);
        const current = within(nav).getByText('요약');
        expect(current.tagName).toBe('SPAN');
        expect(current).toHaveAttribute('aria-current', 'page');
        expect(within(nav).getByRole('link', { name: '시황' })).toHaveAttribute(
            'href',
            '/market/daily/us'
        );
        expect(
            within(nav).getByRole('link', { name: '시장 기대' })
        ).toHaveAttribute('href', '/market/expectations');
    });

    it('코인 줄에는 뉴스와 공포 탐욕만 있다', () => {
        render(
            <MarketSectionNav
                item="fear-greed"
                region="crypto"
                currentPath="/fear-greed/crypto"
            />
        );

        expect([...itemsNav().children].map(el => el.textContent)).toEqual([
            '뉴스',
            '공포 탐욕',
        ]);
        expect(
            within(itemsNav()).getByRole('link', { name: '뉴스' })
        ).toHaveAttribute('href', '/news/crypto');
    });

    it('한국 주요 이슈가 꺼져 있으면 한국 줄에 주요 이슈가 없고, 켜져 있으면 /market/issues/kr로 간다', () => {
        const { unmount } = render(
            <MarketSectionNav
                item="summary"
                region="kr"
                currentPath="/market/kr"
            />
        );
        expect(
            within(itemsNav()).queryByRole('link', { name: '주요 이슈' })
        ).toBeNull();
        unmount();

        enableKrIssues();
        render(
            <MarketSectionNav
                item="summary"
                region="kr"
                currentPath="/market/kr"
            />
        );
        expect(
            within(itemsNav()).getByRole('link', { name: '주요 이슈' })
        ).toHaveAttribute('href', '/market/issues/kr');
    });

    it('지역 전환은 같은 항목으로 가고, 그 지역에 없으면 그 지역의 첫 항목으로 간다', () => {
        render(
            <MarketSectionNav
                item="expectations"
                region="us"
                currentPath="/market/expectations"
            />
        );

        const nav = regionNav();
        expect(within(nav).getByText('미국')).toHaveAttribute(
            'aria-current',
            'page'
        );
        expect(within(nav).getByRole('link', { name: '한국' })).toHaveAttribute(
            'href',
            '/market/kr'
        );
        expect(within(nav).getByRole('link', { name: '코인' })).toHaveAttribute(
            'href',
            '/news/crypto'
        );
    });

    it('지역 전환은 지금 항목을 따라간다', () => {
        render(
            <MarketSectionNav
                item="fear-greed"
                region="kr"
                currentPath="/fear-greed/kr"
            />
        );

        const nav = regionNav();
        expect(within(nav).getByRole('link', { name: '미국' })).toHaveAttribute(
            'href',
            '/fear-greed'
        );
        expect(within(nav).getByRole('link', { name: '코인' })).toHaveAttribute(
            'href',
            '/fear-greed/crypto'
        );
    });

    /**
     * `/news/stock`은 미국 뉴스 항목 안의 하위 화면이다. 뉴스 항목을 현재 화면으로 표기하면 다른 주소에 `aria-current`가 붙고
     * 미국 뉴스 허브로 가는 링크가 사라진다. 링크로 남기되 켜진 모양으로 그린다.
     */
    it('항목 안의 하위 화면에서는 그 항목과 지역이 켜진 링크로 남는다', () => {
        render(
            <MarketSectionNav
                item="news"
                region="us"
                currentPath="/news/stock"
            />
        );

        const news = within(itemsNav()).getByRole('link', { name: '뉴스' });
        expect(news).toHaveAttribute('href', '/news/us');
        expect(news).toHaveClass('bg-secondary-700/60', 'text-secondary-100');
        const us = within(regionNav()).getByRole('link', { name: '미국' });
        expect(us).toHaveAttribute('href', '/news/us');
        expect(us).toHaveClass('bg-secondary-700/60');
        expect(
            document.querySelector('[aria-current="page"]')
        ).not.toBeInTheDocument();
    });

    it('지역이 없는 화면(/news)은 미국 줄에 뉴스를 켜고, 지역 전환은 켜진 지역 없이 세 지역 뉴스로 간다', () => {
        render(<MarketSectionNav item="news" currentPath="/news" />);

        expect(
            within(itemsNav()).getByRole('link', { name: '뉴스' })
        ).toHaveClass('bg-secondary-700/60');
        const nav = regionNav();
        expect(
            [...nav.querySelectorAll('a')].map(a => a.getAttribute('href'))
        ).toEqual(['/news/us', '/news/kr', '/news/crypto']);
        for (const link of nav.querySelectorAll('a')) {
            expect(link).toHaveClass('text-secondary-400');
        }
    });

    it('항목 줄은 줄바꿈 없이 옆으로 밀린다', () => {
        render(
            <MarketSectionNav
                item="summary"
                region="us"
                currentPath="/market"
            />
        );

        expect(itemsNav()).toHaveClass('overflow-x-auto', 'flex-nowrap');
        expect(itemsNav()).not.toHaveClass('flex-wrap');
    });
});
