'use client';

import { type MouseEvent, type PointerEvent, useRef } from 'react';
import { isBackdropDismissClick } from '@/shared/lib/backdropDismiss';

interface BackdropDismissHandlers {
    readonly onPointerDown: (event: PointerEvent<HTMLElement>) => void;
    readonly onClick: (event: MouseEvent<HTMLElement>) => void;
}

/** 배경(오버레이)을 눌러 닫는 핸들러. 닫을지는 `isBackdropDismissClick`이 정한다(누름과 뗌이 둘 다 배경일 때만). */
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
            if (
                isBackdropDismissClick({
                    pressedBackdrop,
                    clickedBackdrop: event.target === event.currentTarget,
                    detail: event.detail,
                })
            ) {
                onDismiss();
            }
        },
    };
}
