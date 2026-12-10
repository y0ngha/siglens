import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { ChartSkeleton } from '@/widgets/chart/ChartSkeleton';

describe('ChartSkeleton', () => {
    it('renders the loading text', () => {
        render(<ChartSkeleton />);

        expect(
            screen.getByText(koMessage('widgets.chart.ChartSkeleton.486c8b'))
        ).toBeInTheDocument();
    });
});
