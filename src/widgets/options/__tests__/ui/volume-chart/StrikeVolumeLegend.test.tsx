import { render, screen } from '@testing-library/react';
import { catalogMessage } from '@/shared/test-utils/koMessage';
import { StrikeVolumeLegend } from '@/widgets/options/ui/volume-chart/StrikeVolumeLegend';

describe('StrikeVolumeLegend', () => {
    it('lists call, put and current price but no Max Pain', () => {
        render(<StrikeVolumeLegend />);
        expect(screen.getByText(/Call Vol/)).toBeInTheDocument();
        expect(screen.getByText(/Put Vol/)).toBeInTheDocument();
        expect(screen.getByText('현재가')).toBeInTheDocument();
        expect(
            screen.queryByText(
                catalogMessage(
                    'en',
                    'widgets.options.OptionsMetricsRow.maxPain'
                )
            )
        ).not.toBeInTheDocument();
    });
});
