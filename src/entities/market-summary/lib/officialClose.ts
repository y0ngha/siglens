import type { MarketSummaryData } from '@y0ngha/siglens-core';
import type { YahooChartQuote } from '@/shared/api/yahoo/yahooChartQuote';
import { MS_PER_MINUTE } from '@/shared/config/time';

/**
 * 정규장 마감 뒤 이만큼(분) 지나야 종가를 공식값으로 본다. `^VIX`·`^VIX9D`·`^VIX3M`은 마감 15분 뒤에 확정되고, Yahoo의
 * `^GSPC` 공식 종가는 마감 31~41분 뒤에 찍힌다(2026-12-22~24 세 세션). 마감 글의 수집 시각(`REPORT_DELAY_MINUTES`)과
 * `/market` 대시보드가 같은 값을 쓴다 — 두 화면이 같은 종가를 보여야 한다.
 */
export const OFFICIAL_CLOSE_DELAY_MINUTES = 40;

/**
 * 마감 글과 `/market` 대시보드의 지수·섹터·대형주를 공식 종가로 바꾸는 순수 판정.
 *
 * FMP 시세는 마감 직전에서 멈추거나 마감 뒤에 바뀐다. 2026-12-14~24 발행 글 36편(시세 행 484개)을 공식 일별 종가와
 * 대조했더니 `^GSPC`는 마감 몇 초 전 값에 멈춰 저녁 내내 그대로였고(최대 0.05% 오차), `^IXIC`는 하루 마감 뒤에 값이
 * 바뀌어 0.21% 어긋난 채였으며, 대형주는 마감 경매 체결이 빠지는 날이 있었다(최대 0.2%). Yahoo `chart()`의 meta는 공식
 * 종가를 담는다.
 */

/** 두 공급자 가격이 이보다 크게 다르면 어느 쪽이 맞는지 알 수 없다. 위 실측의 FMP 오차(최대 0.21%)보다 넉넉하다. */
const MAX_PRICE_GAP_RATIO = 0.01;

/** 변동성 지수는 1%가 0.15포인트뿐이고 16:15 ET까지 움직인다. 한쪽이 몇 분만 늦어도 1%를 넘으므로 따로 둔다. */
const VOLATILITY_INDEX = '^VIX';
const MAX_VOLATILITY_PRICE_GAP_RATIO = 0.1;

/**
 * 공식 종가가 종이 울린 뒤에 따로 찍히는 지수와, 그 값의 시각이 적어도 마감 몇 분 뒤인가. S&P 500은 종과 함께 실시간 산출이
 * 멈추고, VIX는 16:15 ET까지 움직인다. 그 전의 값은 시각이 마감 이후로 찍혀 있어도 공식 종가가 아니다. 나머지 지수·ETF·종목은
 * 마감 시각의 값이 곧 종가다.
 */
const LATE_PRINT_MINUTES: Readonly<Record<string, number>> = {
    '^GSPC': 15,
    [VOLATILITY_INDEX]: 14,
};

/** 다시 계산한 등락률과 Yahoo의 등락률이 이 값(%p) 안이면 같은 전일 종가를 본 것이다. */
const MAX_CHANGE_GAP_POINTS = 0.05;

/** 하루 배당이 만드는 등락률 차이의 상한(%p). 섹터 ETF와 마감 글 대형주의 분기 배당은 주가의 1% 안팎이다. */
const MAX_DIVIDEND_GAP_POINTS = 2;

export interface OfficialCloseInput {
    /** Yahoo 심볼. */
    symbol: string;
    fmp: { price: number; changePct: number };
    yahoo: YahooChartQuote | null | undefined;
    /** 그 세션의 마감 시각(epoch ms). */
    closeAtMs: number;
    isIndex: boolean;
}

export type OfficialCloseResult =
    /** 공식 종가와 그것으로 다시 계산한 당일 등락률(%). */
    | { status: 'official'; price: number; changePct: number }
    /** Yahoo가 아직 그 세션의 공식 종가를 내지 않았다. */
    | { status: 'unconfirmed' }
    /** 두 공급자가 어긋난다. */
    | { status: 'mismatch'; fmpPrice: number; yahooPrice: number };

/**
 * FMP 전일 종가(`price / (1 + changePct / 100)`)에 Yahoo 종가를 얹어 등락률을 다시 계산하고 Yahoo의 등락률과 견준다.
 *
 * - 같으면 Yahoo 값을 그대로 쓴다. 대형주 행은 소수 둘째 자리로 반올림돼 와서 되짚은 전일 종가가 0.01%p쯤 흔들린다.
 * - 다르면 지수는 어긋남이다(배당이 없어 같아야 한다). 섹터 ETF·종목은 배당락일이면 다시 계산한 값을 쓴다: FMP의 전일
 *   종가는 배당만큼 낮게 조정돼 있고 Yahoo의 등락률은 아니라서, 다시 계산한 값이 배당만큼 **크다**. 섹터 ETF는 분기에 하루씩
 *   한꺼번에 배당락이 난다. 반대 방향이거나 `MAX_DIVIDEND_GAP_POINTS`를 넘으면 배당으로 설명되지 않으므로 어긋남이다.
 */
