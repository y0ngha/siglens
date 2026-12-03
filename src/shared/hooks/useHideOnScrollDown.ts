'use client';

import { useSyncExternalStore } from 'react';
import { BELOW_LG_MEDIA_QUERY } from '@/shared/config/viewport';

/** 크롬이 뒤집히기 전에 한 방향으로 움직여야 하는 픽셀 — 떨림을 무시한다. */
const SCROLL_DIRECTION_THRESHOLD_PX = 8;
/** 페이지 맨 위 근처에서는 크롬을 항상 보여 준다. */
const ALWAYS_VISIBLE_TOP_PX = 56;
/**
 * 마지막 터치·휠·키 입력 뒤 이 시간 안의 스크롤만 사용자 스크롤로 본다.
 * 손가락을 뗀 뒤 이어지는 iOS 관성 스크롤(≈1–1.5초)을 덮는다.
 */
const USER_SCROLL_WINDOW_MS = 1_500;
const USER_INPUT_EVENTS = [
    'touchstart',
    'touchmove',
    'wheel',
    'keydown',
] as const;

interface ScrollChromeState {
    readonly hidden: boolean;
    readonly belowLg: boolean;
}

const INITIAL_STATE: ScrollChromeState = { hidden: false, belowLg: false };

let state: ScrollChromeState = INITIAL_STATE;
const listeners = new Set<() => void>();
let stopListening: (() => void) | null = null;

function update(next: Partial<ScrollChromeState>): void {
    const merged = { ...state, ...next };
    if (merged.hidden === state.hidden && merged.belowLg === state.belowLg)
        return;
    state = merged;
    for (const listener of listeners) listener();
}

