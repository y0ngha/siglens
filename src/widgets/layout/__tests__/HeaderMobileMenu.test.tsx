vi.mock('next/link', () => ({
    default: ({
        href,
        children,
        onClick,
        ...rest
    }: {
        href: string;
        children: React.ReactNode;
        onClick?: React.MouseEventHandler;
        [key: string]: unknown;
    }) => (
        <a href={href} onClick={onClick} {...rest}>
            {children}
        </a>
    ),
}));
vi.mock('next/navigation', () => ({
    usePathname: vi.fn(() => '/market'),
}));
// 비회원 드로어의 언어 줄(`PreferencesSection` → `useLocaleSwitch`)이 로케일 라우터를 쓴다.
vi.mock('@/shared/i18n/navigation', () => ({
    usePathname: () => '/market',
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));
vi.mock('@/shared/lib/cn', () => ({
    cn: (...args: unknown[]) =>
        args
            .flat()
            .filter(a => typeof a === 'string' && a.length > 0)
            .join(' '),
}));
vi.mock('@/shared/hooks/useFocusTrap', () => ({
    useFocusTrap: vi.fn(),
}));

import { render, screen, fireEvent } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import React, { act } from 'react';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import { BELOW_LG_MEDIA_QUERY } from '@/shared/config/viewport';
import { localePath } from '@/shared/i18n/locales';
import { koMessage } from '@/shared/test-utils/koMessage';
import { HeaderMobileMenu } from '../HeaderMobileMenu';

function linkByHref(href: string): HTMLElement {
    const found = screen
        .getAllByRole('link')
        .find(link => link.getAttribute('href') === href);
    if (!found) throw new Error(`no drawer link for ${href}`);
    return found;
}

/** 닫힌 드로어는 DOM에 남되 `inert`다 — 접근성 트리·탭 순서에서 모두 빠진다. */
function expectDrawerClosed() {
    expect(document.getElementById('mobile-nav-drawer')).toHaveAttribute(
        'inert'
    );
}

describe('HeaderMobileMenu', () => {
    it('renders the hamburger button with correct aria-label', () => {
        render(<HeaderMobileMenu />);

        const button = screen.getByRole('button', {
            name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
        });
        expect(button).toBeInTheDocument();
    });

    it('hamburger button has aria-expanded="false" when closed', () => {
        render(<HeaderMobileMenu />);

        const button = screen.getByRole('button', {
            name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
        });
        expect(button).toHaveAttribute('aria-expanded', 'false');
    });

    it('drawer is rendered but inert initially', () => {
        render(<HeaderMobileMenu />);

        expect(
            document.getElementById('mobile-nav-drawer')
        ).toBeInTheDocument();
        expectDrawerClosed();
    });

    it('drawer is portaled into document.body', () => {
        /*
         * Verifies the portal escapes the header's backdrop-filter containing block:
         * the drawer's direct parent must be document.body, not the component's
         * wrapper div.
         */
        render(<HeaderMobileMenu />);

        const drawer = document.getElementById('mobile-nav-drawer')!;
        expect(drawer).toBeInTheDocument();
        expect(drawer.parentElement).toBe(document.body);
    });

    it('backdrop is portaled into document.body when open', () => {
        render(<HeaderMobileMenu />);

        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
        );

        const backdrop = screen.getByTestId('mobile-nav-backdrop');
        expect(backdrop.parentElement).toBe(document.body);
    });

    it('nav links are accessible via document when drawer is closed', () => {
        /*
         * 드로어는 하이드레이션 뒤 body로 포털된다. 닫힌 드로어는 inert라 `hidden: true`로 찾는다.
         * 드로어는 시장, 신호 종목, 가이드, 내 종목, 그리고 바닥의 AI에게 묻기를 건다. 지역별 링크 묶음은 두지
         * 않는다 — 시장 구역 안의 이동은 시장 화면 위의 구역 줄이, 지역별 전역 앵커는 푸터가 맡는다.
         */
        render(<HeaderMobileMenu />);

        const hrefs = screen
            .getAllByRole('link', { hidden: true })
            .map(l => l.getAttribute('href'));
        expect(hrefs).toEqual([
            '/market',
            '/market#market-signals',
            '/guide',
            '/watchlist',
            `${AI_SITE_URL}${localePath('ko', '/')}`,
        ]);
    });

    /** `Header`의 내 종목 버튼과 같은 조건이다 — 비회원 관심종목은 출처별 localStorage라 ai 호스트에서는 비어 보인다. */
    it('ai 호스트(authNext 있음)에서는 내 종목 링크를 두지 않고, 나머지 링크는 그대로 둔다', () => {
        render(
            <HeaderMobileMenu authNext="/api/auth/handoff?to=ai&next=%2F" />
        );

        const hrefs = screen
            .getAllByRole('link', { hidden: true })
            .map(l => l.getAttribute('href'));
        expect(hrefs).not.toContain('/watchlist');
        expect(
            screen.queryByRole('link', {
                name: koMessage('widgets.layout.HeaderNav.myStocks'),
                hidden: true,
            })
        ).toBeNull();
        expect(hrefs).toEqual(
            expect.arrayContaining([
                '/market',
                '/market#market-signals',
                '/guide',
            ])
        );
    });

    it('labels the drawer links with the same keys as the desktop header', () => {
        render(<HeaderMobileMenu />);

        expect(
            screen
                .getAllByRole('link', { hidden: true })
                .map(l => l.textContent)
        ).toEqual([
            koMessage('widgets.layout.HeaderNav.market'),
            koMessage('widgets.layout.HeaderNav.signals'),
            koMessage('widgets.layout.HeaderNav.guideLink'),
            koMessage('widgets.layout.HeaderNav.myStocks'),
            koMessage('widgets.layout.HeaderNav.askAi'),
        ]);
    });

    it('renders the AI에게 묻기 entry point below the nav list', () => {
        render(<HeaderMobileMenu />);

        const ask = screen.getByRole('link', {
            name: koMessage('widgets.layout.HeaderNav.askAi'),
            hidden: true,
        });
        expect(ask).toHaveAttribute(
            'href',
            `${AI_SITE_URL}${localePath('ko', '/')}`
        );
        expect(ask.closest('nav')).toBeNull();
    });

    it('drawer has no region groups (the market section rail owns them)', () => {
        render(<HeaderMobileMenu />);

        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
        );

        expect(screen.queryAllByRole('group')).toHaveLength(0);
        expect(screen.queryByRole('link', { name: /^한국$/ })).toBeNull();
    });

    it('opens the drawer when hamburger is clicked', () => {
        render(<HeaderMobileMenu />);

        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
        );

        expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('hamburger button aria-expanded becomes true when drawer opens', () => {
        const { container } = render(<HeaderMobileMenu />);

        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
        );

        const hamburger = container.querySelector(
            'button[aria-controls="mobile-nav-drawer"]'
        );
        expect(hamburger).toHaveAttribute('aria-expanded', 'true');
    });

    it.each([
        ['/market/kr', '/market'],
        ['/news/crypto', '/market'],
        ['/economy', '/market'],
        ['/fear-greed/kr', '/market'],
        ['/guide/indicators/rsi', '/guide'],
        ['/watchlist', '/watchlist'],
        ['/portfolio', '/watchlist'],
    ])('marks only the owning link active on %s', (path, activeHref) => {
        vi.mocked(usePathname).mockReturnValue(path);
        render(<HeaderMobileMenu />);

        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
        );

        const current = screen
            .getAllByRole('link')
            .filter(l => l.getAttribute('aria-current') === 'page')
            .map(l => l.getAttribute('href'));
        expect(current).toEqual([activeHref]);
    });

    it('marks nothing active outside the listed sections', () => {
        vi.mocked(usePathname).mockReturnValue('/AAPL');
        render(<HeaderMobileMenu />);

        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
        );

        expect(
            screen
                .getAllByRole('link')
                .filter(l => l.getAttribute('aria-current') === 'page')
        ).toHaveLength(0);
        expect(linkByHref('/market')).not.toHaveAttribute('aria-current');
    });

    it('Escape 키로 열린 드로어를 닫고 포커스를 햄버거로 돌려준다', () => {
        render(<HeaderMobileMenu />);
        const hamburger = screen.getByRole('button', {
            name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
        });
        fireEvent.click(hamburger);
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        act(() => {
            fireEvent.keyDown(document, { key: 'Escape' });
        });

        expectDrawerClosed();
        expect(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
        ).toHaveFocus();
    });

    describe('닫힌 드로어는', () => {
        it('inert라 내용물이 탭 순서와 보조 기술에서 빠진다', () => {
            render(<HeaderMobileMenu />);

            expect(
                document.getElementById('mobile-nav-drawer')
            ).toHaveAttribute('inert');
        });

        it('링크·버튼에 개별 tabindex를 달지 않는다', () => {
            render(<HeaderMobileMenu showAuthCta />);

            const drawer = document.getElementById('mobile-nav-drawer')!;
            // 라디오는 뺀다 — 폰 폭 비회원의 테마 그룹은 APG 라디오그룹이라 선택 항목만 탭 스톱인
            // 로빙 tabindex가 계약이다. 여기서 막는 것은 닫힌 드로어를 tabindex=-1로 숨기는 일이다.
            const focusables = drawer.querySelectorAll(
                'a, button:not([role="radio"])'
            );
            expect(focusables.length).toBeGreaterThan(0);
            for (const el of focusables) {
                expect(el).not.toHaveAttribute('tabindex');
            }
        });

        it('열리면 inert가 풀린다', () => {
            render(<HeaderMobileMenu />);

            fireEvent.click(
                screen.getByRole('button', {
                    name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
                })
            );

            expect(
                document.getElementById('mobile-nav-drawer')
            ).not.toHaveAttribute('inert');
        });
    });

    describe('데스크톱 폭(lg 이상)으로 넘어가면', () => {
        const originalMatchMedia = window.matchMedia;
        const listeners = new Set<(event: MediaQueryListEvent) => void>();

        beforeEach(() => {
            listeners.clear();
            window.matchMedia = ((query: string) => ({
                matches: query === BELOW_LG_MEDIA_QUERY,
                media: query,
                addEventListener: (
                    _type: string,
                    fn: (event: MediaQueryListEvent) => void
                ) => listeners.add(fn),
                removeEventListener: (
                    _type: string,
                    fn: (event: MediaQueryListEvent) => void
                ) => listeners.delete(fn),
            })) as unknown as typeof window.matchMedia;
        });

        afterEach(() => {
            window.matchMedia = originalMatchMedia;
        });

        const crossToDesktop = () =>
            act(() => {
                for (const fn of listeners)
                    fn({ matches: false } as MediaQueryListEvent);
            });

        it('열린 드로어와 백드롭이 닫히고 스크롤 잠금이 풀린다', () => {
            render(<HeaderMobileMenu />);
            fireEvent.click(
                screen.getByRole('button', {
                    name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
                })
            );
            expect(document.documentElement.style.overflow).toBe('hidden');

            crossToDesktop();

            expectDrawerClosed();
            expect(
                screen.queryByTestId('mobile-nav-backdrop')
            ).not.toBeInTheDocument();
            expect(document.documentElement.style.overflow).not.toBe('hidden');
        });

        it('숨겨지는 햄버거로 포커스를 되돌리지 않는다', () => {
            render(<HeaderMobileMenu />);
            fireEvent.click(
                screen.getByRole('button', {
                    name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
                })
            );

            crossToDesktop();

            expect(
                screen.getByRole('button', {
                    name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
                })
            ).not.toHaveFocus();
        });

        it('여전히 lg 미만이면 열린 채 유지된다', () => {
            render(<HeaderMobileMenu />);
            fireEvent.click(
                screen.getByRole('button', {
                    name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
                })
            );

            act(() => {
                for (const fn of listeners)
                    fn({ matches: true } as MediaQueryListEvent);
            });

            expect(screen.getByRole('dialog')).toBeInTheDocument();
        });

        it('백드롭과 드로어 자체에도 lg:hidden이 걸려 있다', () => {
            render(<HeaderMobileMenu />);
            fireEvent.click(
                screen.getByRole('button', {
                    name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
                })
            );

            expect(screen.getByTestId('mobile-nav-backdrop')).toHaveClass(
                'lg:hidden'
            );
            expect(screen.getByRole('dialog')).toHaveClass('lg:hidden');
        });
    });

    it('closes the drawer when the close button inside is clicked', () => {
        render(<HeaderMobileMenu />);

        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
        );
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.d28d27'),
            })
        );
        expectDrawerClosed();
    });

    it('page (<html>) scroll is locked while drawer is open and restored on close', () => {
        render(<HeaderMobileMenu />);

        // Initially no overflow lock
        expect(document.documentElement.style.overflow).not.toBe('hidden');

        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
        );
        expect(document.documentElement.style.overflow).toBe('hidden');

        // Close via the internal close button
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.d28d27'),
            })
        );
        expect(document.documentElement.style.overflow).not.toBe('hidden');
    });

    it('closes the drawer when the backdrop is clicked', () => {
        render(<HeaderMobileMenu />);

        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
        );
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        fireEvent.click(screen.getByTestId('mobile-nav-backdrop'));

        expectDrawerClosed();
    });

    it('drawer has aria-modal="true"', () => {
        render(<HeaderMobileMenu />);

        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
        );

        expect(screen.getByRole('dialog')).toHaveAttribute(
            'aria-modal',
            'true'
        );
    });

    it('hamburger button has aria-controls pointing to drawer id', () => {
        render(<HeaderMobileMenu />);

        const button = screen.getByRole('button', {
            name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
        });
        expect(button).toHaveAttribute('aria-controls', 'mobile-nav-drawer');
    });

    it('clicking the hamburger while open CLOSES the drawer (toggle behaviour)', () => {
        render(<HeaderMobileMenu />);

        // Open the drawer first
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
        );
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        // Click the hamburger again (now labelled 메뉴 닫기) — should close
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.923b26'),
            })
        );

        // Drawer should be hidden again — and the SAME trigger reverts to the
        // "메뉴 열기" label with aria-expanded=false (resolves only when closed,
        // so the assertion genuinely depends on the toggle having closed it).
        expectDrawerClosed();
        expect(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
        ).toHaveAttribute('aria-expanded', 'false');
    });

    it('pathname이 변경되면 열린 드로어를 자동으로 닫는다', () => {
        vi.mocked(usePathname).mockReturnValue('/');
        const { rerender } = render(<HeaderMobileMenu />);

        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
        );
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        // Simulate navigation: usePathname returns a new value → rerender triggers
        // the pathname useEffect → closeOnNav runs → drawer closes.
        // The isOpen guard in closeOnNav lets the effect fire because the drawer IS
        // open at this point (no spurious no-op on mount concern here).
        vi.mocked(usePathname).mockReturnValue('/news');
        rerender(<HeaderMobileMenu />);

        expectDrawerClosed();
    });

    describe('auth CTA + authNext', () => {
        it('without authNext (main host) the drawer login/signup hrefs return to the current page', () => {
            vi.mocked(usePathname).mockReturnValue('/economy/kr');
            render(<HeaderMobileMenu showAuthCta />);
            fireEvent.click(
                screen.getByRole('button', {
                    name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
                })
            );
            expect(
                linkByHref('/login?next=%2Feconomy%2Fkr')
            ).toBeInTheDocument();
            expect(
                linkByHref('/signup?next=%2Feconomy%2Fkr')
            ).toBeInTheDocument();
        });

        it('with authNext both drawer auth links carry the encoded ?next=', () => {
            render(
                <HeaderMobileMenu
                    showAuthCta
                    authNext="/api/auth/handoff?to=ai&next=%2F"
                />
            );
            fireEvent.click(
                screen.getByRole('button', {
                    name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
                })
            );
            const q = '?next=%2Fapi%2Fauth%2Fhandoff%3Fto%3Dai%26next%3D%252F';
            expect(linkByHref(`/login${q}`)).toBeInTheDocument();
            expect(linkByHref(`/signup${q}`)).toBeInTheDocument();
        });
    });
});
