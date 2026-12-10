vi.mock('next/link', () => ({
    default: ({
        children,
        href,
    }: {
        children: React.ReactNode;
        href: string;
    }) => <a href={href}>{children}</a>,
}));

import { render, screen, fireEvent } from '@testing-library/react';
import LoginError from '@/app/[locale]/login/error';
import { koMessage } from '@/shared/test-utils/koMessage';

describe('LoginError page', () => {
    it('renders the error heading', () => {
        render(
            <LoginError
                error={Object.assign(new Error('test'), { digest: 'abc' })}
                reset={vi.fn()}
            />
        );

        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
            koMessage('app.login.error.ff2e32')
        );
    });

    it('announces the error message via a single role="alert" region', () => {
        render(
            <LoginError
                error={Object.assign(new Error('test'), { digest: 'abc' })}
                reset={vi.fn()}
            />
        );

        expect(screen.getByRole('alert')).toHaveTextContent(
            koMessage('app.login.error.ff2e32')
        );
    });

    it('renders a retry button that calls reset', () => {
        const mockReset = vi.fn();
        render(
            <LoginError
                error={Object.assign(new Error('test'), { digest: 'abc' })}
                reset={mockReset}
            />
        );

        const retryButton = screen.getByRole('button', {
            name: koMessage('app.login.error.0c767c'),
        });
        fireEvent.click(retryButton);

        expect(mockReset).toHaveBeenCalledTimes(1);
    });

    it('renders a link to the home page', () => {
        render(
            <LoginError
                error={Object.assign(new Error('test'), { digest: 'abc' })}
                reset={vi.fn()}
            />
        );

        const homeLink = screen.getByRole('link', { name: '홈으로' });
        expect(homeLink).toHaveAttribute('href', '/');
    });
});
