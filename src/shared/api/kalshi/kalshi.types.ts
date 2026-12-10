/**
 * Kalshi `/trade-api/v2/events?with_nested_markets=true` 응답을 어댑터가 좁힌 형태.
 * 가격은 달러 문자열(`"0.6600"`)로 오므로 숫자로 바꿔 둔다. 값이 없거나 해석이 안 되면 `null`.
 */
export interface KalshiMarket {
    readonly ticker: string;
    readonly title: string;
    /** 결과 이름(`Hike 25bps`, `Above 3.6%`, `6,900 to 6,924.9999`). */
    readonly yesSubTitle: string;
    /** `greater`(이상), `less`(이하), `between`(구간), `custom`(고정 목록). */
    readonly strikeType: string | null;
    readonly floorStrike: number | null;
    readonly capStrike: number | null;
    /** 달러(0~1). */
    readonly yesBid: number | null;
    readonly yesAsk: number | null;
    /** 마지막 체결가. 체결이 없으면 `0.0000`으로 오므로 `null`이다. */
    readonly lastPrice: number | null;
    /** 24시간 체결 계약 수. 계약 1개의 명목가는 1달러다. */
    readonly volume24h: number | null;
    /** 미결제 계약 수. */
    readonly openInterest: number | null;
    readonly status: string | null;
    readonly closeTime: string | null;
}

export interface KalshiEvent {
    readonly ticker: string;
    readonly seriesTicker: string;
    readonly title: string;
    readonly subTitle: string | null;
    /** 결과가 서로 배타적인가(연준 결정). 아니면 "X 이상" 사다리일 수 있다. */
    readonly mutuallyExclusive: boolean;
    /** 결정·발표 시각. 없는 시리즈도 있다(CPI, 고용, GDP). */
    readonly strikeDate: string | null;
    readonly markets: readonly KalshiMarket[];
}
