import type { EarningsCalendarItem } from '@y0ngha/siglens-core';
// AI 분석 네 경로가 부르는 함수에서 DB 일정을 Yahoo 힌트로 한 번에 대조한 결과 타입이다. 경로마다 대조하면
// inputHash가 갈리므로 대조는 한 함수 안에서만 하고, 이 파일은 그 결과를 반영만 한다.
import type { ResolvedNextEarnings } from '@/entities/analyst-views/lib/resolveNextEarnings';

/**
 * Yahoo 힌트로 대조한 결과(`resolveNextEarnings`)를 분석 입력용 다음 실적 행에 반영한다. 날짜는 대조 결과로 바꾸고,
 * core 계약대로 추정일에만 `dateConfirmed: false`를 싣는다(확정·모름이면 필드를 뺀다). EPS·매출 추정치는 같은 분기라
 * 그대로 둔다.
 */
export function applyResolvedNextEarnings(
    item: EarningsCalendarItem,
    resolved: ResolvedNextEarnings
): EarningsCalendarItem {
    return {
        symbol: item.symbol,
        earningsDate: resolved.date ?? item.earningsDate,
        epsActual: item.epsActual,
        epsEstimated: item.epsEstimated,
        revenueActual: item.revenueActual,
        revenueEstimated: item.revenueEstimated,
        lastUpdated: item.lastUpdated,
        ...(resolved.confirmed === false ? { dateConfirmed: false } : {}),
    };
}
