import type { OverallAnalysisResponse } from '@y0ngha/siglens-core';

/** 종합 탭 마운트 엿보기 경로(`app/api/analysis/overall-peek`). */
export const OVERALL_PEEK_PATH = '/api/analysis/overall-peek';

/** `GET {@link OVERALL_PEEK_PATH}` 응답. 미스·검증 실패·오류는 모두 `null`이다. */
export interface OverallPeekResponse {
    result: OverallAnalysisResponse | null;
}
