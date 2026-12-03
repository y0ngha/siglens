'use client';

import { type RefObject, useEffect, useEffectEvent } from 'react';
import {
    DRAG_RESISTANCE,
    DRAG_THRESHOLD_PX,
    DRAG_TO_HALF_THRESHOLD,
    DRAG_TO_PEEK_THRESHOLD,
    fullSnapRestOffsetPx,
    SNAP_BACK_DURATION,
    SNAP_HALF,
    SNAP_PEEK,
    type SnapPoint,
    VAUL_EASING,
} from '../constants/mobileSheet';
import { captureTransformY } from '../utils/mobileSheetDom';

interface UseMobileSheetDragOptions {
    scrollElRef: RefObject<HTMLDivElement | null>;
    drawerElRef: RefObject<HTMLDivElement | null>;
    isFullSnap: boolean;
    onSnapChange: (snap: SnapPoint) => void;
}

/**
 * FULL 스냅 + scrollTop === 0에서 아래로 스와이프 시 시트를 축소하는 제스처.
 * vaul의 shouldDrag는 아래 방향 드래그를 차단하므로, 별도 터치 핸들러로 스냅 전환을 처리한다.
 * touchmove에서 Drawer.Content의 transform을 직접 조작해 손가락을 따라오는 실시간 피드백을 준다.
 * 리스너는 FULL 스냅일 때만 시트 스크롤 영역에 달고, 언마운트·스냅 변경 시 정리한다.
 *
 * touchstart에서는 시트 스타일을 건드리지 않는다. 시트를 건드리는 건 맨 위에서 아래로
 * `DRAG_THRESHOLD_PX`를 넘겨 드래그로 판정된 뒤뿐이다. 예전에는 맨 위에서 손을 대기만 해도
 * `transition: none`과 현재 transform을 써 넣었는데, 두 가지가 깨졌다.
 * - "AI 분석 보기"로 FULL에 막 도착해 vaul 스냅 애니메이션(0.5s)이 도는 중에 손을 대면 중간 위치가
 *   `transition: none`으로 굳는다. 그 손길이 위로 미는 스크롤이면 드래그가 시작되지 않아 아무도
 *   되돌리지 않으므로, 다음 스냅 전까지 시트가 화면 아래로 일부 밀린 채 남았다.
 * - 스크롤하려는 첫 손길마다 스크롤 영역의 조상에 인라인 스타일을 쓴다. iOS에서 첫 스와이프가
 *   스크롤되지 않던 제보와 맞물리는 지점이라(실기기 확인 전 가설) 판정 전에는 쓰지 않는다.
 * 드래그로 판정된 손길은 touchend·touchcancel에서 반드시 스냅 전환이나 snapBack()으로 끝나므로,
 * 그때 읽은 transform이 애니메이션 중간값이어도 그 위치에 굳지 않는다.
 */
