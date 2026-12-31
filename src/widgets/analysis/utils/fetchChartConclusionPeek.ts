import type { InstrumentKind } from '@y0ngha/siglens-core';
import {
    CHART_CONCLUSION_PEEK_PATH,
    type ChartConclusionPeek,
    type ChartConclusionPeekResponse,
} from '@/entities/analysis/lib/chartConclusionPeek';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import type { Locale } from '@/shared/i18n/locales';

/** {@link fetchChartConclusionPeek} 입력. 시장 프로필과 상품 종류는 띠를 그린 서버 페이지가 이미 푼 값이다. */
export interface FetchChartConclusionPeekRequest {
    symbol: string;
    locale: Locale;
    marketProfile: MarketProfileId;
    /** 모르면 `undefined`이고 보내지 않는다. */
    instrumentKind: InstrumentKind | undefined;
}

/**
 * 같은 종목의 캐시된 차트 분석 요약을 엿본다(`GET /api/analysis/chart-peek`). 미스면 `null`이다. HTTP·네트워크 실패는
 * 던진다 — 호출부(`useChartConclusionPeek`)는 실패를 "없음"으로 그린다.
 */
export async function fetchChartConclusionPeek(
    {
        symbol,
        locale,
        marketProfile,
        instrumentKind,
    }: FetchChartConclusionPeekRequest,
    signal?: AbortSignal
): Promise<ChartConclusionPeek | null> {
    const params = new URLSearchParams({
        symbol,
        locale,
        profile: marketProfile,
    });
    if (instrumentKind !== undefined) params.set('kind', instrumentKind);
    const response = await fetch(`${CHART_CONCLUSION_PEEK_PATH}?${params}`, {
        signal,
    });
    if (!response.ok)
        throw new Error(`chart conclusion peek failed: ${response.status}`);
    const body = (await response.json()) as ChartConclusionPeekResponse;
    return body.result ?? null;
}
