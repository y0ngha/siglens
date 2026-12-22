'use client';

import type { Bar, ChartOverlay } from '@y0ngha/siglens-core';
/**
 * AI 작도(`chartOverlays`) → 가격 차트에 그릴 선 스펙 계산 훅. 패턴 팔레트·레벨 제목 문구·
 * 꺼진/강조 항목·도달 판정을 묶어 화면용 스펙과 여백 계산용 제목 목록을 함께 낸다.
 */
import { useMemo } from 'react';
import {
    buildOverlayLineSpecs,
    hasDrawnLevels,
    overlayColorFor,
    type OverlayLineSpec,
} from '@/entities/analysis/lib/chartOverlays/chartOverlayUtils';
import { levelTitleFor } from '@/entities/analysis/lib/chartOverlays/levelTitle';
import {
    patternLabelsByKey,
    patternPaletteByKey,
    type OverlayMenuItem,
} from '@/entities/analysis/lib/chartOverlays/overlayItems';
import {
    isReachedTarget,
    isReferenceTarget,
} from '@/entities/analysis/lib/chartOverlays/reachedLevel';
import { barTimesOf } from '@/entities/analysis/lib/overlayAlignment';
import { CHART_COLORS } from '@/shared/lib/chartColors';
import { CHART_OVERLAY_COLORS } from '@/shared/lib/chartOverlayStyle';
import type { DrawnStarts } from '../utils/initialView';
import { useLevelTitleTexts } from './useLevelTitleTexts';

interface UseChartOverlaySpecsParams {
    chartOverlays: ChartOverlay[];
    /** 패턴 오버레이의 스킬별 색 — `sourceRef → renderConfig.color`. */
    overlayColors: Record<string, string>;
    overlayItems: readonly OverlayMenuItem[];
    hiddenOverlayKeys: ReadonlySet<string>;
    highlightedOverlayKey: string | null;
    /** 정규장 봉 — 작도가 봉에 맞는지, 마지막 종가로 지나간 목표인지 판정한다. */
    bars: Bar[];
    /** RSI 패인 인덱스. 꺼져 있으면 null(RSI 다이버전스 작도를 그리지 않는다). */
    rsiPaneIndex: number | null;
    /** 수평 레벨 오른쪽 연장 — 사용자 설정. */
    extendLevelsRight: boolean;
    /**
     * 목표선을 "참고 목표"로 흐리게 그릴 패턴 카드의 `sourceRef` — 위약 대비 우위가 확인되지
     * 않은 카드(`isTargetReferenceOnly`). 판정은 카드 본문과 같은 함수로 호출부가 내린다.
     */
    referenceOnlyKeys: ReadonlySet<string>;
}

interface UseChartOverlaySpecsReturn {
    /** 화면에 그릴 스펙(강조 반영). */
    specs: OverlayLineSpec[];
    /**
     * 레벨 제목 전체 목록(강조 제외) — 오른쪽 여백 계산용. 보이는 라벨로 재면 hover마다
     * 여백이 늘었다 줄며 `rightOffsetPixels`가 스크롤을 끝으로 되돌려 차트가 흔들린다.
     */
    levelTitles: string[];
    /** 켜진 작도 항목마다 선이 시작하는 가장 이른 시각(epoch 초). */
    drawnStarts: DrawnStarts;
    /** 연장할 수평 레벨이 하나라도 그려지는가 — "오른쪽 연장" 설정 노출 여부. */
    hasExtendableLevels: boolean;
    /** 패턴 항목별 팔레트 색 — 메뉴 항목 색 점과 같은 값. */
    patternPalette: ReadonlyMap<string, string>;
}

