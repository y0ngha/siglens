import { render, screen } from '@testing-library/react';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { koMessage } from '@/shared/test-utils/koMessage';
import { BacktestNextSteps } from '../../BacktestNextSteps';

vi.mock('@/shared/ui/LocaleLink', () => ({
    LocaleLink: ({
        href,
        children,
        className,
    }: {
        href: string;
        children: React.ReactNode;
        className?: string;
    }) => (
        <a href={href} className={className}>
            {children}
        </a>
    ),
}));

describe('BacktestNextSteps', () => {
    it('makes stock search the one filled action and the methodology a text link', () => {
        render(<BacktestNextSteps />);
        const region = screen.getByRole('region', {
            name: koMessage('widgets.backtesting.nextSteps.heading'),
        });
        expect(region).toBeInTheDocument();
        expect(
            screen.getByRole('button', {
                name: koMessage('widgets.backtesting.nextSteps.search'),
            })
        ).toHaveClass(...BUTTON_PRIMARY.split(' '));
        expect(
            screen.getByRole('link', {
                name: koMessage('widgets.backtesting.nextSteps.methodology'),
            })
        ).toHaveAttribute('href', '/methodology');
    });
});
