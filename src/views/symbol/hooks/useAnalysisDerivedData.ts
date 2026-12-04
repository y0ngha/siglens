'use client';

import {
    type AnalysisResponse,
    type Bar,
    type ClusteredKeyLevel,
    type ClusteredKeyLevels,
    type ReconciledActionLineData,
    type ValidatedActionPrices,
    clusterKeyLevels,
    validateActionPrices,
    validateKeyLevels,
    extractReconciledActionLines,
} from '@y0ngha/siglens-core';
import { useMemo } from 'react';
import { showsLongPlanLevels } from '@/widgets/analysis/utils/longPlanVisibility';

const EMPTY_CLUSTERED_KEY_LEVELS = {
    support: [] as ClusteredKeyLevel[],
    resistance: [] as ClusteredKeyLevel[],
    poc: undefined,
} as const satisfies ClusteredKeyLevels;

interface UseAnalysisDerivedDataReturn {
    clusteredKeyLevels: ClusteredKeyLevels;
    validatedActionPrices: ValidatedActionPrices | undefined;
    reconciledActionLines: ReconciledActionLineData | undefined;
}

/**
 * 분석·봉에서 키 레벨 클러스터와 검증된 행동 가격·행동선을 한 번씩 메모한다. 차트와 AI 패널이
 * 함께 쓰는 값이라, 여러 훅/컴포넌트가 동일 deps로 반복 메모하지 않도록 한 곳에 모은다.
 */
export function useAnalysisDerivedData(
    analysis: AnalysisResponse,
    bars: Bar[]
): UseAnalysisDerivedDataReturn {
    const validatedKeyLevels = useMemo(
        () => validateKeyLevels(analysis.keyLevels),
        [analysis.keyLevels]
    );

    const clusteredKeyLevels = useMemo(() => {
        const lastBar = bars[bars.length - 1];
        if (!lastBar) return EMPTY_CLUSTERED_KEY_LEVELS;
        return clusterKeyLevels(validatedKeyLevels, lastBar.close);
    }, [validatedKeyLevels, bars]);

    // 약세면 매수 계획 가격선(진입·청산·손절과 그 보정선)을 싣지 않는다 — 요약 카드의 무효화 기준과
    // 같은 판정(`showsLongPlanLevels`). 비면 차트 가격선과 작도 메뉴의 "매매 가격" 항목이 함께 빠진다.
    const showsPlan = showsLongPlanLevels(analysis.trend);

    const validatedActionPrices = useMemo(
        () =>
            showsPlan
                ? validateActionPrices(analysis.actionRecommendation)
                : undefined,
        [showsPlan, analysis.actionRecommendation]
    );

    const reconciledActionLines = useMemo(
        () =>
            showsPlan
                ? extractReconciledActionLines(analysis.actionRecommendation)
                : undefined,
        [showsPlan, analysis.actionRecommendation]
    );

    return {
        clusteredKeyLevels,
        validatedActionPrices,
        reconciledActionLines,
    };
}
