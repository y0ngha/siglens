'use client';

import { type RefObject, useEffect, useEffectEvent } from 'react';
import { isPopoverBackdrop } from '@/shared/lib/popoverBackdrop';

/**
 * `refs` 중 어느 요소에도 속하지 않는 곳에서 `pointerdown`이 일어나면 `handler`를 부른다.
 * `enabled`가 `false`인 동안은 문서 리스너를 달지 않는다.
 *
 * 모바일 `PopoverSurface` 백드롭 요소 자체를 누른 `pointerdown`은 바깥으로 치지 않는다(백드롭 안의
 * 패널은 평소대로 판정한다). 여기서 닫으면 백드롭이 `pointerdown` 시점에 사라지고, 뒤따르는 `click`이 그 자리 아래의 요소(대개 팝오버를 연 트리거)로
 * 가서 `toggle`이 팝오버를 다시 연다. 백드롭 탭은 백드롭이 `click`에서 직접 닫는다.
 */
export function useOnClickOutside(
    refs: RefObject<HTMLElement | null> | RefObject<HTMLElement | null>[],
    handler: (event: PointerEvent) => void,
    { enabled = true }: { enabled?: boolean } = {}
): void {
    const handlePointerDown = useEffectEvent((event: PointerEvent) => {
        const refsArray = Array.isArray(refs) ? refs : [refs];
        const target = event.target;
        if (isPopoverBackdrop(target)) return;
        // `contains()`는 Node만 받는다. Node가 아닌 타깃(window 등)은 어느 ref 안도 아니다.
        const isOutside = refsArray.every(
            ref => !(target instanceof Node && ref.current?.contains(target))
        );
        if (isOutside) handler(event);
    });

    useEffect(() => {
        if (!enabled) return;
        document.addEventListener('pointerdown', handlePointerDown);
        return () =>
            document.removeEventListener('pointerdown', handlePointerDown);
    }, [enabled]);
}
