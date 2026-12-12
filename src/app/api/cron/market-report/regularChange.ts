import type { MarketQuote } from '@y0ngha/siglens-core';
import { MS_PER_SECOND } from '@/shared/config/time';

/**
 * 장전 실적 종목의 정규장 등락률(%). 가격이 없으면 `null`이고, 마감보다 앞선 시각의 시세는 그날 종가가 아니라 `null`이다.
 * 시세 시각을 모르면(`timestamp` 없음) 거르지 않는다(금 시세와 같은 규칙). `closeAtMs`를 모르면 시각을 보지 않는다.
 */
export function regularChangeIfFresh(
    quote: MarketQuote | null,
    closeAtMs: number | undefined
): number | null {
    if (quote === null || !(quote.price > 0)) return null;
    // Stryker disable next-line ConditionalExpression,LogicalOperator: 결과가 같음 — `undefined`와의 곱·비교는 NaN이라 `<`가 거짓이다. 두 값이 비었을 때 거르지 않는 건 이 검사 없이도 같다(읽는 사람에게 규칙을 드러내는 방어다)
    if (closeAtMs !== undefined && quote.timestamp !== undefined) {
        if (quote.timestamp * MS_PER_SECOND < closeAtMs) return null;
    }
    return quote.changesPercentage;
}