/** 모든 구독자를 위해 window 리스너를 한 번만 단다. */
function startListening(): () => void {
    // `lg` 경계여야 한다 — 호출부가 크롬을 숨기는 경계(`Header.tsx`의
    // `max-lg:-translate-y-full`, `ChatShell.tsx`의 `lg:hidden` 바)와 같아야 하기 때문이다.
    // 호출부는 `true`일 때 요소 전체에 `inert`를 거는데, `inert`는 미디어 쿼리로 범위를
    // 좁힐 수 없다. 데스크톱에서 "숨김"을 보고하면 멀쩡히 보이는 헤더가 조용히 먹통이
    // 된다. `MOBILE_VIEWPORT_MEDIA_QUERY`(md 768px)가 아닌 이유도 같다.
    const mediaQueryList = window.matchMedia(BELOW_LG_MEDIA_QUERY);
    const syncBreakpoint = () => update({ belowLg: mediaQueryList.matches });
    syncBreakpoint();
    mediaQueryList.addEventListener('change', syncBreakpoint);

    let anchorY = window.scrollY;
    let frame = 0;
    let scheduled = false;
    let lastUserInputAt = Number.NEGATIVE_INFINITY;
    // 마지막 터치가 크롬 안에서 시작됐는가. 아래 포커스 가드의 터치판이다 — iOS Safari는 탭한
    // 버튼에 포커스를 주지 않아, 햄버거를 누르는 중에도 `activeElement`가 크롬 밖(body)이다.
    // 휠·키 입력은 터치가 아니므로 이 표시를 지운다(키보드 스크롤은 포커스 가드가 맡는다).
    let touchStartedInChrome = false;
    // 마지막 입력이 키보드였는가. 포커스 가드는 키보드 사용자를 위한 것이다 — 드로어·검색 오버레이를
    // 닫을 때 코드가 트리거에 `.focus()`를 돌려주는데, iOS Safari는 이후 본문을 탭해도 포커스를 옮기지
    // 않는다. 입력 종류를 보지 않으면 터치 사용자에게서 헤더가 다시는 숨지 않는다.
    let lastInputWasKeyboard = false;
    const markUserInput = (event: Event) => {
        lastUserInputAt = performance.now();
        lastInputWasKeyboard = event.type === 'keydown';
        if (event.type !== 'touchstart') {
            if (event.type === 'wheel' || event.type === 'keydown')
                touchStartedInChrome = false;
            return;
        }
        touchStartedInChrome =
            event.target instanceof Element &&
            event.target.closest('[data-scroll-chrome]') !== null;
        // 미끄러져 나가는 중인(아직 `inert`가 아닌) 크롬을 누르면 숨김을 거둔다. 그대로 두면 그 탭으로
        // 연 드로어 아래에서 크롬이 마저 빠져 `inert`가 되고, 드로어를 닫아도 숨은 채이며 포커스는
        // `inert`인 트리거로 돌아간다. 다 빠져나간 크롬은 `inert`라 이 터치를 받지 못한다.
        if (touchStartedInChrome && state.hidden) {
            update({ hidden: false });
            anchorY = window.scrollY;
        }
    };
    // 크롬을 숨길 수 없는 자리인가 — 맨 위 근처이거나, 문서가 짧아 맨 위 띠를 벗어날 만큼
    // 스크롤할 수 없을 때. 뒤쪽이 없으면 숨긴 크롬을 되돌릴 방법이 없다: 상태를 "보임"으로
    // 돌리는 것은 창 스크롤뿐인데, 대화 화면처럼 창이 아니라 안쪽 목록이 스크롤되는 페이지에서는
    // 사용자가 창을 위로 끌어올릴 수 없어 헤더가 `inert`인 채로 남는다.
    const mustShow = (y: number): boolean =>
        y < ALWAYS_VISIBLE_TOP_PX ||
        document.documentElement.scrollHeight - window.innerHeight <
            ALWAYS_VISIBLE_TOP_PX;
    const evaluate = () => {
        scheduled = false;
        // `<body>`가 `position: fixed`면 스크롤 잠금 중이다(iOS Safari에서 vaul 서랍이 열릴 때 —
        // 대화 목록 서랍). 그동안 `scrollY`는 0이고, 잠금을 풀며 원래 위치로 `scrollTo`한다.
        // 그 복원 스크롤이 서랍을 연 탭의 사용자 입력 창(1.5초) 안에 들어와 "아래로 스크롤"로
        // 세어졌다 — Safari는 탭한 버튼에 포커스를 주지 않아 아래 포커스 가드도 막지 못했다.
        // 잠금 중의 위치는 무시하고 기준점도 옮기지 않아, 복원 스크롤은 이동 0으로 끝난다.
        if (document.body.style.position === 'fixed') return;
        const y = window.scrollY;
        if (mustShow(y)) {
            update({ hidden: false });
            anchorY = y;
            return;
        }
        if (performance.now() - lastUserInputAt > USER_SCROLL_WINDOW_MS) {
            // 프로그램이 일으킨 스크롤(스트리밍 중 자동 고정)은 상태를 바꾸지 않고
            // 따라가기만 해서, 다음 사용자 제스처가 여기서부터 거리를 잰다.
            anchorY = y;
            return;
        }
        const delta = y - anchorY;
        if (Math.abs(delta) < SCROLL_DIRECTION_THRESHOLD_PX) return;
        // `inert`가 걸린 요소 안에 포커스가 있으면 포커스가 풀린다. 사용자가 크롬 안의
        // 컨트롤(드로어 트리거, 헤더 링크)을 쓰는 도중에 숨기면 포커스를 빼앗게 되므로,
        // 아래로 스크롤해도 포커스가 크롬 밖에 있을 때만 숨긴다.
        // 터치도 같다: 크롬 안에서 시작한 터치 뒤의 스크롤(앞선 플릭의 관성, 탭하며 살짝 끌림)로
        // 숨기면 touchstart와 click 사이에 크롬이 빠져 그 탭이 사라진다.
        // 막은 이동도 기준점은 옮긴다 — 그대로 두면 다음 제스처가 낡은 기준점에서 재, 위로 스크롤하는
        // 중에도 "아래로"로 읽혀 크롬이 숨는다.
        if (
            delta > 0 &&
            (touchStartedInChrome ||
                (lastInputWasKeyboard &&
                    document.activeElement?.closest('[data-scroll-chrome]')))
        ) {
            anchorY = y;
            return;
        }
        update({ hidden: delta > 0 });
        anchorY = y;
    };
    const onScroll = () => {
        if (scheduled) return;
        scheduled = true;
        frame = requestAnimationFrame(evaluate);
    };
    // 뷰포트 크기가 바뀌면(키보드가 닫힘, 주소창, 회전) 스크롤 이벤트 없이도 문서가 짧아지거나
    // 맨 위로 돌아올 수 있다. 그때 숨긴 크롬을 되돌린다 — 여기서는 숨기지 않는다.
    const onResize = () => {
        if (document.body.style.position === 'fixed') return;
        const y = window.scrollY;
        if (!mustShow(y)) return;
        update({ hidden: false });
        anchorY = y;
    };
    const { visualViewport } = window;
    for (const type of USER_INPUT_EVENTS)
        window.addEventListener(type, markUserInput, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    visualViewport?.addEventListener('resize', onResize);

    return () => {
        mediaQueryList.removeEventListener('change', syncBreakpoint);
        for (const type of USER_INPUT_EVENTS)
            window.removeEventListener(type, markUserInput);
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onResize);
        visualViewport?.removeEventListener('resize', onResize);
        if (scheduled) cancelAnimationFrame(frame);
    };
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    if (stopListening === null) stopListening = startListening();
    return () => {
        listeners.delete(listener);
        if (listeners.size > 0 || stopListening === null) return;
        stopListening();
        stopListening = null;
        state = INITIAL_STATE;
    };
}