export function officialCloseOf({
    symbol,
    fmp,
    yahoo,
    closeAtMs,
    isIndex,
}: OfficialCloseInput): OfficialCloseResult {
    const printedFrom =
        closeAtMs + (LATE_PRINT_MINUTES[symbol] ?? 0) * MS_PER_MINUTE;
    if (
        yahoo === null ||
        yahoo === undefined ||
        !(yahoo.price > 0) ||
        yahoo.timeIso === null ||
        !(Date.parse(yahoo.timeIso) >= printedFrom)
    )
        return { status: 'unconfirmed' };

    const mismatch: OfficialCloseResult = {
        status: 'mismatch',
        fmpPrice: fmp.price,
        yahooPrice: yahoo.price,
    };
    const maxPriceGap =
        symbol === VOLATILITY_INDEX
            ? MAX_VOLATILITY_PRICE_GAP_RATIO
            : MAX_PRICE_GAP_RATIO;
    if (Math.abs(yahoo.price / fmp.price - 1) > maxPriceGap) return mismatch;

    const previousClose = fmp.price / (1 + fmp.changePct / 100);
    const recomputed = (yahoo.price / previousClose - 1) * 100;
    if (yahoo.changePct === null)
        return {
            status: 'official',
            price: yahoo.price,
            changePct: recomputed,
        };
    const gap = recomputed - yahoo.changePct;
    const agrees = Math.abs(gap) <= MAX_CHANGE_GAP_POINTS;
    const exDividend = !isIndex && gap > 0 && gap <= MAX_DIVIDEND_GAP_POINTS;
    if (!agrees && !exDividend) return mismatch;
    return {
        status: 'official',
        price: yahoo.price,
        changePct: agrees ? yahoo.changePct : recomputed,
    };
}

export interface OfficialCloseTarget {
    /** Yahoo 심볼. */
    symbol: string;
    price: number;
    /** 당일 등락률(%). */
    changePct: number;
}

export interface OfficialCloseRows<T> {
    rows: T[];
    /** 공식 종가를 확인하지 못해 FMP 값을 둔 심볼. */
    unconfirmed: string[];
    /** 두 공급자가 어긋난 심볼(두 값을 함께 적는다). */
    mismatched: { symbol: string; detail: string }[];
}

export interface ApplyOfficialClosesOptions<T> {
    read: (row: T) => OfficialCloseTarget;
    write: (
        row: T,
        price: number,
        changePct: number,
        quote: YahooChartQuote
    ) => T;
    quotes: ReadonlyMap<string, YahooChartQuote | null>;
    closeAtMs: number;
    isIndex: boolean;
    /** 어긋난 행을 FMP 값으로 남긴다. 글은 빼고, 행을 잃으면 안 되는 대시보드는 남긴다. */
    keepMismatched: boolean;
}

/**
 * 행마다 공식 종가를 판정해 갈아 끼운다. 가격이 0 이하인 행(공급자 실패)은 판정하지 않고 그대로 둔다 — 호출부가 이미
 * 걸러 내거나 안내한다.
 */
export function applyOfficialCloses<T>(
    rows: readonly T[],
    {
        read,
        write,
        quotes,
        closeAtMs,
        isIndex,
        keepMismatched,
    }: ApplyOfficialClosesOptions<T>
): OfficialCloseRows<T> {
    const judged = rows.map(row => {
        const target = read(row);
        const quote = quotes.get(target.symbol);
        const result =
            target.price > 0
                ? officialCloseOf({
                      symbol: target.symbol,
                      fmp: target,
                      yahoo: quote,
                      closeAtMs,
                      isIndex,
                  })
                : null;
        return { row, symbol: target.symbol, quote, result };
    });
    return {
        rows: judged.flatMap(({ row, quote, result }) => {
            if (result?.status === 'mismatch')
                return keepMismatched ? [row] : [];
            return result?.status === 'official' && quote
                ? [write(row, result.price, result.changePct, quote)]
                : [row];
        }),
        unconfirmed: judged.flatMap(({ symbol, result }) =>
            result?.status === 'unconfirmed' ? [symbol] : []
        ),
        mismatched: judged.flatMap(({ symbol, result }) =>
            result?.status === 'mismatch'
                ? [
                      {
                          symbol,
                          detail: `${symbol} fmp ${result.fmpPrice} yahoo ${result.yahooPrice}`,
                      },
                  ]
                : []
        ),
    };
}

export interface OfficialSummaryRows {
    indices: OfficialCloseRows<MarketSummaryData['indices'][number]>;
    sectors: OfficialCloseRows<MarketSummaryData['sectors'][number]>;
}

/** 시장 요약의 지수·섹터 행에 공식 종가를 적용한다. 마감 글과 `/market` 대시보드가 같은 행을 같은 방법으로 바꾼다. */
export function applyOfficialSummary(
    summary: MarketSummaryData,
    options: Pick<
        ApplyOfficialClosesOptions<never>,
        'quotes' | 'closeAtMs' | 'keepMismatched'
    >
): OfficialSummaryRows {
    return {
        indices: applyOfficialCloses(summary.indices, {
            ...options,
            read: row => ({
                symbol: row.fmpSymbol,
                price: row.price,
                changePct: row.changesPercentage,
            }),
            write: (row, price, changePct) => ({
                ...row,
                price,
                changesPercentage: changePct,
            }),
            isIndex: true,
        }),
        sectors: applyOfficialCloses(summary.sectors, {
            ...options,
            read: row => ({
                symbol: row.symbol,
                price: row.price,
                changePct: row.changesPercentage,
            }),
            write: (row, price, changePct) => ({
                ...row,
                price,
                changesPercentage: changePct,
            }),
            isIndex: false,
        }),
    };
}
