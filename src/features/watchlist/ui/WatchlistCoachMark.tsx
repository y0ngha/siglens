'use client';

import { useTranslations } from 'next-intl';
import {
    useCallback,
    useEffect,
    useEffectEvent,
    useRef,
    useState,
} from 'react';
import { cn } from '@/shared/lib/cn';
import { attachCoachMarkPlacement } from '../lib/coachMarkPlacement';

interface WatchlistCoachMarkProps {
    /** 트리거 버튼의 `aria-describedby`가 가리키는 id(AX-2). */
    id: string;
    /** 본 것이 확실한 닫기 — "봤음"을 적어 다시 뜨지 않는다. */
    onDismiss: () => void;
    /** 본 것이 확실하지 않은 닫기 — 이번에만 숨기고 다음 기회에 다시 뜬다. */
    onHide: () => void;
}

/** 안 건드리고 보이는 상태로 이만큼 지나면 스스로 닫힌다(ms). 포인터가 올라가 있거나 탭이 숨은 동안은 멈춘다. */
export const COACH_MARK_AUTO_DISMISS_MS = 6000;
/** 보인 시간이 이보다 짧으면 Esc·스크롤로 닫혀도 "봤음"을 적지 않는다(ms). */
export const COACH_MARK_MIN_SEEN_MS = 1500;
/** 뜬 직후 이 시간 안의 스크롤 입력은 무시한다(ms) — 페이지가 자리 잡는 중의 관성 스크롤이다. */
export const COACH_MARK_SCROLL_GRACE_MS = 400;

/** 사용자가 직접 스크롤하는 키. 프로그램 스크롤(`scroll` 이벤트)은 세지 않는다. */
const SCROLL_KEYS = new Set([
    'ArrowUp',
    'ArrowDown',
    'PageUp',
    'PageDown',
    'Home',
    'End',
    ' ',
]);

/*
 * ☆ 바로 아래, ☆ 오른쪽 끝에 맞춘 작은 툴팁이다. 꼬리(`CARET`)가 ☆ 가운데(오른쪽 끝에서 22px)를 가리킨다 —
 * `right-4`(16px) + 꼬리 반 폭(6px). 폭 상한은 `attachCoachMarkPlacement`가 ☆ 오른쪽 끝과 뷰포트 여백으로 정해
 * `--coach-max-width`로 넘기고, 그 전(`data-placed` 없음)에는 `invisible`이다(DS-6).
 *
 * 면은 페이지와 반대다(`secondary-100` 면 + `secondary-900` 글자): 다크에서는 밝은 말풍선, 라이트에서는 어두운
 * 말풍선이 되어 카드·칩과 헷갈리지 않고 "안내"로 읽힌다. 글자 대비는 다크 16.99:1, 라이트 14.97:1이다.
 *
 * 말풍선은 조작부가 아닌 툴팁 내용이다(`role="tooltip"`, 포커스 받는 요소 없음). 그래도 자기 누름은 스스로 받아
 * 닫히기만 한다 — 걸친 탭 줄 자리를 눌러 그 탭이 열리면 예측할 수 없다. 말풍선 밖의 탭 줄은 그대로 눌린다.
 */
const BUBBLE = cn(
    'invisible absolute top-full right-0 z-50 mt-2 w-max max-w-(--coach-max-width) cursor-pointer rounded-lg bg-secondary-100 px-3 py-1.5 text-xs leading-5 font-medium text-secondary-900 shadow-lg',
    'data-placed:visible',
    'motion-safe:animate-[fade-in_150ms_ease-out]'
);

/** ☆를 가리키는 꼬리. 말풍선과 같은 면의 45° 사각형을 윗변에 반쯤 걸친다. */
const CARET = 'absolute -top-1.5 right-4 size-3 rotate-45 bg-secondary-100';

/**
 * 대화상자·메뉴·목록 상자가 열려 있는가 — 그때의 Esc는 그쪽 것이다. 펼친 아코디언 같은 `aria-expanded`는 보지 않는다
 * (페이지 어딘가에 하나만 펼쳐져 있어도 Esc가 계속 무시된다).
 */
const OVERLAY_SELECTOR =
    '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [aria-modal="true"]';

function isOtherOverlayOpen(bubble: HTMLElement): boolean {
    const overlay = document.querySelector(OVERLAY_SELECTOR);
    return overlay !== null && !bubble.contains(overlay);
}

