import { renderHook } from '@testing-library/react';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { useAuthReturnQuery } from '../../hooks/useAuthReturnQuery';

const pathname = vi.hoisted(() => ({ current: '/market' }));
vi.mock('next/navigation', async importOriginal => ({
    ...(await importOriginal<typeof import('next/navigation')>()),
    usePathname: () => pathname.current,
}));

function Probe({ authNext }: { readonly authNext?: string }) {
    return createElement('a', {
        href: `/login${useAuthReturnQuery(authNext)}`,
    });
}

describe('useAuthReturnQuery', () => {
    afterEach(() => {
        pathname.current = '/market';
        window.history.replaceState(null, '', '/');
    });

    it('메인 호스트(authNext 없음)에서는 하이드레이션 뒤 지금 화면의 경로를 next로 싣는다', () => {
        pathname.current = '/AAPL/news';
        const { result } = renderHook(() => useAuthReturnQuery(undefined));
        expect(result.current).toBe('?next=%2FAAPL%2Fnews');
    });

    it('쿼리와 해시도 싣는다(탭·필터 같은 URL 상태)', () => {
        pathname.current = '/backtesting';
        window.history.replaceState(null, '', '/backtesting?tf=1Hour#top');
        const { result } = renderHook(() => useAuthReturnQuery(undefined));
        expect(result.current).toBe(
            `?next=${encodeURIComponent('/backtesting?tf=1Hour#top')}`
        );
    });

    it('비기본 로케일은 접두사째 싣는다', () => {
        pathname.current = '/en/market/kr';
        const { result } = renderHook(() => useAuthReturnQuery(undefined));
        expect(result.current).toBe('?next=%2Fen%2Fmarket%2Fkr');
    });

    it.each([
        '/',
        '/en',
        '/login',
        '/signup',
        '/signup/oauth/consent',
        '/forgot-password',
        '/reset-password',
        '/en/signup',
    ])('홈과 게스트 전용 인증 화면(%s)에서는 next를 싣지 않는다', path => {
        pathname.current = path;
        const { result } = renderHook(() => useAuthReturnQuery(undefined));
        expect(result.current).toBe('');
    });

    it('서버 HTML에는 next를 박지 않는다 — 페이지마다 다른 로그인 URL이 크롤되지 않게', () => {
        pathname.current = '/AAPL';
        expect(renderToString(createElement(Probe))).toBe(
            '<a href="/login"></a>'
        );
    });

    it('ai 호스트(authNext 있음)에서는 지금 경로가 아니라 SSO handoff 경로를 그대로 싣는다', () => {
        pathname.current = '/c/abc';
        const { result } = renderHook(() =>
            useAuthReturnQuery('/api/auth/handoff?to=ai&next=%2Fc%2Fabc')
        );
        expect(result.current).toBe(
            '?next=%2Fapi%2Fauth%2Fhandoff%3Fto%3Dai%26next%3D%252Fc%252Fabc'
        );
    });

    it('ai 호스트의 handoff 쿼리는 서버 HTML에도 그대로 있다(로그인 뒤 ai 호스트로 돌아가야 한다)', () => {
        expect(
            renderToString(
                createElement(Probe, {
                    authNext: '/api/auth/handoff?to=ai&next=%2F',
                })
            )
        ).toBe(
            '<a href="/login?next=%2Fapi%2Fauth%2Fhandoff%3Fto%3Dai%26next%3D%252F"></a>'
        );
    });
});
