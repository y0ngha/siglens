import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { FinancialsAiSummarySkeleton } from '../FinancialsAiSummarySkeleton';

describe('FinancialsAiSummarySkeleton', () => {
    it('renders the heading', () => {
        render(<FinancialsAiSummarySkeleton />);

        expect(
            screen.getByRole('heading', {
                name: koMessage(
                    'widgets.financials.FinancialsAiSummarySkeleton.26f860'
                ),
            })
        ).toBeInTheDocument();
    });

    it('sets aria-busy on the section', () => {
        render(<FinancialsAiSummarySkeleton />);

        const section = screen.getByRole('region', {
            name: koMessage(
                'widgets.financials.FinancialsAiSummarySkeleton.26f860'
            ),
        });
        expect(section).toHaveAttribute('aria-busy', 'true');
    });

    it('renders a loading progress message', () => {
        render(<FinancialsAiSummarySkeleton />);

        expect(
            screen.getByText(
                koMessage(
                    'widgets.financials.FinancialsAiSummarySkeleton.66140d'
                )
            )
        ).toBeInTheDocument();
    });

    it('reserves layout height with three pulsing placeholder lines (prevents CLS)', () => {
        const { container } = render(<FinancialsAiSummarySkeleton />);

        const skeletonLines = container.querySelectorAll(
            '.animate-pulse.rounded'
        );
        expect(skeletonLines.length).toBeGreaterThanOrEqual(3);
    });

    it('namespaces its aria ids so it does not collide with sibling AI summary widgets on the same page', () => {
        const { container } = render(<FinancialsAiSummarySkeleton />);

        expect(
            container.querySelector('#financials-ai-summary-loading-heading')
        ).not.toBeNull();
    });
});
