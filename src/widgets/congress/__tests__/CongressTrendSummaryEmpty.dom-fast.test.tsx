import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { CongressTrendSummaryEmpty } from '../CongressTrendSummaryEmpty';

describe('CongressTrendSummaryEmpty', () => {
    it('renders the same heading as the loaded/error states so the section title stays stable', () => {
        render(<CongressTrendSummaryEmpty />);

        expect(
            screen.getByRole('heading', {
                name: koMessage(
                    'widgets.congress.CongressTrendSummaryEmpty.bbb041'
                ),
            })
        ).toBeInTheDocument();
    });

    it('explains that zero trades is a policy skip, not an error', () => {
        render(<CongressTrendSummaryEmpty />);

        expect(
            screen.getByText(
                koMessage('widgets.congress.CongressTrendSummaryEmpty.34ec4b')
            )
        ).toBeInTheDocument();
    });

    it('labels the section via aria-labelledby pointing at its own heading id', () => {
        render(<CongressTrendSummaryEmpty />);

        const section = screen.getByRole('region', {
            name: koMessage(
                'widgets.congress.CongressTrendSummaryEmpty.bbb041'
            ),
        });
        expect(section).toHaveAttribute(
            'aria-labelledby',
            'congress-trend-summary-empty-heading'
        );
    });
});
