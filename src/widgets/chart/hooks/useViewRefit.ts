'use client';

import type { IChartApi } from 'lightweight-charts';
/**
 * 선 이름 자리, 켜진 작도, 구름, 차트 폭이 바뀌면 보이는 구간을 다시 맞추는 훅.
 */
import { useEffect, useRef, type RefObject } from 'react';
import {
    fitInitialView,
    isDrawingInView,
    type InitialView,
    type ViewInput,
} from '../utils/initialView';

interface UseViewRefitParams extends ViewInput {
    chartRef: RefObject<IChartApi | null>;
    initialView: InitialView;
    /** 선 이름을 위해 비운 오른쪽 여백(px, `useRightGutter`). */
    rightGutter: number;
    /** 마지막 봉보다 앞선 날짜까지 그리는 일목균형표 구름이 켜졌는가. */
    hasFutureCloud: boolean;
    /**
     * 사용자가 밀거나 확대했는가(`useChartSync.isUserAdjustedView`). 이 기록이 없는 차트(답변 속 차트)는 확대해 둔 것을 되돌릴 수
     * 있어, 폭을 처음 잰 뒤로는 켠 작도가 안 보일 때만 맞춘다.
     */
    isViewAdjusted?: () => boolean;
    /** 새로 맞춰 조정 기록을 지울 때 부른다(`useChartSync.resetUserAdjustedView`). */
    onViewAdjustmentReset?: () => void;
}

/**
 * 사용자가 움직이기 전에는 늘 맞춘 화면이다. 분석이 와서 선 이름 자리가 생기거나, 작도나 구름을 켜고 끄거나, 폭이 바뀌면 다시
 * 맞춘다. 움직인 뒤에는 보던 자리를 지키되, 새로 켠 작도가 다 보이지 않으면 맞춘다. 봉이 바뀔 때의 맞춤은 `useCandlestickData`가
 * 한다.
 *
 * 여백을 시간축에 적용하는 `useRightGutter`보다 뒤에 부른다.
 */
export function useViewRefit({
    chartRef,
    initialView,
    barCount,
    containerWidth,
    drawnStarts,
    rightGutter,
    hasFutureCloud,
    isViewAdjusted,
    onViewAdjustmentReset,
}: UseViewRefitParams): void {
    const previousRef = useRef({ containerWidth, drawnStarts });

    useEffect(() => {
        const previous = previousRef.current;
        previousRef.current = { containerWidth, drawnStarts };
        const chart = chartRef.current;
        // 폭을 재기 전에는 `useCandlestickData`가 맞춘 것을 그대로 둔다.
        if (chart === null || containerWidth === 0) return;
        const input = { barCount, containerWidth, drawnStarts };
        const isUntouched =
            previous.containerWidth === 0 || isViewAdjusted?.() === false;
        const turnedOn = new Map(
            [...drawnStarts].filter(([key]) => !previous.drawnStarts.has(key))
        );
        if (
            !isUntouched &&
            isDrawingInView(chart, { ...input, drawnStarts: turnedOn })
        ) {
            return;
        }
        onViewAdjustmentReset?.();
        fitInitialView(chart, { view: initialView, ...input });
        // `rightGutter`와 `hasFutureCloud`는 본문이 읽지 않고 재실행 트리거로만 쓴다(값은 시간축에서 읽는다).
    }, [
        chartRef,
        initialView,
        barCount,
        containerWidth,
        drawnStarts,
        rightGutter,
        hasFutureCloud,
        isViewAdjusted,
        onViewAdjustmentReset,
    ]);
}
