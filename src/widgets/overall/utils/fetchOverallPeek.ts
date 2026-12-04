import type {
    ModelId,
    OverallAnalysisResponse,
    Timeframe,
} from '@y0ngha/siglens-core';
import {
    OVERALL_PEEK_PATH,
    type OverallPeekResponse,
} from '@/entities/analysis/lib/overallPeek';
import type { Locale } from '@/shared/i18n/locales';

/** {@link fetchOverallPeek} 입력 — 생성 쿼리 키와 같은 값이다(회사명은 엿보기 키에 없다). */
export interface FetchOverallPeekRequest {
    symbol: string;
    timeframe: Timeframe;
    modelId: ModelId;
    reasoning: boolean;
    locale: Locale;
}

/**
 * 저장된 최근 종합 분석을 엿본다(`GET /api/analysis/overall-peek`). 미스면 `null`. HTTP·네트워크 실패는
 * 던진다 — 호출부(`useOverallAnalysis`)는 엿보기 실패를 오류 카드 없이 받기 버튼으로 다룬다.
 */
export async function fetchOverallPeek(
    { symbol, timeframe, modelId, reasoning, locale }: FetchOverallPeekRequest,
    signal?: AbortSignal
): Promise<OverallAnalysisResponse | null> {
    const params = new URLSearchParams({
        symbol,
        tf: timeframe,
        model: modelId,
        locale,
    });
    if (reasoning) params.set('reasoning', '1');
    const response = await fetch(`${OVERALL_PEEK_PATH}?${params}`, {
        signal,
    });
    if (!response.ok)
        throw new Error(`overall peek failed: ${response.status}`);
    const body = (await response.json()) as OverallPeekResponse;
    return body.result ?? null;
}
