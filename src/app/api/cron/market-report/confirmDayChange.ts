/**
 * Yahoo만 주는 행(선물·달러 인덱스·나스닥 100·VIX 기간구조)의 당일 등락률을 그 종목 자신의 일봉으로 한 번 더 본다.
 *
 * 공급자가 주는 등락률을 아무것도 검산하지 않으면 틀린 값이 그대로 나간다 — 실시간 가격이 먼저 다음 월물로 넘어간 연속
 * 선물이 틀린 등락률로 실린 적이 있다. 원/달러·비트코인은 일봉의 하루 경계가 달라 대상이 아니다.
 *
 * 반올림하기 전 값으로 본다: 천연가스를 3.12로 반올림하는 것만으로도 0.16%가 어긋난다.
 */

/** 등락률이 함의하는 전일 종가와 일봉의 전일 종가가 이 비율을 넘게 다르면 틀린 등락률이다. */
const MAX_PREVIOUS_CLOSE_GAP_RATIO = 0.001;

/**
 * 금 시세의 두 출처(FMP·Yahoo)는 읽는 시각이 10분쯤 다르다. 글을 쓰는 16:45 ET 무렵 금은 15분에 0.24%까지 움직였으므로
 * (2026-10-28~12-24) 그보다 넉넉하고, 월물 차이(0.8%)보다는 작다(%p).
 */
const MAX_GOLD_CHANGE_GAP_POINTS = 0.5;

/**
 * FMP 금의 등락률이 Yahoo 금 선물(`GC=F`)의 등락률과 맞나. 비교할 값이 없으면(`null`) 맞는 것으로 둔다.
 *
 * 금은 전일 종가가 아니라 등락률끼리 견준다. 두 출처가 서로 다른 월물을 보는 며칠 동안 가격은 0.8% 벌어지지만 하루 등락률은
 * 0.014%p 안에서 같다(2026-11-10~12-24, 2월물과 4월물). 한쪽이 새 월물 가격을 옛 월물 종가와 견준 값이면 0.8%p쯤 튄다.
 */
export function agreesOnGoldChange(
    fmpChangePct: number,
    yahooChangePct: number | null
): boolean {
    return (
        yahooChangePct === null ||
        Math.abs(fmpChangePct - yahooChangePct) <= MAX_GOLD_CHANGE_GAP_POINTS
    );
}

export interface DailyClose {
    /** 거래소 현지 달력 날짜 `YYYY-MM-DD`. */
    date: string;
    close: number;
}

/**
 * `sessionDate`보다 앞선 마지막 일봉. 연속 선물은 지금 가리키는 월물의 일봉이다. 못 읽으면 `null`이고 던지지 않는다.
 * 실제 구현은 `createDeps.ts`, 테스트는 가짜다.
 */
export type ReadPreviousClose = (
    symbol: string,
    sessionDate: string
) => Promise<DailyClose | null>;

export interface DayChangeQuote {
    price: number;
    /** 당일 등락률(%). */
    changePct: number | null;
}

export type DayChangeVerdict =
    | { status: 'confirmed' }
    /** 직전 거래일의 일봉이 없다. 행은 그대로 둔다(가장 최근에 끝난 일봉은 한동안 비어 있을 수 있다). */
    | { status: 'unconfirmed' }
    | { status: 'mismatch'; implied: number; daily: number };

/**
 * `previousTradingDate`(직전 미국 거래일)의 일봉하고만 견준다. 앞선 봉은 낡았고, 뒤의 봉은 주식 휴장일에 잠깐 열린 선물의
 * 것이라 공급자 등락률의 기준인지 알 수 없다.
 */
export function confirmDayChange(
    quote: DayChangeQuote,
    previous: DailyClose | null,
    previousTradingDate: string | null
): DayChangeVerdict {
    if (
        quote.changePct === null ||
        previous === null ||
        previous.date !== previousTradingDate
    )
        return { status: 'unconfirmed' };
    const implied = quote.price / (1 + quote.changePct / 100);
    return Math.abs(implied / previous.close - 1) > MAX_PREVIOUS_CLOSE_GAP_RATIO
        ? { status: 'mismatch', implied, daily: previous.close }
        : { status: 'confirmed' };
}

export interface DayChangeCheck {
    symbol: string;
    /** 못 읽은 시세는 비어 있다. */
    quote: DayChangeQuote | null | undefined;
    sessionDate: string;
    previousTradingDate: string | null;
}

/**
 * 일봉을 읽어 판정하고 로그를 남긴다. 어긋난 값이면 `false`, 나머지는 `true`다. 시세가 없거나 등락률·가격이 비었으면 견줄 것이
 * 없어 일봉도 읽지 않는다 — 그런 행은 호출부가 따로 뺀다.
 */
export async function keepsDayChange(
    { symbol, quote, sessionDate, previousTradingDate }: DayChangeCheck,
    read: ReadPreviousClose
): Promise<boolean> {
    if (!quote || quote.changePct === null || !(quote.price > 0)) return true;
    const previous = await read(symbol, sessionDate);
    const verdict = confirmDayChange(quote, previous, previousTradingDate);
    if (verdict.status === 'unconfirmed')
        console.warn(`[market-report] day change unconfirmed: ${symbol}`);
    if (verdict.status === 'mismatch') {
        console.error(
            `[market-report] day change mismatch, row dropped: ${symbol} implied previous close ${verdict.implied}, daily close ${verdict.daily}`
        );
        return false;
    }
    return true;
}
