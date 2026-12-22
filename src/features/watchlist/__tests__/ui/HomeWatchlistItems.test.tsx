const viewport = vi.hoisted(() => ({ useIsBelowLg: vi.fn() }));
vi.mock('@/features/watchlist/hooks/useIsBelowLg', () => viewport);
const quote = vi.hoisted(() => ({ useWatchlistQuote: vi.fn() }));
vi.mock('@/features/watchlist/hooks/useWatchlistQuote', () => quote);
const trends = vi.hoisted(() => ({ useWatchlistTrends: vi.fn() }));
vi.mock('@/features/watchlist/hooks/useWatchlistTrends', () => trends);

import { render, screen } from '@testing-library/react';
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

    it.each([
        ['현재가 아래에 있으면 흐름을', 95, '강세'],
        ['현재가 위에 있으면 거리를', 110, '저항선까지 10.0%'],
        ['바로 위에 있으면 0으로 줄이지 않고', 100.02, '저항선까지 <0.1%'],
        ['가려졌으면 흐름을', null, '강세'],
    ])('저항선이 %s 보인다', (_case, resistance, text) => {
        viewport.useIsBelowLg.mockReturnValue(true);
        quote.useWatchlistQuote.mockReturnValue({
            quote: { price: 100, changePct: 1, trend: [1, 2] },
            isSettled: true,
        });
        trends.useWatchlistTrends.mockReturnValue({
            AAPL: { trend: 'bullish', support: 90, resistance },
        });
        render(
            <HomeWatchlistItems
                tab="watchlist"
                rows={ROWS}
                moreHref="/watchlist"
            />
        );
        expect(screen.getByRole('link', { name: /애플/ })).toHaveTextContent(
            text
        );
    });
});
