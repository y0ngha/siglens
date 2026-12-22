import {
    clusterKeyLevels,
    validateKeyLevels,
    type FilteredAnalysisResult,
    type Trend,
} from '@y0ngha/siglens-core';
import type { ChartConclusionPeek } from './chartConclusionPeek';
import { normalizeAnalysisResponse } from './normalizeAnalysisResponse';

function isTrend(value: unknown): value is Trend {
    return value === 'bullish' || value === 'bearish' || value === 'neutral';
}

/**
 * 캐시 항목 → 결론 띠와 홈 관심종목 행이 그리는 값. 지지·저항은 한눈에 보기 카드(`conclusionModel`)와 같이 core가 묶은 배열의 첫 값이다.
 * 묶음 기준가는 분석이 쓴 마지막 봉의 종가(`dataAsOf.close`)다 — 엿보기에는 봉이 없다. 그 필드가 없는 옛 항목이거나
 * 이 등급에서 레벨이 가려졌으면(`partial_detail`) 가격 없이 판정만 돌려준다.
 */
export function toChartConclusionPeek({
    result,
    lockedInfoDepth,
}: FilteredAnalysisResult): ChartConclusionPeek {
    const trend = isTrend(result.trend) ? result.trend : null;
    const anchor = result.dataAsOf?.close;
    if (
        anchor === undefined ||
        (lockedInfoDepth ?? []).includes('partial_detail')
    ) {
        return { trend, support: null, resistance: null };
    }
    const clustered = clusterKeyLevels(
        validateKeyLevels(normalizeAnalysisResponse(result).keyLevels),
        anchor
    );
    return {
        trend,
        support: clustered.support[0]?.price ?? null,
        resistance: clustered.resistance[0]?.price ?? null,
    };
}
