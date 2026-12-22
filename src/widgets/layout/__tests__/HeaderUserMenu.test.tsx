import { fireEvent, render, screen, within } from '@testing-library/react';
import { defined } from '@/shared/test-utils/defined';
import { koMessage } from '@/shared/test-utils/koMessage';
import { HeaderUserMenu } from '@/widgets/layout/HeaderUserMenu';

vi.mock('@/shared/i18n/navigation', () => ({
    usePathname: () => '/market',
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));
vi.mock('@/features/auth-logout/ui/LogoutButton', () => ({
    LogoutButton: () => <button>로그아웃</button>,
}));
const pathname = vi.hoisted(() => ({ current: '/market' }));
vi.mock('next/navigation', async importOriginal => ({
    ...(await importOriginal<typeof import('next/navigation')>()),
    usePathname: () => pathname.current,
}));

describe('HeaderUserMenu', () => {
    afterEach(() => {
        pathname.current = '/market';
    });

    it.each(['/signup', '/login', '/en/signup'])(
        '%s에서는 카드가 같은 일을 하므로 헤더의 로그인/회원가입 링크를 숨긴다',
        path => {
            pathname.current = path;
            render(<HeaderUserMenu currentUser={null} />);
            expect(
                screen.queryByRole('link', {
                    name: koMessage('widgets.layout.HeaderUserMenu.ecb4cc'),
                })
            ).toBeNull();
            expect(screen.queryByRole('link', { name: '로그인' })).toBeNull();
            // 언어·테마 설정은 그대로 둔다.
            expect(
                screen.getByRole('button', { name: /^언어:/ })
            ).toBeInTheDocument();
        }
    );

    it('currentUser=null이면 로그인/회원가입 링크를 렌더한다', () => {
        render(<HeaderUserMenu currentUser={null} />);
        expect(
            screen.getByRole('link', { name: '로그인' })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('link', {
                name: koMessage('widgets.layout.HeaderUserMenu.ecb4cc'),
            })
        ).toBeInTheDocument();
    });

    /**
     * 회원 추정(`<html data-auth-hint="member">`)이면 CSS가 첫 페인트부터 이 묶음을 숨긴다.
     * 文A·◐ 설정 버튼도 같은 묶음 안이어야 한다 — 회원은 아바타 메뉴에서 같은 설정을 쓴다.
     */
    it('게스트 묶음(文A·◐ 버튼 + CTA)에 data-header-guest-cta 표식을 단다', () => {
        render(<HeaderUserMenu currentUser={null} />);
        const group = screen
            .getByRole('link', { name: '로그인' })
            .closest('[data-header-guest-cta]');
        expect(group).not.toBeNull();
        for (const name of [/^언어:/, /^테마:/]) {
            expect(
                screen
                    .getByRole('button', { name })
                    .closest('[data-header-guest-cta]')
            ).toBe(group);
        }
    });

    it('로그인 사용자에게는 헤더 줄에 별도 설정 버튼을 그리지 않는다(아바타 메뉴 안에 있다)', () => {
        render(
            <HeaderUserMenu
                currentUser={{
                    email: 'a@b.com',
                    name: 'A',
                    tier: 'free',
                    avatarUrl: null,
                }}
            />
        );
        expect(
            screen.queryByRole('button', { name: /^언어:|^테마:/ })
        ).not.toBeInTheDocument();
    });

    /** 하던 일 중간에 가입·로그인해도 그 화면으로 돌아온다. */
    it('authNext가 없으면(메인 호스트) 로그인/회원가입 href에 지금 화면 경로가 ?next=로 붙는다', () => {
        pathname.current = '/AAPL/news';
        render(<HeaderUserMenu currentUser={null} />);
        expect(screen.getByRole('link', { name: '로그인' })).toHaveAttribute(
            'href',
            '/login?next=%2FAAPL%2Fnews'
        );
        expect(
            screen.getByRole('link', {
                name: koMessage('widgets.layout.HeaderUserMenu.ecb4cc'),
            })
        ).toHaveAttribute('href', '/signup?next=%2FAAPL%2Fnews');
    });

    it('authNext가 있으면 로그인/회원가입 href에 인코딩된 ?next=가 붙는다', () => {
        render(
            <HeaderUserMenu
                currentUser={null}
                authNext="/api/auth/handoff?to=ai&next=%2F"
            />
        );
        expect(screen.getByRole('link', { name: '로그인' })).toHaveAttribute(
            'href',
            '/login?next=%2Fapi%2Fauth%2Fhandoff%3Fto%3Dai%26next%3D%252F'
        );
        expect(
            screen.getByRole('link', {
                name: koMessage('widgets.layout.HeaderUserMenu.ecb4cc'),
            })
        ).toHaveAttribute(
            'href',
            '/signup?next=%2Fapi%2Fauth%2Fhandoff%3Fto%3Dai%26next%3D%252F'
        );
    });

    it('currentUser가 주어지면 사용자 메뉴 트리거를 렌더한다', () => {
        render(
            <HeaderUserMenu
                currentUser={{
                    email: 'user@example.com',
                    name: 'Yongha',
                    tier: 'member',
                    avatarUrl: null,
                }}
            />
        );
        const trigger = screen.getByRole('button', {
            name: /사용자 메뉴/,
        });
        expect(trigger).toBeInTheDocument();
        // Initial — uses display name first character.
        expect(trigger).toHaveTextContent('Y');
    });

    it('메뉴를 열면 내 종목·메일과 알림·계정 설정 항목이 차례로 보인다', () => {
        render(
            <HeaderUserMenu
                currentUser={{
                    email: 'user@example.com',
                    name: 'Yongha',
                    tier: 'member',
                    avatarUrl: null,
                }}
            />
        );
        fireEvent.click(screen.getByRole('button', { name: /사용자 메뉴/ }));
        const items = within(screen.getByRole('list')).getAllByRole('listitem');
        const links = screen.getAllByRole('link');
        // 내 종목은 관심 탭(`/watchlist`)으로 연다 — 보유 탭은 그 화면 머리의 탭이 간다.
        expect(links[0]).toHaveTextContent(/^내 종목$/);
        expect(links[0]).toHaveAttribute('href', '/watchlist');
        expect(links[1]).toHaveTextContent(/^메일과 알림$/);
        expect(links[1]).toHaveAttribute('href', '/email-report');
        expect(links[2]).toHaveTextContent(
            koMessage('widgets.layout.HeaderUserMenu.622fae')
        );
        expect(links[2]).toHaveAttribute('href', '/account');
        // 로그아웃은 목록 밖, 언어·테마 섹션 아래 패널 맨 끝에 따로 선다.
        expect(items).toHaveLength(3);
    });

    it('avatarUrl이 있으면 이미지를 렌더한다', () => {
        render(
            <HeaderUserMenu
                currentUser={{
                    email: 'user@example.com',
                    name: 'Yongha',
                    tier: 'member',
                    avatarUrl: 'https://lh3.googleusercontent.com/a/avatar.jpg',
                }}
            />
        );
        const img = screen.getByRole('img');
        expect(img).toBeInTheDocument();
    });

    it('트리거 클릭시 메뉴가 열리고 이름과 이메일이 표시된다', () => {
        render(
            <HeaderUserMenu
                currentUser={{
                    email: 'user@example.com',
                    name: 'Yongha',
                    tier: 'free',
                    avatarUrl: null,
                }}
            />
        );
        const trigger = screen.getByRole('button', {
            name: /사용자 메뉴/,
        });
        fireEvent.click(trigger);
        const panel = document.getElementById(
            trigger.getAttribute('aria-controls')!
        )!;
        expect(panel).toHaveTextContent('Yongha');
        expect(panel).toHaveTextContent('user@example.com');
    });

    it.each([
        ['free', '일반'],
        ['member', '회원'],
        ['pro', '프로'],
    ] as const)('%s 등급을 영문 토큰이 아니라 "%s"로 적는다', (tier, label) => {
        render(
            <HeaderUserMenu
                currentUser={{
                    email: 'user@example.com',
                    name: 'Yongha',
                    tier,
                    avatarUrl: null,
                }}
            />
        );
        const trigger = screen.getByRole('button', {
            name: /사용자 메뉴/,
        });
        fireEvent.click(trigger);
        const panel = defined(
            document.getElementById(
                defined(trigger.getAttribute('aria-controls'))
            )
        );
        expect(within(panel).getByText(label)).toBeInTheDocument();
    });

    describe('접근성 패턴은 Disclosure Navigation이다', () => {
        const user = {
            email: 'user@example.com',
            name: 'Yongha',
            tier: 'free' as const,
            avatarUrl: null,
        };
        const triggerOf = () =>
            screen.getByRole('button', { name: /사용자 메뉴/ });

        it('메뉴 역할(menu/menuitem)과 aria-haspopup을 쓰지 않는다', () => {
            render(<HeaderUserMenu currentUser={user} />);
            fireEvent.click(triggerOf());

            expect(screen.queryByRole('menu')).not.toBeInTheDocument();
            expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
            expect(triggerOf()).not.toHaveAttribute('aria-haspopup');
        });

        it('트리거가 aria-expanded와 aria-controls로 패널을 가리킨다', () => {
            render(<HeaderUserMenu currentUser={user} />);
            expect(triggerOf()).toHaveAttribute('aria-expanded', 'false');

            fireEvent.click(triggerOf());

            expect(triggerOf()).toHaveAttribute('aria-expanded', 'true');
            expect(
                document.getElementById(
                    triggerOf().getAttribute('aria-controls')!
                )
            ).toBeInTheDocument();
        });

        it('사용자 정보는 목록 밖의 평문이다', () => {
            render(<HeaderUserMenu currentUser={user} />);
            fireEvent.click(triggerOf());

            const list = screen.getByRole('list');
            expect(list).not.toHaveTextContent('user@example.com');
            expect(screen.getByText('user@example.com')).toBeInTheDocument();
        });
    });

    describe('Escape는', () => {
        const user = {
            email: 'user@example.com',
            name: 'Yongha',
            tier: 'free' as const,
            avatarUrl: null,
        };

        it('포커스가 패널 안에 있으면 닫고 포커스를 트리거로 돌려준다', () => {
            render(<HeaderUserMenu currentUser={user} />);
            const trigger = screen.getByRole('button', { name: /사용자 메뉴/ });
            fireEvent.click(trigger);
            screen
                .getByRole('link', {
                    name: koMessage('widgets.layout.HeaderUserMenu.622fae'),
                })
                .focus();

            fireEvent.keyDown(document, { key: 'Escape' });

            expect(screen.queryByRole('list')).not.toBeInTheDocument();
            expect(trigger).toHaveFocus();
        });

        it('포커스가 바깥에 있으면 닫기만 하고 포커스를 가져오지 않는다', () => {
            render(
                <>
                    <HeaderUserMenu currentUser={user} />
                    <input aria-label="검색" />
                </>
            );
            fireEvent.click(
                screen.getByRole('button', { name: /사용자 메뉴/ })
            );
            const input = screen.getByLabelText('검색');
            input.focus();

            fireEvent.keyDown(document, { key: 'Escape' });

            expect(screen.queryByRole('list')).not.toBeInTheDocument();
            expect(input).toHaveFocus();
        });
    });

    it('이름이 null이면 이메일의 첫 글자를 이니셜로 사용한다', () => {
        render(
            <HeaderUserMenu
                currentUser={{
                    email: 'alice@example.com',
                    name: null,
                    tier: 'pro',
                    avatarUrl: null,
                }}
            />
        );
        const trigger = screen.getByRole('button', {
            name: /사용자 메뉴/,
        });
        expect(trigger).toHaveTextContent('A');
    });
});
