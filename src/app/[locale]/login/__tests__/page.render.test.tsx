vi.mock('next/navigation', () => ({
    // `AuthCrossLink`가 `next`를 읽어 링크에 이어 붙인다 — 셸 렌더 테스트도
    // 라우터 컨텍스트가 필요하다.
    useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/app/[locale]/login/LoginContent', () => ({
    LoginContent: () => <div data-testid="login-content" />,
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

import { render, screen } from '@testing-library/react';
import LoginPage from '@/app/[locale]/login/page';
import { koMessage } from '@/shared/test-utils/koMessage';

describe('LoginPage render', () => {
    it('renders the page shell with title and subtitle', async () => {
        render(await LoginPage({ params: Promise.resolve({ locale: 'ko' }) }));
        expect(
            screen.getByRole('heading', {
                name: koMessage('app.login.page.9d6e84'),
            })
        ).toBeInTheDocument();
        expect(
            screen.getByText(koMessage('app.login.page.2241cc'))
        ).toBeInTheDocument();
    });

    it('renders the LoginContent within a Suspense boundary', async () => {
        render(await LoginPage({ params: Promise.resolve({ locale: 'ko' }) }));
        expect(screen.getByTestId('login-content')).toBeInTheDocument();
    });

    it('renders the forgot-password link in the footer', async () => {
        render(await LoginPage({ params: Promise.resolve({ locale: 'ko' }) }));
        const link = screen.getByRole('link', {
            name: '비밀번호를 잊으셨나요?',
        });
        expect(link).toHaveAttribute('href', '/forgot-password');
    });

    it('footer cross links use the tap-target class', async () => {
        render(await LoginPage({ params: Promise.resolve({ locale: 'ko' }) }));
        for (const name of ['비밀번호를 잊으셨나요?', '회원가입 →']) {
            expect(screen.getByRole('link', { name })).toHaveClass(
                'tap-target'
            );
        }
    });

    it('renders the signup link in the footer', async () => {
        render(await LoginPage({ params: Promise.resolve({ locale: 'ko' }) }));
        const link = screen.getByRole('link', { name: '회원가입 →' });
        expect(link).toHaveAttribute('href', '/signup');
    });
});
