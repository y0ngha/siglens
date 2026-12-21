// 관심종목 ★는 React Query(`useWatchlist`)를 쓴다 — 이 테스트의 관심사가 아니라 비운다.
vi.mock('@/features/watchlist/ui/WatchlistQuickButton', () => ({
    WatchlistQuickButton: () => <div data-testid="my-stocks" />,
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
vi.mock('next/navigation', async importOriginal => ({
    ...(await importOriginal<typeof import('next/navigation')>()),
    usePathname: () => '/market',
}));
// 비회원 드로어의 언어 줄(`PreferencesSection` → `useLocaleSwitch`)이 로케일 라우터를 쓴다.
vi.mock('@/shared/i18n/navigation', () => ({
    usePathname: () => '/',
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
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

/**
 * 헤더 줄의 "AI에게 묻기"는 둘이다 — `lg` 이상의 글자 있는 테두리 버튼과 모바일의 아이콘 링크(둘 다 같은
 * 접근 이름). 보이는 글자가 있는 쪽이 데스크톱, 없는 쪽이 아이콘이다.
 */
function askLinks() {
    const links = screen.getAllByRole('link', {
        name: koMessage('widgets.layout.HeaderNav.askAi'),
    });
    expect(links).toHaveLength(2);
    const desktop = links.find(l => l.textContent?.trim() !== '');
    const icon = links.find(l => l.textContent?.trim() === '');
    if (desktop === undefined || icon === undefined) {
        throw new Error('desktop/icon AI links not found');
    }
    return { desktop, icon };
}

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

    /**
     * 순서: 로고, 검색, 그리고 오른쪽 묶음(내비, AI에게 묻기, 내 종목, 계정, 햄버거). `ml-auto`는 오른쪽 묶음이 가진다 —
     * 홈에서 검색을 통째로 숨겨도 묶음이 로고 쪽으로 무너지지 않는다.
     */
    it('검색이 로고 바로 뒤에 서고, 나머지는 ml-auto 오른쪽 묶음에 이 순서로 선다', () => {
        render(<Header currentUser={null} />);

        const search = screen.getByTestId('ticker-search');
        const right = screen.getByTestId('header-nav').parentElement
            ?.parentElement as HTMLElement;
        expect(right).toHaveClass('ml-auto', 'shrink-0');
        expect(right).not.toContainElement(search);
        expect(search.parentElement).toBe(right.parentElement);
        const order = [
            screen.getByTestId('header-nav'),
            askLinks().desktop,
            askLinks().icon,
            screen.getByTestId('my-stocks'),
            screen.getByTestId('user-menu'),
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            }),
        ];
        for (const el of order) expect(right).toContainElement(el);
        for (let i = 1; i < order.length; i += 1) {
            expect(
                order[i - 1].compareDocumentPosition(order[i]) &
                    Node.DOCUMENT_POSITION_FOLLOWING
            ).toBeTruthy();
        }
    });

    /**
     * 메인 호스트의 로그인·회원가입은 지금 화면으로 돌아오는 `?next=`를 싣는다. 그래도 `Header`가 메인 호스트를 알아보는
     * 신호(`authNext`가 없다)는 그대로라, 내 종목 버튼과 "AI에게 묻기"가 계속 선다.
     */
    it('main host: 드로어 로그인 링크에 지금 화면 경로가 붙어도 내 종목과 AI에게 묻기는 그대로 선다', () => {
        render(<Header currentUser={null} />);

        const loginLink = screen
            .getAllByRole('link', { hidden: true })
            .find(l =>
                (l.getAttribute('data-href') ?? '').startsWith('/login')
            );
        expect(loginLink).toHaveAttribute('data-href', '/login?next=%2Fmarket');
        expect(screen.getByTestId('my-stocks')).toBeInTheDocument();
        expect(askLinks().desktop).toBeInTheDocument();
        expect(askLinks().icon).toBeInTheDocument();
    });

    describe('AI 입구', () => {
        it('main host: "AI에게 묻기" 테두리 버튼이 AI 첫 화면으로 가고, 로고 옆 AI 워드마크는 없다', () => {
            render(<Header currentUser={null} />);
            const ask = askLinks().desktop;
            expect(ask).toHaveAttribute('href', `${AI_SITE_URL}/`);
            expect(ask).toHaveClass('border', 'hidden', 'lg:inline-flex');
            expect(ask).not.toHaveAttribute('aria-current');
            expect(
                screen.queryByRole('link', { name: '시그렌즈 AI Beta' })
            ).toBeNull();
            const logo = screen.getByTitle('홈으로');
            expect(
                logo.getAttribute('data-href') ?? logo.getAttribute('href')
            ).toBe('/');
            expect(logo).toHaveAttribute('aria-label', 'SIGLENS 홈');
        });

        it('main host: 모바일 한 줄에 아이콘만 있는 AI 링크가 같은 목적지로 서고 lg 이상에서는 숨는다', () => {
            render(<Header currentUser={null} />);
            const icon = askLinks().icon;
            expect(icon).toHaveAttribute('href', `${AI_SITE_URL}/`);
            expect(icon).toHaveClass('lg:hidden', 'size-10');
            expect(icon).not.toHaveTextContent(/\S/);
            expect(icon).not.toHaveAttribute('aria-current');
            // 데스크톱 글자 버튼은 그대로 있고, 둘은 서로 다른 링크다.
            expect(askLinks().desktop).not.toBe(icon);
        });

        it('비회원은 전 폭에서 AI 아이콘을 유지하고 회원은 360px 미만에서 접는다', () => {
            const { unmount } = render(<Header currentUser={null} />);
            expect(askLinks().icon).not.toHaveClass('max-[359px]:hidden');
            unmount();

            render(
                <Header
                    currentUser={{
                        email: 'a@b.c',
                        name: 'A',
                        tier: 'free',
                        avatarUrl: null,
                    }}
                />
            );
            expect(askLinks().icon).toHaveClass(
                'lg:hidden',
                'max-[359px]:hidden'
            );
        });

        it('ai host: the AI wordmark is the current page, the logo goes back to siglens.io, and no second AI button', () => {
            render(
                <LocaleProvider locale="ko" hrefBase="https://siglens.io">
                    <Header
                        currentUser={null}
                        authNext="/api/auth/handoff?to=ai&next=%2F"
                    />
                </LocaleProvider>
            );
            expect(
                screen.getByRole('link', { name: '시그렌즈 AI Beta' })
            ).toHaveAttribute('aria-current', 'page');
            // 헤더 줄의 "AI에게 묻기"는 글자 버튼도 아이콘 링크도 없다(드로어 바닥의 같은 항목은 포털이라 닫힌 동안 숨김 트리에 있다).
            expect(
                screen.queryByRole('link', {
                    name: koMessage('widgets.layout.HeaderNav.askAi'),
                })
            ).toBeNull();
            expect(screen.queryByTestId('my-stocks')).toBeNull();
            const logo = screen.getByTitle('홈으로');
            expect(
                logo.getAttribute('data-href') ?? logo.getAttribute('href')
            ).toBe('https://siglens.io/');
            expect(logo).toHaveAttribute('aria-label', 'SIGLENS 홈');
            expect(screen.getByText('SIGLENS').className).toMatch(/\binline\b/);
        });
    });
});
