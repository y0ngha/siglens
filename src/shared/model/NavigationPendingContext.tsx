'use client';

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { predictGuardedLanding } from '@/shared/config/authGuardPaths';
import { symbolOfAppPath } from '@/shared/config/reservedFirstSegments';
import { splitLocalePath } from '@/shared/i18n/locales';
import { useAppPathname } from '@/shared/i18n/useAppPathname';
import { readAuthHintCookie } from '@/shared/lib/auth/readAuthHintCookie';

/**
 * 도착 신호 없이 pending을 푸는 상한.
 *
 * 종료 판정은 경로 변경과 popstate뿐이라, 예측하지 못한 리디렉트로 **같은 경로에
 * 되돌아오면** 풀 신호가 없다. 그때 골격이 화면을 계속 덮지 않게 하는 마지막 안전망이다.
 * 콜드 RSC(실측 1.7s, 꼬리 2.6s)보다 충분히 길어야 한다 — 짧으면 느린 이동 도중에
 * 떠나온 화면이 다시 튀어나온다.
 */
const PENDING_TIMEOUT_MS = 10_000;

/**
 * 떠나온 화면의 스크롤 위치를 그 히스토리 항목에 적어 두는 키. 뒤로가기로 돌아오면 이 값으로 되돌린다.
 *
 * 클릭 순간 맨 위로 올리는데(골격을 보이려고) 브라우저는 다음 항목을 넣는 시점(도착 후 `pushState`)의 스크롤을
 * 떠나온 항목에 저장한다. 그때는 이미 0이라, 목록 중간에서 종목을 눌렀다가 돌아오면 맨 위였다(2026-12 감사 X-2,
 * `/market/signals/*`에서 1258px → 0). 그래서 올리기 직전 위치를 직접 적어 두고 popstate에서 되돌린다.
 */
const SCROLL_STATE_KEY = 'siglensScrollY';
/** 돌아온 화면이 다 그려질 때까지 복원을 다시 시도하는 최대 프레임 수(약 1초). */
const RESTORE_MAX_FRAMES = 60;

/** 사용자가 직접 스크롤하려 한다는 신호. 이 중 하나가 오면 복원을 멈춘다. */
const USER_SCROLL_EVENTS = [
    'wheel',
    'touchstart',
    'keydown',
    'pointerdown',
] as const;

/** Next 앱 라우터가 만든 히스토리 항목인가(`__NA`). */
function isRouterEntry(state: unknown): state is Record<string, unknown> {
    return (
        typeof state === 'object' &&
        state !== null &&
        (state as Record<string, unknown>).__NA === true
    );
}

/**
 * 현재 히스토리 항목에 스크롤 위치를 적는다. Next가 패치한 `replaceState`가 라우터 내부 상태(`__NA`·트리)를
 * 함께 옮긴다. 라우터가 만들지 않은 항목(네이티브 `#앵커` 이동으로 생긴 `state === null` 항목)에는 쓰지 않는다 —
 * 거기에 쓰면 라우터 표식이 없는 상태가 남아 뒤로가기 때 Next가 페이지를 통째로 다시 읽는다.
 */
function rememberScrollForBack(scrollY: number): void {
    try {
        if (!isRouterEntry(window.history.state)) return;
        window.history.replaceState({ [SCROLL_STATE_KEY]: scrollY }, '');
    } catch {
        // 히스토리 상태를 못 쓰는 환경이면 예전처럼 브라우저 복원에 맡긴다.
    }
}

/**
 * 현재 항목에서 적어 둔 위치를 지운다. 한 번 되돌렸거나(뒤로가기) 쓸 일이 없어진(타임아웃) 값이 남으면 나중의
 * 앞으로·뒤로 이동이 그 낡은 위치로 튄다. 라우터 상태(`__NA` 포함)를 그대로 넘기므로 Next 패치를 거치지 않고
 * 원래 `replaceState`로 간다.
 */
function forgetSavedScroll(): void {
    try {
        const state: unknown = window.history.state;
        if (!isRouterEntry(state) || !(SCROLL_STATE_KEY in state)) return;
        const rest = Object.fromEntries(
            Object.entries(state).filter(([key]) => key !== SCROLL_STATE_KEY)
        );
        window.history.replaceState(rest, '');
    } catch {
        // 지우지 못해도 다음 복원이 한 번 더 일어날 뿐이다.
    }
}

