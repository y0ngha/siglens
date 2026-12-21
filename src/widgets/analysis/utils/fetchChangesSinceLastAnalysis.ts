import {
    CHANGES_SINCE_LAST_ANALYSIS_PATH,
    type ChangesSinceLastAnalysisResponse,
} from '@/entities/chat-conversation/lib/changesSinceLastAnalysis';
import type { ChatSymbolChanges } from '@/entities/chat-conversation/types';

/**
 * 지금 화면의 분석 이후 달라진 점을 묻는다(`GET /api/analysis/changes-since`). 줄이 없으면 `null`이다. HTTP·네트워크 실패는
 * 던진다 — 호출부(`useChangesSinceLastAnalysis`)는 실패를 "줄 없음"으로 그린다.
 */
export async function fetchChangesSinceLastAnalysis(
    symbol: string,
    analyzedAt: string,
    signal?: AbortSignal
): Promise<ChatSymbolChanges | null> {
    const params = new URLSearchParams({ symbol, analyzedAt });
    const response = await fetch(
        `${CHANGES_SINCE_LAST_ANALYSIS_PATH}?${params}`,
        { signal }
    );
    if (!response.ok)
        throw new Error(
            `changes since last analysis failed: ${response.status}`
        );
    const body = (await response.json()) as ChangesSinceLastAnalysisResponse;
    return body.result ?? null;
}
