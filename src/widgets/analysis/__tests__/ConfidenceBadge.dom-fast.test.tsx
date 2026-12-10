import { fireEvent, render, screen } from '@testing-library/react';
import { HIGH_CONFIDENCE_WEIGHT } from '@y0ngha/siglens-core';
import { koMessage } from '@/shared/test-utils/koMessage';
import { ConfidenceBadge } from '@/widgets/analysis/ui/ConfidenceBadge';

describe('ConfidenceBadge', () => {
    it.each([
        [HIGH_CONFIDENCE_WEIGHT, '비중 높은 기법'],
        [HIGH_CONFIDENCE_WEIGHT - 0.01, '비중 보통 기법'],
    ])('weight %s shows "%s"', (confidenceWeight, label) => {
        render(<ConfidenceBadge confidenceWeight={confidenceWeight} />);
        expect(screen.getByText(label)).toBeInTheDocument();
    });

    it('explains the badge as a preset strategy score, not AI detection clarity', () => {
        render(<ConfidenceBadge confidenceWeight={HIGH_CONFIDENCE_WEIGHT} />);
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('shared.ui.InfoTooltip.9b3193'),
            })
        );
        expect(
            screen.getByText(
                koMessage('widgets.analysis.panel.confidenceHighTip1')
            )
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('widgets.analysis.panel.confidenceHighTip2')
            )
        ).toBeInTheDocument();
        expect(screen.queryByText(/패턴/)).not.toBeInTheDocument();
    });

    it('describes the medium badge as a medium preset score', () => {
        render(<ConfidenceBadge confidenceWeight={0.5} />);
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('shared.ui.InfoTooltip.9b3193'),
            })
        );
        expect(
            screen.getByText(
                koMessage('widgets.analysis.panel.confidenceMediumTip1')
            )
        ).toBeInTheDocument();
    });
});
