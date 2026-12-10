import { render, screen } from '@testing-library/react';
import { catalogMessage } from '@/shared/test-utils/koMessage';
import { OpenInterestLegend } from '@/widgets/options/ui/oi-chart/OpenInterestLegend';

describe('OpenInterestLegend', () => {
    it('lists call, put, Max Pain and current price when Max Pain is shown', () => {
        render(<OpenInterestLegend showMaxPain />);
        expect(screen.getByText(/Call OI/)).toBeInTheDocument();
        expect(screen.getByText(/Put OI/)).toBeInTheDocument();
        expect(
            screen.getByText(
                catalogMessage(
                    'en',
                    'widgets.options.OptionsMetricsRow.maxPain'
                )
            )
        ).toBeInTheDocument();
        expect(screen.getByText('현재가')).toBeInTheDocument();
    });

    it('drops the Max Pain entry when it is not shown', () => {
        render(<OpenInterestLegend showMaxPain={false} />);
        expect(
            screen.queryByText(
                catalogMessage(
                    'en',
                    'widgets.options.OptionsMetricsRow.maxPain'
                )
            )
        ).not.toBeInTheDocument();
        expect(screen.getByText('현재가')).toBeInTheDocument();
    });
});