function savedScrollOf(state: unknown): number | null {
    if (typeof state !== 'object' || state === null) return null;
    const value = (state as Record<string, unknown>)[SCROLL_STATE_KEY];
    return typeof value === 'number' && value > 0 ? value : null;
}

/**
 * 돌아온 화면이 저장한 위치까지 스크롤할 만큼 길어지면 그 위치로 보낸다. 캐시된 화면이라도 첫 프레임에는
 * 문서가 짧을 수 있어 몇 프레임 동안 다시 본다. 끝까지 짧으면 갈 수 있는 데까지 간다.
 *
 * 기다리는 동안 사용자가 스크롤을 시작하거나(휠·터치·키·포인터) 스크롤 위치가 브라우저가 복원한 자리에서
 * 움직이면 멈춘다 — 이미 읽기 시작한 사람을 다른 자리로 끌어가지 않는다. 돌려준 함수로 멈출 수도 있다(새 이동이
 * 시작되거나 프로바이더가 내려갈 때).
 */
function restoreScrollWhenReady(scrollY: number): () => void {
    let frame = 0;
    let rafId = 0;
    let cancelled = false;
    const baseline = window.scrollY;
    const cancel = (): void => {
        cancelled = true;
    };
    const stopListening = (): void => {
        USER_SCROLL_EVENTS.forEach(event =>
            window.removeEventListener(event, cancel)
        );
    };
    USER_SCROLL_EVENTS.forEach(event =>
        window.addEventListener(event, cancel, { once: true, passive: true })
    );
    const attempt = (): void => {
        if (cancelled || window.scrollY !== baseline) {
            stopListening();
            return;
        }
        const maxY = document.documentElement.scrollHeight - window.innerHeight;
        if (maxY >= scrollY || frame >= RESTORE_MAX_FRAMES) {
            stopListening();
            window.scrollTo(0, Math.min(scrollY, Math.max(maxY, 0)));
            return;
        }
        frame += 1;
        rafId = window.requestAnimationFrame(attempt);
    };
    rafId = window.requestAnimationFrame(attempt);
    return () => {
        cancelled = true;
        window.cancelAnimationFrame(rafId);
        stopListening();
    };
}

interface PendingNavigation {
    /**
     * **예상 도착** 앱 경로(로케일 접두사·쿼리 없음). 보통은 클릭한 목적지 그대로지만,
     * 프록시 인증 가드가 다른 곳으로 보낼 이동은 그 도착지다(`predictGuardedLanding`).
     */
    href: string;
    /** 이동을 시작한 시점의 앱 경로 — 여기서 벗어나면 이동이 끝난 것이다. */
    from: string;
    /**
     * 골격을 보이려고 맨 위로 올리기 전의 스크롤 위치. 올리지 않았으면 null.
     * 도착 없이 포기할 때(타임아웃) 떠나온 화면을 있던 자리로 되돌리는 데 쓴다.
     */
    restoreScrollY: number | null;
}

/** 로케일 접두사가 붙었든 아니든 같은 앱 안의 목적지 href를 받는다. */
type StartNavigation = (href: string) => void;

interface NavigationPendingActions {
    startNavigation: StartNavigation;
}

interface NavigationPendingState {
    /** 진행 중인 앱 내 이동의 예상 도착 앱 경로. 없으면 null. */
    pendingHref: string | null;
}

/**
 * 컨텍스트를 **둘로 나눈다** — 동작(`startNavigation`)과 상태(`pendingHref`).
 *
 * 한 값에 둘을 담으면 링크(`LocaleLink`)는 `startNavigation`만 쓰는데도 값 전체를
 * 구독하게 되어, 클릭이 pending을 세우는 순간 **페이지의 모든 링크가 그 클릭 태스크
 * 안에서 다시 렌더**된다(헤더·푸터·목록 카드까지 수백 개 — INP 비용).
 * 동작 컨텍스트의 값은 마운트 동안 바뀌지 않으므로(아래 ref 참고) 링크는
 * pending 변화에 리렌더되지 않는다. `SearchOverlayContext`가 `open`만 값에 두는 것과
 * 같은 원리다.
 */
const NavigationPendingActionsContext = createContext<NavigationPendingActions>(
    { startNavigation: () => {} }
);

const NavigationPendingStateContext = createContext<NavigationPendingState>({
    pendingHref: null,
});

function toAppPath(href: string): string {
    const pathname = new URL(href, 'http://x').pathname;
    return splitLocalePath(pathname).path;
}