/**
 * ☆ 아래의 1회 안내 툴팁.
 *
 * - ☆ 토글·말풍선 누름은 본 것이 확실하므로 `onDismiss`("봤음" 기록).
 * - 자동 닫힘은 탭이 보이는 동안(`visibilityState === 'visible'`)·포인터가 올라가 있지 않은 동안만 센다. 다 세면
 *   충분히 본 것이라 `onDismiss`.
 * - Esc·사용자 스크롤(휠·터치 이동·스크롤 키, 뜬 뒤 `COACH_MARK_SCROLL_GRACE_MS` 지나서)은 보인 시간이
 *   `COACH_MARK_MIN_SEEN_MS` 이상일 때만 `onDismiss`, 그보다 짧으면 `onHide`(다음 기회에 다시 뜬다). 다른 메뉴가
 *   열린 동안의 Esc는 무시한다.
 *
 * 말풍선 누름은 `pointerdown`이 아니라 `click`에서 닫는다 — `pointerdown`에서 사라지면 뒤따르는 `click`이 그 자리의
 * 탭으로 떨어진다. 리스너는 요소에 직접 단다(툴팁에 JSX `onClick`을 두지 않는다).
 */
export function WatchlistCoachMark({
    id,
    onDismiss,
    onHide,
}: WatchlistCoachMarkProps) {
    const t = useTranslations('features.watchlist');
    const bubbleRef = useRef<HTMLDivElement | null>(null);
    const dismiss = useEffectEvent(() => onDismiss());
    const hide = useEffectEvent(() => onHide());
    // 자동 닫힘을 멈추는 두 조건. 남은 시간은 멈출 때마다 줄여 둔다.
    const [hovered, setHovered] = useState(false);
    // 코치 마크는 하이드레이션 뒤에만 뜨므로 첫 값을 `document`에서 바로 읽는다.
    const [pageHidden, setPageHidden] = useState(
        () =>
            typeof document !== 'undefined' &&
            document.visibilityState !== 'visible'
    );
    const autoDismissLeftRef = useRef(COACH_MARK_AUTO_DISMISS_MS);

    useEffect(() => {
        if (hovered || pageHidden) return;
        const startedAt = Date.now();
        const timer = setTimeout(dismiss, autoDismissLeftRef.current);
        return () => {
            clearTimeout(timer);
            autoDismissLeftRef.current -= Date.now() - startedAt;
        };
    }, [hovered, pageHidden]);

    // 안정된 ref 콜백 — 렌더마다 새 함수면 React가 해제·재부착하며 자리 계산 리스너를 다시 단다.
    const setBubble = useCallback(
        (el: HTMLDivElement | null): (() => void) | undefined => {
            bubbleRef.current = el;
            return attachCoachMarkPlacement(el);
        },
        []
    );

    useEffect(() => {
        const bubble = bubbleRef.current;
        if (bubble === null) return;
        const mountedAt = Date.now();
        // 보인 시간. 탭이 숨은 동안은 세지 않는다.
        let seenMs = 0;
        let visibleSince: number | null = null;

        const isPageVisible = (): boolean =>
            document.visibilityState === 'visible';
        const seenSoFar = (): number =>
            seenMs + (visibleSince === null ? 0 : Date.now() - visibleSince);
        const closeBySeenTime = (): void => {
            if (seenSoFar() >= COACH_MARK_MIN_SEEN_MS) dismiss();
            else hide();
        };

        const onVisibilityChange = (): void => {
            const visible = isPageVisible();
            setPageHidden(!visible);
            if (visible) {
                if (visibleSince === null) visibleSince = Date.now();
            } else if (visibleSince !== null) {
                seenMs += Date.now() - visibleSince;
                visibleSince = null;
            }
        };
        const onPointerEnter = (): void => setHovered(true);
        const onPointerLeave = (): void => setHovered(false);
        const onClick = (): void => dismiss();
        const onUserScroll = (): void => {
            if (Date.now() - mountedAt < COACH_MARK_SCROLL_GRACE_MS) return;
            closeBySeenTime();
        };
        const onKeyDown = (event: KeyboardEvent): void => {
            if (event.key === 'Escape') {
                if (event.isComposing || isOtherOverlayOpen(bubble)) return;
                closeBySeenTime();
                return;
            }
            if (SCROLL_KEYS.has(event.key)) onUserScroll();
        };

        if (isPageVisible()) visibleSince = mountedAt;
        bubble.addEventListener('pointerenter', onPointerEnter);
        bubble.addEventListener('pointerleave', onPointerLeave);
        bubble.addEventListener('click', onClick);
        document.addEventListener('visibilitychange', onVisibilityChange);
        document.addEventListener('keydown', onKeyDown);
        window.addEventListener('wheel', onUserScroll, { passive: true });
        window.addEventListener('touchmove', onUserScroll, { passive: true });
        return () => {
            bubble.removeEventListener('pointerenter', onPointerEnter);
            bubble.removeEventListener('pointerleave', onPointerLeave);
            bubble.removeEventListener('click', onClick);
            document.removeEventListener(
                'visibilitychange',
                onVisibilityChange
            );
            document.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('wheel', onUserScroll);
            window.removeEventListener('touchmove', onUserScroll);
        };
    }, []);

    return (
        <div ref={setBubble} id={id} role="tooltip" className={BUBBLE}>
            <span aria-hidden="true" className={CARET} />
            <p className="relative">{t('coach.body')}</p>
        </div>
    );
}
