// 관심종목 ★는 React Query(`useWatchlist`)를 쓴다 — 이 테스트의 관심사가 아니라 비운다.
vi.mock('@/features/watchlist/ui/WatchlistQuickButton', () => ({
    WatchlistQuickButton: () => null,
}));

vi.mock('next/link', () => ({
    default: ({
        href,
        children,
        ...rest
    }: {
        href: string;
        children: React.ReactNode;
        [key: string]: unknown;
    }) => (
        <span data-href={href} role="link" {...rest}>
            {children}
        </span>
    ),
}));
vi.mock('next/image', () => ({
    default: (props: Record<string, unknown>) => (
        <span
            role="img"
            aria-label={props.alt as string}
            data-src={props.src as string}
            data-priority={String(props.priority ?? false)}
            data-preload={String(props.preload ?? false)}
            data-loading={props.loading as string | undefined}
        />
    ),
}));
vi.mock('../HeaderNav', () => ({
    HeaderNav: () => <nav data-testid="header-nav" />,
}));
vi.mock('../HeaderUserMenu', () => ({
    HeaderUserMenu: () => <div data-testid="user-menu" />,
}));
// Header는 이제 `HeaderSearch`(모바일 트리거 + 데스크톱 인라인 자동완성 + `ml-auto`
// 폭 계약)를 렌더한다. 이 테스트의 관심사는 헤더의 조립이지 검색 내부가 아니므로
// 같은 testid로 대체한다.
vi.mock('@/features/ticker-search/ui/HeaderSearch', () => ({
    HeaderSearch: () => <div data-testid="ticker-search" />,
}));

import { act, render, screen } from '@testing-library/react';
import React from 'react';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import { CHROME_SLIDE_MS } from '@/shared/hooks/useInertWhenHidden';
import { LocaleProvider } from '@/shared/i18n/LocaleContext';
import { koMessage } from '@/shared/test-utils/koMessage';
import { Header } from '../Header';

describe('Header', () => {
    it('renders the site logo and name', () => {
        render(<Header currentUser={null} />);

        expect(
            screen.getByLabelText(koMessage('widgets.layout.Header.1ebe53'))
        ).toBeInTheDocument();
    });

    /**
     * 24px 로고는 LCP 요소가 아니다. `priority`/`preload`를 걸면 모든 페이지 `<head>`에
     * 고우선 preload가 박혀 실제 LCP 후보와 대역을 다툰다.
     */
    it('logo image is not preloaded at high priority but loads eagerly', () => {
        render(<Header currentUser={null} />);

        const logo = screen.getByLabelText(
            koMessage('widgets.layout.Header.1ebe53')
        );
        expect(logo).toHaveAttribute('data-priority', 'false');
        expect(logo).toHaveAttribute('data-preload', 'false');
        expect(logo).toHaveAttribute('data-loading', 'eager');
    });

    /** 본문과는 1px 선 대신 옅은 빛·그늘로 나눈다(`.surface-bar`, globals.css) — 메인·ai 호스트 공통. */
    it('하단 선 대신 surface-bar로 본문과 나눈다', () => {
        render(<Header currentUser={null} />);
        const header = screen.getByRole('banner');
        expect(header).toHaveClass('surface-bar');
        expect(header).not.toHaveClass('border-b');
    });

    it('renders the home link', () => {
        render(<Header currentUser={null} />);

        const homeLink = screen.getByLabelText(/SIGLENS 홈/);
        expect(homeLink).toHaveAttribute('data-href', '/');
    });

    it('renders ticker search and user menu', () => {
        render(<Header currentUser={null} />);

        expect(screen.getByTestId('ticker-search')).toBeInTheDocument();
        expect(screen.getByTestId('user-menu')).toBeInTheDocument();
    });

    /** 인증 영역 폭은 `globals.css`의 `[data-header-auth-slot]`이 첫 페인트 전부터 잡는다. */
    it('wraps the user menu in the auth slot that reserves its width', () => {
        render(<Header currentUser={null} />);

        const slot = screen.getByTestId('user-menu').parentElement;
        expect(slot).toHaveAttribute('data-header-auth-slot');
        expect(slot?.children).toHaveLength(1);
    });

    it('renders as a banner landmark', () => {
        render(<Header currentUser={null} />);

        expect(screen.getByRole('banner')).toBeInTheDocument();
    });

    // `inert` waits for the slide-out to finish (`HeaderShell`), so a tap on the
    // still-visible header while it leaves is not swallowed.
    it('turns inert once hiddenOnMobile has slid it out, and is interactive otherwise', () => {
        vi.useFakeTimers();
        try {
            const { rerender } = render(<Header currentUser={null} />);
            expect(screen.getByRole('banner')).not.toHaveAttribute('inert');

            rerender(<Header currentUser={null} hiddenOnMobile />);
            act(() => {
                vi.advanceTimersByTime(CHROME_SLIDE_MS);
            });
            expect(screen.getByRole('banner')).toHaveAttribute('inert');
        } finally {
            vi.useRealTimers();
        }
    });

    it('forwards authNext to the mobile drawer auth CTA login href', () => {
        // HeaderUserMenu is stubbed above, so the SSO handoff pass-through is
        // observed via HeaderMobileMenu (not mocked in this file) instead.
        render(
            <Header
                currentUser={null}
                authNext="/api/auth/handoff?to=ai&next=%2F"
            />
        );

        // `next/link` is mocked above to a `<span data-href>` (not a real `href`
        // attribute) — mirrors the pattern the other assertions in this file use.
        const loginLink = screen
            .getAllByRole('link', { hidden: true })
            .find(l =>
                (l.getAttribute('data-href') ?? '').startsWith('/login?next=')
            );
        expect(loginLink).toHaveAttribute(
            'data-href',
            '/login?next=%2Fapi%2Fauth%2Fhandoff%3Fto%3Dai%26next%3D%252F'
        );
    });

    describe('SIGLENS AI logo lockup', () => {
        it('main host: the AI wordmark next to the logo links to the AI product; the logo goes home', () => {
            render(<Header currentUser={null} />);
            const ai = screen.getByRole('link', { name: 'SIGLENS AI Beta' });
            expect(ai).toHaveTextContent(/^AI Beta$/);
            expect(ai).toHaveAttribute('href', `${AI_SITE_URL}/`);
            expect(ai).not.toHaveAttribute('aria-current');
            const logo = screen.getByTitle('홈으로');
            expect(
                logo.getAttribute('data-href') ?? logo.getAttribute('href')
            ).toBe('/');
            expect(logo).toHaveAttribute('aria-label', 'SIGLENS 홈');
            // No duplicate entry in the desktop nav: the lockup is the entry point.
            expect(
                screen.getAllByRole('link', { name: 'SIGLENS AI Beta' })
            ).toHaveLength(1);
        });

        it('ai host: the AI wordmark is the current page and the logo goes back to siglens.io', () => {
            render(
                <LocaleProvider locale="ko" hrefBase="https://siglens.io">
                    <Header currentUser={null} />
                </LocaleProvider>
            );
            expect(
                screen.getByRole('link', { name: 'SIGLENS AI Beta' })
            ).toHaveAttribute('aria-current', 'page');
            const logo = screen.getByTitle('홈으로');
            expect(
                logo.getAttribute('data-href') ?? logo.getAttribute('href')
            ).toBe('https://siglens.io/');
            expect(logo).toHaveAttribute('aria-label', 'SIGLENS 홈');
            expect(screen.getByText('SIGLENS').className).toMatch(/\binline\b/);
        });
    });
});
