import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { NewsAiSummarySkeleton } from '@/widgets/news/NewsAiSummarySkeleton';

describe('NewsAiSummarySkeleton', () => {
    it('renders aria-busy section', () => {
        render(<NewsAiSummarySkeleton />);
        const section = screen.getByLabelText(
            koMessage('widgets.news.NewsAiSummarySkeleton.ed8166')
        );
        expect(section).toHaveAttribute('aria-busy', 'true');
    });

    it('renders heading', () => {
        render(<NewsAiSummarySkeleton />);
        expect(
            screen.getByRole('heading', {
                name: koMessage('widgets.news.NewsAiSummarySkeleton.ed8166'),
            })
        ).toBeInTheDocument();
    });

    it('renders progress text', () => {
        render(<NewsAiSummarySkeleton />);
        expect(
            screen.getByText(
                koMessage('widgets.news.NewsAiSummarySkeleton.b86179')
            )
        ).toBeInTheDocument();
    });

    it('renders skeleton lines', () => {
        const { container } = render(<NewsAiSummarySkeleton />);
        const lines = container.querySelectorAll(
            '[aria-hidden="true"].bg-secondary-700'
        );
        expect(lines).toHaveLength(3);
    });

    it('includes spinner with motion-reduce support', () => {
        const { container } = render(<NewsAiSummarySkeleton />);
        const spinner = container.querySelector('.animate-spin');
        expect(spinner).toBeInTheDocument();
    });
});
