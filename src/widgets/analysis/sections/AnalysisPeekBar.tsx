'use client';

import { useTranslations } from 'next-intl';
import { useRef, type MouseEvent, type PointerEvent } from 'react';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';

/**
 * 손가락이 이만큼 넘게 움직였으면 탭이 아니라 시트 드래그로 본다(px). 시트 본문을 끄는 손길도 이 바 위에서
 * 시작하는데, 마우스 포인터는 끌고 놓아도 같은 요소에서 `click`이 나므로 그 클릭을 "열기"로 읽지 않는다.
 */
const TAP_SLOP_PX = 8;

interface AnalysisPeekBarProps {
    /** 시트를 끝까지 연다. */
    onOpen: () => void;
}

/**
 * 모바일 차트 탭 시트의 PEEK 띠에 보이는 채움 버튼 "분석 전체 보기". 시트는 상세 분석을 여는 자리다.
 *
 * 예전에는 이 바에 추세와 저항·지지가 함께 있었는데, 지금은 같은 판정 한 줄과 가격 세 줄이 차트 위 본문
 * (`ConclusionStrip`)에 있어 여기서는 뺐다 — 띠에 같은 값이 두 번 보이지 않게 한다.
 *
 * 시트가 HALF·FULL로 펼쳐지면 숨는다(`in-data-[sheet-expanded]:hidden`, `MobileAnalysisSheet`의
 * `data-sheet-expanded`). 펼친 시트에는 "한눈에 보기" 카드부터 상세가 바로 이어진다.
 *
 * 탭과 드래그를 가른다: 바 위에서 시작한 손길도 vaul 시트 드래그가 되므로, 누른 자리에서
 * `TAP_SLOP_PX`보다 멀리 움직인 뒤의 클릭은 버린다. 판정은 `pointerup`에서 끝내고 누른 자리는 그때 지운다.
 * 터치 드래그는 `click` 없이 `pointercancel`로 끝나므로 `pointercancel`·`lostpointercapture`에서도 지운다 —
 * 남겨 두면 다음 키보드 클릭이 드래그로 읽혀 삼켜진다. 키보드·스위치 클릭(`event.detail === 0`)은 좌표를 보지 않고 연다.
 */
export function AnalysisPeekBar({ onOpen }: AnalysisPeekBarProps) {
    const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
    const draggedRef = useRef(false);
    const t = useTranslations('widgets.analysis.peekBar');

    const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
        pointerStartRef.current = { x: event.clientX, y: event.clientY };
        draggedRef.current = false;
    };
    // 손을 뗀 자리에서 판정을 끝내고 누른 자리는 지운다 — 뒤따르는 `click`은 판정 결과(`draggedRef`)만 읽는다.
    const handlePointerUp = (event: PointerEvent<HTMLButtonElement>) => {
        const start = pointerStartRef.current;
        pointerStartRef.current = null;
        draggedRef.current =
            start !== null &&
            Math.hypot(event.clientX - start.x, event.clientY - start.y) >
                TAP_SLOP_PX;
    };
    // 터치 드래그는 `click` 없이 여기서 끝난다. 아무것도 남기지 않아야 다음 키보드 클릭이 삼켜지지 않는다.
    const resetPointer = () => {
        pointerStartRef.current = null;
        draggedRef.current = false;
    };
    const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
        const dragged = draggedRef.current;
        draggedRef.current = false;
        // `detail === 0`: 키보드·스위치 클릭. 포인터 판정과 무관하게 연다.
        if (event.detail !== 0 && dragged) return;
        onOpen();
    };

    return (
        <button
            type="button"
            data-analysis-peek=""
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={resetPointer}
            onLostPointerCapture={resetPointer}
            onClick={handleClick}
            className={cn(
                BUTTON_PRIMARY,
                'mb-3 min-h-11 w-full touch-manipulation px-4 text-sm in-data-[sheet-expanded]:hidden'
            )}
        >
            {t('open')}
        </button>
    );
}
