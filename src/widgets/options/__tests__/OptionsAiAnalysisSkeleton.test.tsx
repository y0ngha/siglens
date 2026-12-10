import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { OptionsAiAnalysisSkeleton } from '@/widgets/options/OptionsAiAnalysisSkeleton';

vi.mock('@/shared/lib/cn', () => ({
    cn: (...args: unknown[]) => args.filter(Boolean).join(' '),
}));

describe('OptionsAiAnalysisSkeleton', () => {
    it('renders aria-busy section', () => {
        render(<OptionsAiAnalysisSkeleton />);
        const section = screen.getByLabelText(
            koMessage('widgets.options.OptionsAiAnalysisSkeleton.673e73')
        );
        expect(section).toHaveAttribute('aria-busy', 'true');
    });

    it('renders spinner and status text', () => {
        render(<OptionsAiAnalysisSkeleton />);
        expect(
            screen.getByText(
                koMessage('widgets.options.OptionsAiAnalysisSkeleton.a88633')
            )
        ).toBeInTheDocument();
    });

    it('renders skeleton lines', () => {
        const { container } = render(<OptionsAiAnalysisSkeleton />);
        const lines = container.querySelectorAll('.animate-pulse');
        expect(lines.length).toBe(5);
    });
});
