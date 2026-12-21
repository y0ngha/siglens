const viewport = vi.hoisted(() => ({ useIsBelowLg: vi.fn() }));
vi.mock('@/features/watchlist/hooks/useIsBelowLg', () => viewport);
const quote = vi.hoisted(() => ({ useWatchlistQuote: vi.fn() }));
vi.mock('@/features/watchlist/hooks/useWatchlistQuote', () => quote);
const trends = vi.hoisted(() => ({ useWatchlistTrends: vi.fn() }));
vi.mock('@/features/watchlist/hooks/useWatchlistTrends', () => trends);

import { render } from '@testing-library/react';
import { HomeWatchlistItems } from '@/features/watchlist/ui/home/HomeWatchlistItems';

const ROWS = [
    { symbol: 'AAPL', name: '애플' },
    { symbol: 'MSFT', name: '마소' },
];

describe('HomeWatchlistItems', () => {
    beforeEach(() => {
        quote.useWatchlistQuote.mockReturnValue({
            quote: null,
            isSettled: true,
        });
        trends.useWatchlistTrends.mockReturnValue({});
    });

    it('뷰포트를 모르는(하이드레이션) 동안은 흐름을 요청하지 않고 아무것도 그리지 않는다', () => {
        viewport.useIsBelowLg.mockReturnValue(null);
        const { container } = render(
            <HomeWatchlistItems
                tab="watchlist"
                rows={ROWS}
                moreHref="/watchlist"
            />
        );

        expect(container).toBeEmptyDOMElement();
        expect(trends.useWatchlistTrends).toHaveBeenLastCalledWith(
            ['AAPL', 'MSFT'],
            false
        );
    });

    it('뷰포트가 정해지면 흐름을 요청한다', () => {
        viewport.useIsBelowLg.mockReturnValue(true);
        render(
            <HomeWatchlistItems
                tab="watchlist"
                rows={ROWS}
                moreHref="/watchlist"
            />
        );

        expect(trends.useWatchlistTrends).toHaveBeenLastCalledWith(
            ['AAPL', 'MSFT'],
            true
        );
    });
});
