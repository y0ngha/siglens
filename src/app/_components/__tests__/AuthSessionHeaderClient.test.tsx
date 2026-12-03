// Header(presentational)를 스파이로 대체해 전달 props를 검증한다. (스파이는 vi.mock factory가
// 참조하므로 vi.hoisted로 끌어올린다 — vitest가 vi.mock과 함께 import 위로 호이스팅한다.)
const headerSpy = vi.hoisted(() => vi.fn());
const refetchSpy = vi.hoisted(() => vi.fn());
const mockPathname = vi.hoisted(() => vi.fn<() => string>());
vi.mock('@/widgets/layout/Header', () => ({
    Header: (props: unknown) => {
        headerSpy(props);
        return null;
    },
}));
vi.mock('@/entities/auth/hooks/useCurrentUser', () => ({
    useCurrentUser: vi.fn(),
}));
vi.mock('@/entities/auth/hooks/useAuthHint', () => ({
    useAuthHint: vi.fn(),
}));
vi.mock('next/navigation', () => ({
    usePathname: () => mockPathname(),
}));
// 헤더는 root QueryClientProvider 안에서 렌더되지만, 단위 테스트에선 useQueryClient를
// 스파이로 대체해 nav-trigger refetch 호출만 직접 검증한다(provider 트리 불필요).
vi.mock('@tanstack/react-query', () => ({
    useQueryClient: () => ({ refetchQueries: refetchSpy }),
}));

import { act, render } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AuthSessionHeaderClient } from '@/app/_components/AuthSessionHeaderClient';
import { useAuthHint } from '@/entities/auth/hooks/useAuthHint';
import { useCurrentUser } from '@/entities/auth/hooks/useCurrentUser';
import { QUERY_KEYS } from '@/shared/config/queryConfig';
import type { AuthUserRecord } from '@/shared/lib/auth/types';

const mockCurrentUser = vi.mocked(useCurrentUser);
const mockAuthHint = vi.mocked(useAuthHint);

const user: AuthUserRecord = {
    id: 'u1',
    email: 'a@b.com',
    name: 'Alice',
    avatarUrl: null,
    tier: 'member',
    emailVerified: true,
    createdAt: new Date(0),
    updatedAt: new Date(0),
};

interface CapturedHeaderProps {
    authNext?: string;
    currentUser: unknown;
    loadingUserMenu?: boolean;
    hiddenOnMobile?: boolean;
}

function lastHeaderProps(): CapturedHeaderProps {
    return headerSpy.mock.calls.at(-1)?.[0] as CapturedHeaderProps;
}