/** 작도·꺼짐/강조 상태·봉으로 화면 스펙, 여백용 제목 목록, 연장 가능 여부, 패턴 팔레트를 계산한다. */
export function useChartOverlaySpecs({
    chartOverlays,
    overlayColors,
    overlayItems,
    hiddenOverlayKeys,
    highlightedOverlayKey,
    bars,
    rsiPaneIndex,
    extendLevelsRight,
    referenceOnlyKeys,
}: UseChartOverlaySpecsParams): UseChartOverlaySpecsReturn {
    const levelTexts = useLevelTitleTexts();
    const patternLabels = useMemo(
        () => patternLabelsByKey(overlayItems),
        [overlayItems]
    );
    // 패턴이 둘 이상이면 항목마다 팔레트 색 — 스킬 색(상승/하락/중립)만으로는 같은 방향
    // 패턴끼리 겹친다. 테마 토글은 차트를 remount하므로 마운트 시점 테마 값으로 충분하다.
    const patternPalette = useMemo(
        () =>
            patternPaletteByKey(overlayItems, [
                CHART_COLORS.overlayPattern1,
                CHART_COLORS.overlayPattern2,
                CHART_COLORS.overlayPattern3,
                CHART_COLORS.overlayPattern4,
                CHART_COLORS.overlayPattern5,
                CHART_COLORS.overlayPattern6,
            ]),
        [overlayItems]
    );

    const barTimes = useMemo(() => barTimesOf(bars), [bars]);
    // 정규장 봉 시각(오름차순) — 기울어진 작도를 이 봉마다 펼쳐 시간외 봉이 낀 축에서도 core 선과 맞춘다.
    const barTimeline = useMemo(() => bars.map(b => b.time), [bars]);
    const lastBarTime = bars.at(-1)?.time ?? 0;
    // 지나간 목표선 판정의 기준 — 마지막 봉의 종가(장중이면 진행 중인 봉).
    const lastClose = bars.at(-1)?.close ?? null;

    const hasExtendableLevels = useMemo(
        () =>
            hasDrawnLevels(chartOverlays, {
                hiddenKeys: hiddenOverlayKeys,
                barTimes,
                lastBarTime,
            }),
        [chartOverlays, hiddenOverlayKeys, barTimes, lastBarTime]
    );

    // 강조 항목만 인자로 뺀다 — 같은 입력에서 화면 스펙과 여백용 제목 목록을 둘 다 뽑는다.
    const buildSpecs = useMemo(
        () => (highlightedKey: string | null) =>
            buildOverlayLineSpecs(chartOverlays, {
                hiddenKeys: hiddenOverlayKeys,
                highlightedKey,
                barTimes,
                barTimeline,
                lastBarTime,
                rsiPaneIndex,
                colorFor: (overlay, role) =>
                    (overlay.kind === 'pattern'
                        ? patternPalette.get(overlay.sourceRef)
                        : undefined) ??
                    overlayColorFor(
                        overlay,
                        role,
                        overlayColors,
                        CHART_OVERLAY_COLORS
                    ),
                levelLabelFor: (label, overlay, reached, reference) =>
                    levelTitleFor(
                        label,
                        overlay,
                        {
                            ...levelTexts,
                            cardName: patternLabels.get(overlay.sourceRef),
                        },
                        reached,
                        reference
                    ),
                isReachedLevel: (level, overlay) =>
                    isReachedTarget(level, overlay, lastClose),
                isReferenceLevel: (level, overlay) =>
                    isReferenceTarget(level, overlay, referenceOnlyKeys),
                extendLevelsRight,
            }),
        [
            chartOverlays,
            hiddenOverlayKeys,
            barTimes,
            barTimeline,
            lastBarTime,
            rsiPaneIndex,
            overlayColors,
            patternPalette,
            levelTexts,
            patternLabels,
            lastClose,
            extendLevelsRight,
            referenceOnlyKeys,
        ]
    );

    const specs = useMemo(
        () => buildSpecs(highlightedOverlayKey),
        [buildSpecs, highlightedOverlayKey]
    );
    const plainSpecs = useMemo(() => buildSpecs(null), [buildSpecs]);
    const levelTitles = useMemo(
        () => plainSpecs.map(spec => spec.title),
        [plainSpecs]
    );
    const drawnStarts = useMemo(() => {
        const starts = new Map<string, number>();
        for (const { itemKey, points } of plainSpecs) {
            const [{ time }] = points;
            starts.set(itemKey, Math.min(time, starts.get(itemKey) ?? time));
        }
        return starts;
    }, [plainSpecs]);

    return {
        specs,
        levelTitles,
        drawnStarts,
        hasExtendableLevels,
        patternPalette,
    };
}