// 리스너를 무시한다: 비활성 호출부는 window를 구독하지 않는다.
const subscribeNothing =
    (_onStoreChange: () => void): (() => void) =>
    () => {};
const getSnapshot = (): ScrollChromeState => state;
const getServerSnapshot = (): ScrollChromeState => INITIAL_STATE;

/**
 * 창이 아래로 스크롤되는 동안 `true`, 다시 위로 스크롤하거나 맨 위 근처면 `false`.
 * "내려갈 때 헤더를 숨기고 올릴 때 되돌린다" — 폰에서는 대화에 높이를 내주되 살짝
 * 위로 튕기면 내비게이션이 다시 나타난다.
 *
 * 창 스크롤만 본다. 창이 아니라 안쪽 목록이 스크롤되는 화면(대화 화면의 `MessageList`)이나
 * 문서가 짧아 맨 위 띠를 벗어날 수 없는 화면에서는 늘 "보임"이다 — 거기서 숨기면 사용자가 되돌릴
 * 창 스크롤이 없다.
 *
 * 사용자 입력에 이어진 스크롤만 상태를 뒤집는다. 대화록은 토큰이 스트리밍될 때마다
 * `scrollIntoView`로 맨 아래에 붙는데 이것도 창을 움직이므로, 이를 "아래로 스크롤"로
 * 세면 답변마다 헤더가 사라진다.
 *
 * `lg` 이상에서는 항상 `false` — `BELOW_LG_MEDIA_QUERY` 참고.
 *
 * **모든 호출부가 상태 하나를 공유한다.** 사이트 헤더(메인·ai 레이아웃)와 ChatShell의
 * 대화 바는 함께 움직여야 하는데 마운트 시점이 다르다: 대화를 바꿀 때마다 ChatShell은
 * 다시 마운트되지만 헤더는 그대로다. 인스턴스별 상태면 새 바가 "보임"으로 시작해 아직
 * "숨김"인 헤더 아래에서 위에 아무것도 없이 대화록 위에 떠 있게 된다. 모듈 수준 스토어를
 * `useSyncExternalStore`로 읽으면 늦게 구독한 쪽도 현재 값을 받는다.
 */
export function useHideOnScrollDown({
    enabled = true,
}: { enabled?: boolean } = {}): boolean {
    const { hidden, belowLg } = useSyncExternalStore(
        // A disabled caller attaches no listeners.
        enabled ? subscribe : subscribeNothing,
        enabled ? getSnapshot : getServerSnapshot,
        getServerSnapshot
    );
    return enabled && hidden && belowLg;
}