export function useMobileSheetDrag({
    scrollElRef,
    drawerElRef,
    isFullSnap,
    onSnapChange,
}: UseMobileSheetDragOptions): void {
    // 부모가 메모이제이션 없이 콜백을 전달해도 effect가 재마운트되지 않도록 안정 참조를 보장한다.
    const snapToPoint = useEffectEvent((snap: SnapPoint) => {
        onSnapChange(snap);
    });

    useEffect(() => {
        if (!scrollElRef.current || !drawerElRef.current || !isFullSnap) return;

        const scrollEl = scrollElRef.current;
        const drawerEl = drawerElRef.current;

        let startY = 0;
        let startedAtTop = false;
        let isDragging = false;
        let initialTransformY = 0;

        // 드래그를 중단하고 vaul의 FULL 스냅 위치로 부드럽게 복귀한다.
        // activeSnap이 이미 SNAP_FULL이면 React가 리렌더를 건너뛰므로 CSS transition으로 직접 처리한다.
        function snapBack(): void {
            drawerEl.style.transition = `transform ${SNAP_BACK_DURATION} ${VAUL_EASING}`;
            // vaul이 FULL에 두는 자리와 같은 값·같은 형식으로 돌아간다(`fullSnapRestOffsetPx`).
            // initialTransformY(드래그 시작 시점 위치)에는 기대지 않는다.
            drawerEl.style.transform = `translate3d(0, ${fullSnapRestOffsetPx(window.innerHeight)}px, 0)`;
            drawerEl.addEventListener(
                'transitionend',
                () => {
                    if (!isDragging) drawerEl.style.transition = '';
                },
                { once: true }
            );
        }

        function onTouchStart(e: TouchEvent): void {
            // 기록만 한다 — 스타일은 드래그로 판정된 뒤에만 쓴다(훅 JSDoc).
            startY = e.touches[0].clientY;
            startedAtTop = scrollEl.scrollTop <= 0;
            isDragging = false;
        }

        // 드래그 시작 시점의 시트 위치를 잡고 vaul transition을 끈다. 진행 중인 snapBack()·스냅
        // 애니메이션을 그 자리에서 멈춰 손가락을 따라가게 하므로, 반복 스와이프에도 위치가 drift되지 않는다.
        function beginDrag(): void {
            isDragging = true;
            initialTransformY = Math.max(0, captureTransformY(drawerEl));
            drawerEl.style.transition = 'none';
        }

        function onTouchMove(e: TouchEvent): void {
            if (!startedAtTop) return;
            const deltaY = e.touches[0].clientY - startY;

            if (!isDragging) {
                // 위로 미는 손길과 임계값 이하의 흔들림은 브라우저 기본 스크롤에 그대로 맡긴다.
                // 여기서 preventDefault()하면 iOS는 그 터치 전체의 스크롤을 취소한다.
                if (deltaY <= DRAG_THRESHOLD_PX) return;
                // 그 사이 콘텐츠가 스크롤됐다면 맨 위에서 시작한 드래그가 아니다.
                if (scrollEl.scrollTop > 0) {
                    startedAtTop = false;
                    return;
                }
                beginDrag();
            }

            // passive: false로 등록되어 있어 호출 가능하다. 기본 스크롤을 차단한다.
            e.preventDefault();

            // 위로 드래그해도 시트가 시작 위치 위로 올라가지 않도록 0으로 제한한다.
            drawerEl.style.transform = `translateY(${initialTransformY + Math.max(0, deltaY) * DRAG_RESISTANCE}px)`;
        }

        function onTouchEnd(e: TouchEvent): void {
            if (!startedAtTop || !isDragging) return;
            isDragging = false;

            const deltaY = e.changedTouches[0].clientY - startY;
            const vh = window.innerHeight;

            if (deltaY > vh * DRAG_TO_PEEK_THRESHOLD) {
                snapToPoint(SNAP_PEEK);
            } else if (deltaY > vh * DRAG_TO_HALF_THRESHOLD) {
                snapToPoint(SNAP_HALF);
            } else {
                snapBack();
            }
        }

        function onTouchCancel(): void {
            if (isDragging) {
                isDragging = false;
                snapBack();
            }
        }

        scrollEl.addEventListener('touchstart', onTouchStart, {
            passive: true,
        });
        // passive: false — isDragging 진입 후 e.preventDefault() 호출을 허용한다.
        scrollEl.addEventListener('touchmove', onTouchMove, { passive: false });
        scrollEl.addEventListener('touchend', onTouchEnd, { passive: true });
        scrollEl.addEventListener('touchcancel', onTouchCancel, {
            passive: true,
        });

        return () => {
            scrollEl.removeEventListener('touchstart', onTouchStart);
            scrollEl.removeEventListener('touchmove', onTouchMove);
            scrollEl.removeEventListener('touchend', onTouchEnd);
            scrollEl.removeEventListener('touchcancel', onTouchCancel);
            drawerEl.style.transform = '';
            drawerEl.style.transition = '';
        };
    }, [isFullSnap, scrollElRef, drawerElRef]);
}
