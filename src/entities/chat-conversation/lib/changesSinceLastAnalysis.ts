import type { ChatSymbolChanges } from '../types';

/** 분석 카드 "지난 분석 이후 달라진 점"의 읽기 경로(`app/api/analysis/changes-since`). */
export const CHANGES_SINCE_LAST_ANALYSIS_PATH = '/api/analysis/changes-since';

/** `GET {@link CHANGES_SINCE_LAST_ANALYSIS_PATH}` 응답. 기준 없음·항목 없음·검증 실패·오류·시간 초과는 모두 `null`이다. */
export interface ChangesSinceLastAnalysisResponse {
    result: ChatSymbolChanges | null;
}
