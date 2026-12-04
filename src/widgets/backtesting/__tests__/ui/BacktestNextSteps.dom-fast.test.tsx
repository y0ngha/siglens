import { render, screen } from '@testing-library/react';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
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
            name: '내 종목도 확인해 보세요',
        });
        expect(region).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: '종목 분석 보러 가기' })
        ).toHaveClass(...BUTTON_PRIMARY.split(' '));
        expect(
            screen.getByRole('link', { name: '분석 방법 보기' })
        ).toHaveAttribute('href', '/methodology');
    });
});
