vi.mock('@/app/[locale]/reset-password/ResetPasswordContent', () => ({
    ResetPasswordContent: () => <div data-testid="reset-password-content" />,
}));
vi.mock('@/shared/ui/auth/AuthCardShell', () => ({
    AuthCardShell: ({
        title,
        subtitle,
        children,
        footer,
    }: {
        title: string;
        subtitle: string;
        children: React.ReactNode;
        footer?: React.ReactNode;
    }) => (
        <div>
            <h1>{title}</h1>
            <p>{subtitle}</p>
            {children}
            {footer}
        </div>
    ),
}));
vi.mock('@/shared/ui/auth/AuthFormSkeleton', () => ({
    AuthFormSkeleton: ({ rows }: { rows?: number }) => (
        <div data-testid="skeleton" data-rows={rows} />
    ),
}));
vi.mock('@/shared/lib/seo', () => ({
    SITE_URL: 'https://siglens.io',
}));
vi.mock('next/link', () => ({
    default: ({
        href,
        children,
    }: {
        href: string;
        children: React.ReactNode;
    }) => <a href={href}>{children}</a>,
}));

import { render, screen } from '@testing-library/react';
import ResetPasswordPage from '@/app/[locale]/reset-password/page';
import { koMessage } from '@/shared/test-utils/koMessage';

describe('ResetPasswordPage render', () => {
    it('renders the page shell with title and subtitle', async () => {
        render(
            await ResetPasswordPage({
                params: Promise.resolve({ locale: 'ko' }),
            })
        );
        expect(
            screen.getByRole('heading', {
                name: koMessage('app.reset-password.page.921c49'),
            })
        ).toBeInTheDocument();
        expect(
            screen.getByText(koMessage('app.reset-password.page.e10323'))
        ).toBeInTheDocument();
    });

    it('renders the ResetPasswordContent within a Suspense boundary', async () => {
        render(
            await ResetPasswordPage({
                params: Promise.resolve({ locale: 'ko' }),
            })
        );
        expect(
            screen.getByTestId('reset-password-content')
        ).toBeInTheDocument();
    });

    // "재설정 링크 다시 받기"는 링크 상태에 따라 모양이 달라 `ResetPasswordContent`가 그린다
    // (`ResetPasswordContent.test.tsx`). 페이지 바닥글에는 두지 않는다.
    it('does not render a page-level footer link', async () => {
        render(
            await ResetPasswordPage({
                params: Promise.resolve({ locale: 'ko' }),
            })
        );
        expect(screen.queryByRole('link')).toBeNull();
    });
});
