'use client';

import { useCallback, useState } from 'react';

/** 분석 시트 PEEK 띠를 엄지로 잡을 수 있는 최소 높이(px, DESIGN.md#DS-23). */
export const PEEK_BAND_MIN_PX = 44;

interface PeekBandTooThin {
    /** 띠가 `PEEK_BAND_MIN_PX`보다 얇아 띠로는 시트를 열기 어려운가. 재기 전에는 `false`다. */
    isThin: boolean;
    /**
     * 띠 높이를 따라가는 탐침 요소에 붙인다. 탐침의 높이는 차트 예약과 같은 식(`PEEK_RESERVE_CSS`)이어야 한다 —
     * 그 식이 실제 띠 높이를 툴바 상태(svh·dvh)와 함께 따라간다(`constants/mobileSheet.ts`).
     */
    probeRef: (el: HTMLElement | null) => (() => void) | undefined;
}

/**
 * 모바일 분석 시트의 PEEK 띠가 너무 얇아졌는지 잰다. iOS 툴바가 접혀 `dvh > svh`가 되면 띠가 0으로 수렴하는데
 * (`PEEK_RESERVE_CSS` JSDoc), 그때만 h1 줄의 "분석 전체 보기" 버튼이 대신 시트를 연다. 평소에는 띠의 같은
 * 버튼과 겹쳐서 숨긴다. 탐침의 크기 변화(툴바 접힘·회전)는 `ResizeObserver`로 따라간다.
 */
export function usePeekBandTooThin(): PeekBandTooThin {
    const [isThin, setIsThin] = useState(false);
    const probeRef = useCallback(
        (el: HTMLElement | null): (() => void) | undefined => {
            if (el === null) return undefined;
            const measure = (): void =>
                setIsThin(el.getBoundingClientRect().height < PEEK_BAND_MIN_PX);
            measure();
            if (typeof ResizeObserver === 'undefined') return undefined;
            const observer = new ResizeObserver(measure);
            observer.observe(el);
            return () => observer.disconnect();
        },
        []
    );
    return { isThin, probeRef };
}
