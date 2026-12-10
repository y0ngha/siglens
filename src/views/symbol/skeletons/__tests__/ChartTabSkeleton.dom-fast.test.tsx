import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { ChartTabSkeleton } from '@/views/symbol/skeletons/ChartTabSkeleton';

describe('ChartTabSkeleton', () => {
    it('renders a loading message', () => {
        render(<ChartTabSkeleton />);

        expect(
            screen.getByText(koMessage('app.symbol.loading.486c8b'))
        ).toBeInTheDocument();
    });
});