/**
 * 앱 안 내비게이션의 "누른 순간" 상태.
 *
 * 내부 링크는 RSC 비용 때문에 대부분 `prefetch={false}`다. 그러면
 * 라우터는 목적지 RSC(종목 라우트 0.9~2.7MB)를 **다 받은 뒤에야** 커밋할 수 있고,
 * 그동안 React는 떠나온 화면을 그대로 들고 있다 — 사용자에겐 "데이터를 다 받고
 * 나서 화면이 바뀌는" 것으로 보였다. 서버 경계(`[locale]/loading.tsx`, 레이아웃
 * 위 Suspense)로 메우면 `[symbol]` 레이아웃의 `notFound()`가 경계 안으로 들어가
 * soft 404(200)가 되고, ISR 응답은 통째로 버퍼링돼 스트리밍 이득도 없다.
 *
 * 그래서 클라이언트에서 클릭 즉시 이 상태를 세우고, 소비처(진행 바, 루트 골격
 * 슬롯, 종목 탭 슬롯)가 곧바로 목적지 모양을 그린다. 서버 렌더·직접 접속에는
 * 관여하지 않는다 — 초기값이 항상 null이다.
 *
 * 종료: 경로가 시작 시점과 달라지면(도착) 렌더 중 조정으로, 뒤로가기(popstate)면
 * 이벤트로 푼다. 쿼리만 바뀌는 이동은 경로가 안 바뀌어 풀 수 없으므로 애초에
 * 세우지 않는다(타임프레임 전환은 자체 pending을 가진다). 같은 이유로 **인증 가드가
 * 지금 경로로 되돌려 보낼 이동**(로그인 상태로 홈에서 `/login` 클릭 등)도 세우지
 * 않는다 — 도착지를 힌트 쿠키로 예측한다. 예측이 빗나가 경로가 안 바뀐 채 끝난
 * 이동은 `PENDING_TIMEOUT_MS`가 푼다.
 */
