import type { Trend } from '@y0ngha/siglens-core';

/** 탭 화면 결론 띠의 차트 분석 엿보기 경로(`app/api/analysis/chart-peek`). */
export const CHART_CONCLUSION_PEEK_PATH = '/api/analysis/chart-peek';

/**
 * 결론 띠와 홈 관심종목 행이 그리는 값만 담은 차트 분석 요약. 가격은 보는 사람의 등급에서 가려지지 않았고 분석에 있을 때만
 * 숫자다(가려졌거나 없으면 `null`).
 */
export interface ChartConclusionPeek {
    trend: Trend | null;
    support: number | null;
    resistance: number | null;
}

/** `GET {@link CHART_CONCLUSION_PEEK_PATH}` 응답. 미스·검증 실패·오류는 모두 `null`이다. */
export interface ChartConclusionPeekResponse {
    result: ChartConclusionPeek | null;
}
