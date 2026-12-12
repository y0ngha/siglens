'use client';

import { type MouseEvent, type PointerEvent, useRef } from 'react';

interface BackdropDismissHandlers {
    readonly onPointerDown: (event: PointerEvent<HTMLElement>) => void;
    readonly onClick: (event: MouseEvent<HTMLElement>) => void;
}

/**
 * 배경(오버레이)을 눌러 닫는 핸들러. 누름(`pointerdown`)과 뗌(`click`)이 **둘 다** 배경 자신일 때만 닫는다.
 *
 * `click`의 target만 보면 패널 안에서 누르고 배경에서 뗀 경우(입력 칸의 글자를 드래그로 고르다 바깥으로 나간 경우)에도
 * 닫힌다: 누른 곳과 뗀 곳이 다르면 브라우저가 둘의 가장 가까운 공통 조상, 곧 배경에 `click`을 보내기 때문이다.
 *
 * `detail === 0`은 포인터 없이 만들어진 click이다(스크린리더 활성화, 프로그램 click). 앞선 pointerdown이 없어도 배경을
 * 직접 누른 것이므로 닫는다.
 */
export function useBackdropDismiss(
    onDismiss: () => void
): BackdropDismissHandlers {
    const pressedBackdropRef = useRef(false);
    return {
        onPointerDown: event => {
            pressedBackdropRef.current = event.target === event.currentTarget;
        },
        onClick: event => {
            const pressedBackdrop = pressedBackdropRef.current;
            pressedBackdropRef.current = false;
            if (event.target !== event.currentTarget) return;
            if (pressedBackdrop || event.detail === 0) onDismiss();
        },
    };
}