export function NavigationPendingProvider({
    children,
}: {
    children: ReactNode;
}) {
    const pathname = useAppPathname();
    const [pending, setPending] = useState<PendingNavigation | null>(null);

    if (pending !== null && pending.from !== pathname) {
        setPending(null);
    }

    // 진행 중인 스크롤 복원을 멈추는 함수. 새 이동이 시작되면 그 이동의 스크롤(맨 위로)을 복원이 덮지 않게 멈춘다.
    const cancelRestoreRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        const onPopState = (event: PopStateEvent) => {
            setPending(null);
            cancelRestoreRef.current?.();
            cancelRestoreRef.current = null;
            const savedY = savedScrollOf(event.state);
            if (savedY === null) return;
            // 한 번 쓰고 지운다 — 남겨 두면 나중의 앞으로·뒤로 이동이 이 낡은 위치로 튄다.
            forgetSavedScroll();
            cancelRestoreRef.current = restoreScrollWhenReady(savedY);
        };
        window.addEventListener('popstate', onPopState);
        return () => {
            window.removeEventListener('popstate', onPopState);
            cancelRestoreRef.current?.();
            cancelRestoreRef.current = null;
        };
    }, []);

    useEffect(() => {
        if (pending === null) return;
        const timer = window.setTimeout(() => {
            // 도착하지 못했다. 떠나온 화면이 다시 보이므로 읽던 자리로 되돌린다.
            if (pending.restoreScrollY !== null) {
                window.scrollTo(0, pending.restoreScrollY);
                // 이 항목에 적어 둔 위치는 이제 쓸 일이 없다(같은 항목에 그대로 남아 있다).
                forgetSavedScroll();
            }
            setPending(null);
        }, PENDING_TIMEOUT_MS);
        return () => window.clearTimeout(timer);
    }, [pending]);

    // 시작 판정에 필요한 현재 경로는 ref로 읽는다. `pathname`을 useCallback deps에
    // 두면 이동이 끝날 때마다 함수 참조가 바뀌어 동작 컨텍스트 값이 새로 만들어지고,
    // 그러면 그것만 구독하는 링크 전부가 다시 렌더된다(분리한 의미가 사라진다).
    // 클릭 핸들러는 항상 커밋 뒤에 불리므로 layout effect에서 동기화한 값이 최신이다.
    const pathnameRef = useRef(pathname);
    useLayoutEffect(() => {
        pathnameRef.current = pathname;
    }, [pathname]);

    const startNavigation = useCallback((href: string) => {
        // 뒤로가기 직후의 복원이 아직 돌고 있으면 멈춘다 — 새 이동의 스크롤을 낡은 위치로 덮지 않는다.
        cancelRestoreRef.current?.();
        cancelRestoreRef.current = null;
        const from = pathnameRef.current;
        const target = predictGuardedLanding(
            toAppPath(href),
            readAuthHintCookie()
        );
        if (target === from) {
            // 지금 경로로 가는 클릭은 pending을 세우지 않는다(풀 신호가 없다).
            // 다만 **앞선 이동이 아직 pending이면 그것을 푼다** — /market에서
            // /news를 누른 뒤 도착 전에 /market 링크를 누르면 라우터는 앞선 이동을
            // 버리고 제자리에 남는데, 풀지 않으면 /news 골격이 타임아웃까지 남는다.
            setPending(null);
            return;
        }
        // 루트 슬롯은 떠나온 페이지를 숨기고 골격을 그린다. 길게 스크롤한 상태면
        // 문서가 짧아지며 푸터 근처에 걸려 골격이 안 보이므로 먼저 위로 올린다
        // (도착하면 라우터도 어차피 맨 위로 올린다). 같은 종목의 탭 이동은
        // `[symbol]` 레이아웃 안쪽 슬롯만 바뀌므로 그대로 둔다.
        //
        // 올리는 것은 되돌릴 수 없는 부수효과라 원래 위치를 함께 적어 둔다.
        // 도착한 뒤 뒤로가기로 돌아오면 popstate가 이 항목에 적어 둔 위치로 되돌리고,
        // 타임아웃으로 포기하면 위 effect가 복원한다. 지금 경로로 되돌아오는 클릭(위 분기)은 라우터가
        // 같은 URL로 이동하며 스스로 맨 위로 올리므로 복원하지 않는다.
        const scrollsToTop = !isSameSymbol(target, from);
        const restoreScrollY = scrollsToTop ? window.scrollY : null;
        if (scrollsToTop) {
            // 뒤로가기로 돌아왔을 때 읽던 자리로 가도록 올리기 전 위치를 이 항목에 적는다(`SCROLL_STATE_KEY`).
            rememberScrollForBack(window.scrollY);
            window.scrollTo(0, 0);
        }
        setPending({ href: target, from, restoreScrollY });
    }, []);

    const actions: NavigationPendingActions = useMemo(
        () => ({ startNavigation }),
        [startNavigation]
    );
    const pendingHref = pending?.href ?? null;
    const state: NavigationPendingState = useMemo(
        () => ({ pendingHref }),
        [pendingHref]
    );

    return (
        <NavigationPendingActionsContext.Provider value={actions}>
            <NavigationPendingStateContext.Provider value={state}>
                {children}
            </NavigationPendingStateContext.Provider>
        </NavigationPendingActionsContext.Provider>
    );
}

/**
 * 클릭 순간 pending을 세우는 함수. 참조는 프로바이더 마운트 동안 안정적이고,
 * 이것만 쓰는 소비처는 pending 변화에 리렌더되지 않는다.
 */
export function useStartNavigation(): StartNavigation {
    return useContext(NavigationPendingActionsContext).startNavigation;
}

/** 진행 중인 앱 내 이동의 예상 도착 앱 경로. 없으면 null. */
export function usePendingHref(): string | null {
    return useContext(NavigationPendingStateContext).pendingHref;
}

/** 두 앱 경로가 같은 종목의 라우트인가(종목 밖이면 false). */
function isSameSymbol(a: string, b: string): boolean {
    const symbol = symbolOfAppPath(a);
    return symbol !== null && symbol === symbolOfAppPath(b);
}

/**
 * 루트 page slot이 골격으로 바꿔야 하는 이동이면 그 예상 도착 경로 — 아니면 null.
 *
 * 같은 종목 안의 탭 이동은 뺀다. 그쪽은 `[symbol]` 레이아웃이 헤더·탭을 그대로 둔 채
 * 자기 page slot에서 처리한다(`SymbolTabPendingContext`).
 */
export function usePendingRouteEntry(): string | null {
    const pendingHref = usePendingHref();
    const pathname = useAppPathname();
    if (pendingHref === null || isSameSymbol(pendingHref, pathname)) {
        return null;
    }
    return pendingHref;
}
