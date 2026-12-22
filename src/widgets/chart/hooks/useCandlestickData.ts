'use client';

import type { Bar, ImpulseColor } from '@y0ngha/siglens-core';
import type {
    IChartApi,
    ISeriesApi,
    ITimeScaleApi,
    Time,
    UTCTimestamp,
} from 'lightweight-charts';
/**
 * 캔들 시리즈 데이터 동기화와 시간축 맞춤 훅 — 봉이 바뀌면 캔들을 다시 채우고 시간축을 맞춘다. 같은 종목·봉 주기의 봉이
 * 새로 오거나 시간외 봉이 늦게 도착한 것이면 사용자가 보던 자리를 지킨다.
 */
import { type RefObject, useEffect, useRef } from 'react';
import { buildCandlestickDataWithExtended } from '../utils/extendedBarsDisplay';
import {
    fitInitialView,
    type DrawnStarts,
    type InitialView,
} from '../utils/initialView';
import {
    restoreVisibleView,
    snapshotVisibleView,
    type VisibleViewSnapshot,
} from '../utils/visibleViewSnapshot';

interface UseCandlestickDataParams {
    chartRef: RefObject<IChartApi | null>;
    containerRef: RefObject<HTMLDivElement | null>;
    seriesRef: RefObject<ISeriesApi<'Candlestick', UTCTimestamp> | null>;
    /** 어떤 봉들인가(종목과 봉 주기). 같은 값이면 봉이 새로 와도 새 차트가 아니라 갱신이다. */
    seriesKey: string;
    /** 맞출 때 보일 구간. */
    initialView: InitialView;
    /** 켜진 작도의 시작 시각. 맞출 때 그 시작점까지 보인다. */
    drawnStarts: DrawnStarts;
    /** 정규장 봉. */
    bars: Bar[];
    /** 프리·애프터마켓 봉. */
    extendedBars: Bar[];
    elderImpulse: (ImpulseColor | null)[];
    /** Elder Impulse 색을 캔들에 입힐지. */
    showElderImpulse: boolean;
    /** 사용자가 두 차트 중 어느 쪽이든 밀거나 확대했는가(`useChartSync.isUserAdjustedView`). */
    isViewAdjusted?: () => boolean;
    /** 맞춤이 새로 일어나 조정 기록을 지울 때 부른다(`useChartSync.resetUserAdjustedView`). */
    onViewAdjustmentReset?: () => void;
}

/**
 * 사용자가 밀거나 확대해 둔 자리를 지킨다. 못 지키면 `false`다(호출부가 새로 맞춘다).
 *
 * 마지막 봉을 보던 중에 정규장 봉이 새로 오면 라이브러리가 새 마지막 봉을 같은 자리에 놓으므로 그대로 둔다 — 시각으로 되돌리면 새
 * 봉이 화면 밖으로 밀린다. 그 밖에는(지난 봉을 보는 중, 시간외 봉이 끼어듦) 같은 봉이 계속 보이게 시각으로 되돌린다.
 */
function keepUserView(
    timeScale: ITimeScaleApi<Time>,
    before: VisibleViewSnapshot | null,
    isRegularRefresh: boolean
): boolean {
    if (isRegularRefresh && timeScale.scrollPosition() >= 0) return true;
    return before !== null && restoreVisibleView(timeScale, before);
}

/** 캔들 데이터를 채우고 시간축을 맞춘다. 사용자가 밀거나 확대한 뒤의 갱신이면 보던 자리를 지킨다. */
export function useCandlestickData({
    chartRef,
    containerRef,
    seriesRef,
    seriesKey,
    initialView,
    drawnStarts,
    bars,
    extendedBars,
    elderImpulse,
    showElderImpulse,
    isViewAdjusted,
    onViewAdjustmentReset,
}: UseCandlestickDataParams): void {
    // 데이터를 바꾸기 직전의 보던 자리(`snapshotVisibleView` JSDoc).
    const viewBeforeDataRef = useRef<VisibleViewSnapshot | null>(null);
    const lastFitRef = useRef<{ bars: Bar[]; seriesKey: string } | null>(null);
    const latestRef = useRef({
        isViewAdjusted,
        onViewAdjustmentReset,
        initialView,
        drawnStarts,
        seriesKey,
    });
    useEffect(() => {
        latestRef.current = {
            isViewAdjusted,
            onViewAdjustmentReset,
            initialView,
            drawnStarts,
            seriesKey,
        };
    });

    useEffect(() => {
        if (!seriesRef.current || !chartRef.current) return;

        // setData가 보이는 범위를 동기로 밀어내므로 그 전에 보던 자리를 찍어 둔다.
        viewBeforeDataRef.current = snapshotVisibleView(
            chartRef.current.timeScale()
        );
        seriesRef.current.setData(
            buildCandlestickDataWithExtended(
                bars,
                extendedBars,
                elderImpulse,
                showElderImpulse
            )
        );
    }, [
        chartRef,
        seriesRef,
        bars,
        extendedBars,
        elderImpulse,
        showElderImpulse,
    ]);

    // 시간축 맞춤. 첫 렌더, 종목·봉 주기 전환, 봉 갱신, 시간외 봉의 도착·토글에서 돈다 — Elder Impulse 토글로 setData가
    // 재실행돼도 줌·스크롤이 초기화되지 않도록 의존성은 봉 배열뿐이다.
    // 같은 종목·봉 주기에서 봉만 새로 온 것이면(첫 조작 뒤의 재조회, 시간외 봉 도착) 사용자가 이미 밀거나 확대했을 때 맞추지 않는다.
    // 처음 화면이 최근 봉만 보이므로, 지난 봉을 보려고 민 자리가 첫 조작 직후의 재조회로 튀면 안 된다.
    useEffect(() => {
        const chart = chartRef.current;
        if (!chart) return;
        const previous = lastFitRef.current;
        const latest = latestRef.current;
        lastFitRef.current = { bars, seriesKey: latest.seriesKey };
        if (
            previous?.seriesKey === latest.seriesKey &&
            latest.isViewAdjusted?.() === true &&
            keepUserView(
                chart.timeScale(),
                viewBeforeDataRef.current,
                previous.bars !== bars
            )
        ) {
            return;
        }
        latest.onViewAdjustmentReset?.();
        fitInitialView(chart, {
            view: latest.initialView,
            barCount: bars.length + extendedBars.length,
            containerWidth: containerRef.current?.clientWidth ?? 0,
            drawnStarts: latest.drawnStarts,
        });
        // 의존성은 **그려지는 봉을 바꾸는 두 입력**이다: 정규장 봉(`bars`)과 시간외 봉(`extendedBars`, 도착·토글).
        // 나머지는 실행 시점의 값만 있으면 되어 ref로 읽는다.
    }, [chartRef, containerRef, bars, extendedBars]);
}
