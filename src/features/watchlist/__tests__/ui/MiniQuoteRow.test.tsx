const quote = vi.hoisted(() => ({ useWatchlistQuote: vi.fn() }));
vi.mock('@/features/watchlist/hooks/useWatchlistQuote', () => quote);

import { render, screen } from '@testing-library/react';
import { MiniQuote, MiniQuoteRow } from '@/features/watchlist/ui/MiniQuoteRow';
import { koMessage } from '@/shared/test-utils/koMessage';

describe('MiniQuote', () => {
    it('요청 전·중에는 자리표시자만 그린다', () => {
        quote.useWatchlistQuote.mockReturnValue({
            quote: null,
            isSettled: false,
        });
        const { container } = render(
            <MiniQuote symbol="AAPL" enabled={false} />
        );
        expect(container.firstElementChild).toHaveAttribute(
            'aria-hidden',
            'true'
        );
        expect(quote.useWatchlistQuote).toHaveBeenCalledWith('AAPL', false);
    });

    it('끝났는데 시세가 없으면 "시세 없음"', () => {
        quote.useWatchlistQuote.mockReturnValue({
            quote: null,
            isSettled: true,
        });
        render(<MiniQuote symbol="AAPL" enabled />);
        expect(
            screen.getByText(
                koMessage('features.watchlist.section.quoteUnavailable')
            )
        ).toBeInTheDocument();
    });

    it('시세가 있으면 가격과 부호 붙은 등락률', () => {
        quote.useWatchlistQuote.mockReturnValue({
            quote: { price: 150.25, changePct: -1.5, trend: [151, 150.25] },
            isSettled: true,
        });
        render(<MiniQuote symbol="AAPL" enabled />);
        expect(screen.getByText(/150\.25/)).toBeInTheDocument();
        expect(screen.getByText('-1.5%')).toBeInTheDocument();
    });
});

describe('MiniQuoteRow', () => {
    it('행 전체가 종목 링크이고 누르면 onNavigate를 부른다', () => {
        quote.useWatchlistQuote.mockReturnValue({
            quote: null,
            isSettled: true,
        });
        const onNavigate = vi.fn();
        render(
            <ul>
                <MiniQuoteRow
                    item={{ symbol: 'AAPL', name: '애플' }}
                    quotesEnabled
                    onNavigate={onNavigate}
                />
            </ul>
        );
        const link = screen.getByRole('link', { name: /애플/ });
        expect(link).toHaveAttribute('href', '/AAPL');
        link.click();
        expect(onNavigate).toHaveBeenCalledTimes(1);
    });

    it('흐름 단어를 넘기면 심볼 줄에 붙이고, 없으면 심볼만 둔다', () => {
        quote.useWatchlistQuote.mockReturnValue({
            quote: null,
            isSettled: true,
        });
        const { rerender } = render(
            <ul>
                <MiniQuoteRow
                    item={{ symbol: 'AAPL', name: '애플' }}
                    quotesEnabled
                    trendLabel="흐름 단어"
                />
            </ul>
        );
        const symbolLine = screen.getByText('AAPL').parentElement;
        expect(symbolLine).toHaveTextContent('AAPL흐름 단어');

        rerender(
            <ul>
                <MiniQuoteRow
                    item={{ symbol: 'AAPL', name: '애플' }}
                    quotesEnabled
                />
            </ul>
        );
        expect(screen.queryByText('흐름 단어')).toBeNull();
        expect(screen.getByText('AAPL')).toBeInTheDocument();
        // 흐름이 없으면 빈 자리 요소도 두지 않는다.
        expect(screen.getByText('AAPL').parentElement?.children).toHaveLength(
            1
        );
    });
});
