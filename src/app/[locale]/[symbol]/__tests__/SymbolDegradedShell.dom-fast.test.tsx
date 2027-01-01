import { render, screen } from '@testing-library/react';
import { SymbolDegradedShell } from '@/app/[locale]/[symbol]/SymbolDegradedShell';
import {
    SymbolBottomAdProvider,
    useSymbolBottomAdSuppressed,
} from '@/features/ad-slot/model/SymbolBottomAdContext';
import { koMessage } from '@/shared/test-utils/koMessage';

describe('SymbolDegradedShell', () => {
    beforeEach(() => {
        render(
            <SymbolDegradedShell
                isFund={false}
                heading="AAPL Financials"
                noticeTitle="Temporarily unavailable"
                noticeBody="Try again shortly."
                symbol="AAPL"
                current="financials"
                marketProfile="us-equity"
            >
                <p>snapshot prose</p>
            </SymbolDegradedShell>
        );
    });

    it('keeps exactly one h1 with the heading', () => {
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
            'AAPL Financials'
        );
    });

    it('renders the prose slot before the notice', () => {
        const prose = screen.getByText('snapshot prose');
        const notice = screen.getByText('Temporarily unavailable');
        expect(
            prose.compareDocumentPosition(notice) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
        expect(screen.getByText('Try again shortly.')).toBeInTheDocument();
    });

    it('renders the cross links', () => {
        expect(
            screen.getByRole('region', {
                name: koMessage('shared.ui.CrossLinkCards.next'),
            })
        ).toBeInTheDocument();
    });
});

describe('SymbolDegradedShell — shared bottom ad', () => {
    function AdProbe() {
        return (
            <p data-testid="bottom-ad">
                {useSymbolBottomAdSuppressed() ? 'suppressed' : 'open'}
            </p>
        );
    }

    // 장애 안내 화면은 내용이 없어 AdSense가 광고를 금지한다.
    it('suppresses the layout bottom ad', () => {
        render(
            <SymbolBottomAdProvider>
                <SymbolDegradedShell
                    isFund={false}
                    heading="AAPL Financials"
                    noticeTitle="Temporarily unavailable"
                    noticeBody="Try again shortly."
                    symbol="AAPL"
                    current="financials"
                    marketProfile="us-equity"
                >
                    {null}
                </SymbolDegradedShell>
                <AdProbe />
            </SymbolBottomAdProvider>
        );
        expect(screen.getByTestId('bottom-ad')).toHaveTextContent('suppressed');
    });
});
