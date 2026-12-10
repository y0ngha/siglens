import { screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { OptionsAiAnalysisStaleNotice } from '@/widgets/options/OptionsAiAnalysisStaleNotice';

describe('OptionsAiAnalysisStaleNotice', () => {
    it('renders the AI options analysis heading', () => {
        renderWithIntl(<OptionsAiAnalysisStaleNotice />);
        expect(
            screen.getByRole('heading', {
                name: koMessage(
                    'widgets.options.OptionsAiAnalysisStaleNotice.eefb95'
                ),
            })
        ).toBeInTheDocument();
    });

    it('explains that stale OI data blocks the analysis', () => {
        renderWithIntl(<OptionsAiAnalysisStaleNotice />);
        expect(
            screen.getByText(
                koMessage('widgets.options.OptionsAiAnalysisStaleNotice.1e523c')
            )
        ).toBeInTheDocument();
        expect(screen.getByText(/맥스페인, 풋\/콜 비율/)).toBeInTheDocument();
        expect(
            screen.getByText(/한국 시간 저녁 8시\(20:00\) 이후/)
        ).toBeInTheDocument();
    });

    it('wraps the notice in a labelled <section> landmark matching the sibling stale/ready region', () => {
        renderWithIntl(<OptionsAiAnalysisStaleNotice />);
        const heading = screen.getByRole('heading', {
            name: koMessage(
                'widgets.options.OptionsAiAnalysisStaleNotice.eefb95'
            ),
        });
        const section = heading.closest('section');
        expect(section).not.toBeNull();
        expect(section).toHaveAttribute(
            'aria-labelledby',
            'options-ai-analysis-heading'
        );
        expect(heading).toHaveAttribute('id', 'options-ai-analysis-heading');
    });
});