describe('AuthSessionHeaderClient', () => {
    beforeEach(() => {
        headerSpy.mockClear();
        refetchSpy.mockClear();
        mockCurrentUser.mockReset();
        mockAuthHint.mockReset();
        mockPathname.mockReturnValue('/');
    });

    /**
     * 조회 실패는 "로그아웃"이 아니다 — 죽은 세션은 액션이 `null`로 돌려준다. 에러는
     * 네트워크나 배포 직후 옛 빌드 탭의 Server Action 불일치다. 게스트 CTA를 그리면
     * 로그인한 회원에게 로그아웃된 것처럼 보인다(2026-09-14 사용자 제보).
     */
    it('조회 에러면 게스트로 떨어뜨리지 않고 hint 기반 로딩 셸을 유지한다', () => {
        mockAuthHint.mockReturnValue(true);
        mockCurrentUser.mockReturnValue({
            data: undefined,
            isPending: false,
            isError: true,
        } as never);
        render(<AuthSessionHeaderClient />);
        expect(lastHeaderProps()).toMatchObject({
            currentUser: null,
            loadingUserMenu: true,
        });
    });

    /**
     * `hideOnScrollDown`을 넘긴 레이아웃(메인 `SiteChrome`·ai `AiAppProviders`)만 스크롤 방향에 따라
     * 헤더를 숨긴다 — 넘기지 않으면 항상 고정. 인증 복귀 설정(`authReturn`)만으로는 숨기지 않는다.
     */
    it('hideOnScrollDown이면 아래로 스크롤할 때 hiddenOnMobile을 켜고, authReturn만으로는 켜지 않는다', () => {
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => {
            cb(0);
            return 1;
        });
        // useHideOnScrollDown only ever reports hidden below `lg` — stub the
        // viewport as mobile so the scroll-driven assertions below are reachable.
        vi.stubGlobal(
            'matchMedia',
            vi.fn().mockImplementation((query: string) => ({
                matches: true,
                media: query,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
            }))
        );
        mockAuthHint.mockReturnValue(false);
        mockCurrentUser.mockReturnValue({
            data: null,
            isPending: false,
        } as never);
        // jsdom has no layout (`scrollHeight` 0): the hook keeps chrome visible on a page too
        // short to leave the top band, so stub a long page.
        Object.defineProperty(document.documentElement, 'scrollHeight', {
            value: 5_000,
            configurable: true,
        });
        const scroll = (y: number) => {
            Object.defineProperty(window, 'scrollY', {
                value: y,
                configurable: true,
            });
            act(() => {
                // A user gesture first — the hook ignores programmatic scrolls.
                window.dispatchEvent(new Event('touchmove'));
                window.dispatchEvent(new Event('scroll'));
            });
        };
        scroll(0);
        const optedOut = render(<AuthSessionHeaderClient />);
        scroll(400);
        expect(lastHeaderProps().hiddenOnMobile).toBe(false);
        optedOut.unmount();

        scroll(0);
        const authOnly = render(<AuthSessionHeaderClient authReturn="ai" />);
        scroll(400);
        expect(lastHeaderProps().hiddenOnMobile).toBe(false);
        authOnly.unmount();

        scroll(0);
        render(<AuthSessionHeaderClient authReturn="ai" hideOnScrollDown />);
        scroll(400);
        expect(lastHeaderProps().hiddenOnMobile).toBe(true);
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        Reflect.deleteProperty(document.documentElement, 'scrollHeight');
    });

    it('Happy: 로그인 사용자 → Header에 currentUser 전달', () => {
        mockAuthHint.mockReturnValue(true);
        mockCurrentUser.mockReturnValue({
            data: user,
            isPending: false,
        } as never);
        render(<AuthSessionHeaderClient />);
        expect(lastHeaderProps().currentUser).toMatchObject({
            email: 'a@b.com',
            name: 'Alice',
            avatarUrl: null,
            tier: 'member',
        });
    });

    it('authReturn="ai": 로그인/가입 복귀 경로가 현재 pathname을 담은 SSO 핸드오프가 된다', () => {
        mockAuthHint.mockReturnValue(false);
        mockPathname.mockReturnValue('/en/c/abc');
        mockCurrentUser.mockReturnValue({
            data: null,
            isPending: false,
        } as never);
        render(<AuthSessionHeaderClient authReturn="ai" />);
        expect(lastHeaderProps().authNext).toBe(
            '/api/auth/handoff?to=ai&next=%2Fen%2Fc%2Fabc'
        );
    });

    it('authReturn 없음(메인 호스트): authNext를 넘기지 않는다', () => {
        mockAuthHint.mockReturnValue(false);
        mockPathname.mockReturnValue('/market');
        mockCurrentUser.mockReturnValue({
            data: null,
            isPending: false,
        } as never);
        render(<AuthSessionHeaderClient />);
        expect(lastHeaderProps().authNext).toBeUndefined();
    });

    it('Happy: 게스트(쿼리 resolved null, hint 없음) → currentUser=null', () => {
        mockAuthHint.mockReturnValue(false);
        mockCurrentUser.mockReturnValue({
            data: null,
            isPending: false,
        } as never);
        render(<AuthSessionHeaderClient />);
        expect(lastHeaderProps().currentUser).toBeNull();
    });

    it('pending + hint 있음 → loadingUserMenu skeleton 추정', () => {
        mockAuthHint.mockReturnValue(true);
        mockCurrentUser.mockReturnValue({
            data: undefined,
            isPending: true,
        } as never);
        render(<AuthSessionHeaderClient />);
        expect(lastHeaderProps()).toMatchObject({
            currentUser: null,
            loadingUserMenu: true,
        });
    });

    it('Worst: hint 있지만 세션 만료(resolved null) → 게스트로 정정(권한 노출 없음)', () => {
        mockAuthHint.mockReturnValue(true);
        mockCurrentUser.mockReturnValue({
            data: null,
            isPending: false,
        } as never);
        render(<AuthSessionHeaderClient />);
        expect(lastHeaderProps().currentUser).toBeNull();
    });

    it('자가치유: 마운트 시 currentUser를 1회 refetch (서버 redirect 후 재동기화 트리거)', () => {
        mockAuthHint.mockReturnValue(false);
        mockCurrentUser.mockReturnValue({
            data: null,
            isPending: false,
        } as never);
        mockPathname.mockReturnValue('/login');
        render(<AuthSessionHeaderClient />);
        expect(refetchSpy).toHaveBeenCalledWith({
            queryKey: QUERY_KEYS.currentUser(),
        });
        expect(refetchSpy).toHaveBeenCalledTimes(1);
    });

    it('자가치유: navigation(경로 변경)마다 refetch — login→/ 재동기화', () => {
        mockAuthHint.mockReturnValue(false);
        mockCurrentUser.mockReturnValue({
            data: null,
            isPending: false,
        } as never);
        mockPathname.mockReturnValue('/login');
        const { rerender } = render(<AuthSessionHeaderClient />);
        expect(refetchSpy).toHaveBeenCalledTimes(1);

        // 서버 redirect로 / 로 soft-nav → 경로 변경 → 1회 추가 refetch
        mockPathname.mockReturnValue('/');
        rerender(<AuthSessionHeaderClient />);
        expect(refetchSpy).toHaveBeenCalledTimes(2);
    });

    it('자가치유: 같은 경로 재렌더는 refetch하지 않음 (ref 가드)', () => {
        mockAuthHint.mockReturnValue(false);
        mockCurrentUser.mockReturnValue({
            data: null,
            isPending: false,
        } as never);
        mockPathname.mockReturnValue('/AAPL');
        const { rerender } = render(<AuthSessionHeaderClient />);
        rerender(<AuthSessionHeaderClient />);
        expect(refetchSpy).toHaveBeenCalledTimes(1);
    });

    /**
     * 첫 페인트 전 스크립트는 힌트 쿠키만 본다. 세션이 확정되면 실제 상태로 `<html
     * data-auth-hint>`를 다시 찍어, 헤더 폭 예약(`[data-header-auth-slot]`)이 실제 렌더를
     * 따라가게 한다.
     */
    describe('<html data-auth-hint> 동기화', () => {
        afterEach(() => {
            document.documentElement.removeAttribute('data-auth-hint');
        });

        it('세션이 회원으로 확정되면 member를 찍는다', () => {
            document.documentElement.setAttribute('data-auth-hint', 'guest');
            mockAuthHint.mockReturnValue(false);
            mockCurrentUser.mockReturnValue({
                data: user,
                isPending: false,
            } as never);
            render(<AuthSessionHeaderClient />);
            expect(
                document.documentElement.getAttribute('data-auth-hint')
            ).toBe('member');
        });

        it('힌트 쿠키는 남았지만 세션이 없으면(null) guest로 바로잡는다', () => {
            document.documentElement.setAttribute('data-auth-hint', 'member');
            mockAuthHint.mockReturnValue(true);
            mockCurrentUser.mockReturnValue({
                data: null,
                isPending: false,
            } as never);
            render(<AuthSessionHeaderClient />);
            expect(
                document.documentElement.getAttribute('data-auth-hint')
            ).toBe('guest');
        });

        it('확정 전(pending)에는 스크립트가 찍은 값을 건드리지 않는다', () => {
            document.documentElement.setAttribute('data-auth-hint', 'member');
            mockAuthHint.mockReturnValue(true);
            mockCurrentUser.mockReturnValue({
                data: undefined,
                isPending: true,
            } as never);
            render(<AuthSessionHeaderClient />);
            expect(
                document.documentElement.getAttribute('data-auth-hint')
            ).toBe('member');
        });

        it('전송 실패(에러 + 데이터 없음)는 로그아웃이 아니다 — 값을 유지한다', () => {
            document.documentElement.setAttribute('data-auth-hint', 'member');
            mockAuthHint.mockReturnValue(true);
            mockCurrentUser.mockReturnValue({
                data: undefined,
                isPending: false,
                isError: true,
            } as never);
            render(<AuthSessionHeaderClient />);
            expect(
                document.documentElement.getAttribute('data-auth-hint')
            ).toBe('member');
        });

        it('로그아웃으로 세션이 바뀌면 다시 찍는다', () => {
            mockAuthHint.mockReturnValue(true);
            mockCurrentUser.mockReturnValue({
                data: user,
                isPending: false,
            } as never);
            const { rerender } = render(<AuthSessionHeaderClient />);
            expect(
                document.documentElement.getAttribute('data-auth-hint')
            ).toBe('member');

            mockCurrentUser.mockReturnValue({
                data: null,
                isPending: false,
            } as never);
            rerender(<AuthSessionHeaderClient />);
            expect(
                document.documentElement.getAttribute('data-auth-hint')
            ).toBe('guest');
        });
    });
});
