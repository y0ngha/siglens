import { render, screen } from '@testing-library/react';
import type { SignalType } from '@y0ngha/siglens-core';
import { koMessage } from '@/shared/test-utils/koMessage';
import { SignalBadge } from '@/widgets/dashboard/ui/signal/SignalBadge';

describe('SignalBadge', () => {
    it('renders RSI oversold label', () => {
        render(<SignalBadge type={'rsi_oversold' as SignalType} />);
        expect(
            screen.getByText(
                koMessage('shared.enumLabel.signalType.rsi_oversold')
            )
        ).toBeInTheDocument();
    });

    it('renders golden cross label', () => {
        render(<SignalBadge type={'golden_cross' as SignalType} />);
        expect(
            screen.getByText(
                koMessage('widgets.dashboard.signalGuide.goldenCross.term')
            )
        ).toBeInTheDocument();
    });

    it('renders death cross label', () => {
        render(<SignalBadge type={'death_cross' as SignalType} />);
        expect(
            screen.getByText(
                koMessage('widgets.dashboard.signalGuide.deathCross.term')
            )
        ).toBeInTheDocument();
    });

    it('renders the short-term MA cross labels', () => {
        render(<SignalBadge type="short_ma_bullish_cross" />);
        render(<SignalBadge type="short_ma_bearish_cross" />);
        expect(
            screen.getByText(
                koMessage('shared.enumLabel.signalType.short_ma_bullish_cross')
            )
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('shared.enumLabel.signalType.short_ma_bearish_cross')
            )
        ).toBeInTheDocument();
    });

    it('renders MACD bullish cross label', () => {
        render(<SignalBadge type={'macd_bullish_cross' as SignalType} />);
        expect(
            screen.getByText(
                koMessage('shared.enumLabel.signalType.macd_bullish_cross')
            )
        ).toBeInTheDocument();
    });

    it('renders bollinger lower bounce label', () => {
        render(<SignalBadge type={'bollinger_lower_bounce' as SignalType} />);
        expect(
            screen.getByText(
                koMessage('shared.enumLabel.signalType.bollinger_lower_bounce')
            )
        ).toBeInTheDocument();
    });
});
