import type { QualityToolCall } from '../model';

/** 종합 분석 요청에 신선한 기술적 분석으로 대신 답했을 때 도구 결과의 hint에 들어가는 문장 조각(`getCachedAnalysis`의 `overallSubstituteHint`). */
const SUBSTITUTE_MARKER = 'fresh technical analysis instead';
const CACHED_ANALYSIS_TOOL = 'get_cached_analysis';

/** 비회원 도구 요약(core가 만든 자유 문장)에서 "결과 없음"을 읽는 느슨한 패턴. */
const GUEST_EMPTY_PATTERN =
    /found\s*[:=]?\s*false|not found|no (data|results?)|empty|available\s*[:=]?\s*false|없음|결과 없/i;

/** 비회원 대화의 tool 행(`tool_result_summary`)을 판정한다. 결과 원문이 없어 요약 문장과 `tool_end` 상태만 본다. */
export function classifyGuestTool(
    name: string,
    status: string,
    summary: string
): QualityToolCall {
    const substitute =
        name === CACHED_ANALYSIS_TOOL && summary.includes(SUBSTITUTE_MARKER);
    if (status === 'error') return { name, outcome: 'error', substitute };
    if (GUEST_EMPTY_PATTERN.test(summary))
        return { name, outcome: 'empty', substitute };
    return { name, outcome: 'ok', substitute };
}
