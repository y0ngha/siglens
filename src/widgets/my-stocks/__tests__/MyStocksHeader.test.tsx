import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { MyStocksHeader } from '../MyStocksHeader';

const TITLE = koMessage('widgets.my-stocks.title');
const WATCHLIST = koMessage('widgets.my-stocks.tabWatchlist');
const HOLDINGS = koMessage('widgets.my-stocks.tabHoldings');
const TABS = koMessage('widgets.my-stocks.tabsLabel');

describe('MyStocksHeader', () => {
    it.each(['watchlist', 'holdings'] as const)(
        '%s 탭에서도 제목은 같은 "내 종목" h1이다',
        current => {
            render(<MyStocksHeader current={current} subtitle="안내" />);

            expect(
                screen.getByRole('heading', { level: 1, name: TITLE })
            ).toBeInTheDocument();
        }
    );

    it('관심 탭: 관심은 현재 화면 글자, 보유는 /portfolio 링크다', () => {
        render(<MyStocksHeader current="watchlist" subtitle="안내" />);

        const tabs = screen.getByRole('navigation', { name: TABS });
        expect(screen.getByText(WATCHLIST)).toHaveAttribute(
            'aria-current',
            'page'
        );
        expect(screen.queryByRole('link', { name: WATCHLIST })).toBeNull();
        const holdings = screen.getByRole('link', { name: HOLDINGS });
        expect(tabs).toContainElement(holdings);
        expect(holdings).toHaveAttribute('href', '/portfolio');
    });

    it('보유 탭: 보유는 현재 화면 글자, 관심은 /watchlist 링크다', () => {
        render(<MyStocksHeader current="holdings" subtitle="안내" />);

        expect(screen.getByText(HOLDINGS)).toHaveAttribute(
            'aria-current',
            'page'
        );
        expect(screen.getByRole('link', { name: WATCHLIST })).toHaveAttribute(
            'href',
            '/watchlist'
        );
    });

    it('탭은 관심, 보유 순서이고 안내 문구는 탭 아래 한 줄이다', () => {
        render(<MyStocksHeader current="watchlist" subtitle="탭 안내" />);

        const tabs = screen.getByRole('navigation', { name: TABS });
        expect([...tabs.children].map(el => el.textContent)).toEqual([
            WATCHLIST,
            HOLDINGS,
        ]);
        const subtitle = screen.getByText('탭 안내');
        expect(
            tabs.compareDocumentPosition(subtitle) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
    });
});
