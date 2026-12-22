/**
 * 미국 종목으로 보는 FMP `exchange` 값 — 검색은 이 거래소의 행만 미국 종목으로 받는다.
 *
 * `src/shared/config/marketProfile/usEquity.ts`의 `US_EXCHANGES`와 같은 목록이다. 한쪽을 바꾸면 다른
 * 쪽도 같이 바꿔 검색과 시장 프로파일 판정을 맞춘다(중복 이유는 CONVENTIONS.md#CS-3).
 */
export const US_EXCHANGES: ReadonlySet<string> = new Set([
    'NYSE',
    'NASDAQ',
    'AMEX',
    'CBOE',
    'OTC',
    'PNK',
]);
