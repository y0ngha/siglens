/**
 * Polymarket gamma `/events` 응답을 어댑터가 좁힌 형태. `outcomes`·`outcomePrices`는 JSON 문자열로 오므로
 * (`"[\"Yes\", \"No\"]"`, `"[\"0.9935\", \"0.0065\"]"`) 어댑터가 두 번 파싱해 배열로 둔다.
 */
export interface PolymarketMarket {
    readonly id: string;
    readonly question: string;
    /** 다중 결과 이벤트에서 이 시장이 맡은 결과 이름(`0 (0 bps)`). 단일 시장 이벤트는 `null`. */
    readonly groupItemTitle: string | null;
    readonly outcomes: readonly string[];
    /** `outcomes`와 같은 길이, 같은 순서. 0~1. */
    readonly outcomePrices: readonly number[];
    readonly bestBid: number | null;
    readonly bestAsk: number | null;
    /** 호가 차이(달러, 0~1). */
    readonly spread: number | null;
    readonly lastTradePrice: number | null;
    readonly volume24hr: number | null;
    readonly liquidity: number | null;
    readonly oneWeekPriceChange: number | null;
    readonly endDate: string | null;
}

export interface PolymarketEvent {
    readonly id: string;
    readonly slug: string;
    readonly title: string;
    readonly endDate: string | null;
    readonly volume24hr: number | null;
    readonly liquidity: number | null;
    readonly openInterest: number | null;
    /** 결과가 서로 배타적인 묶음(연준 결정). */
    readonly negRisk: boolean;
    readonly markets: readonly PolymarketMarket[];
}
