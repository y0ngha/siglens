import type { Bar } from '@y0ngha/siglens-core';
import { pctVs } from './percent';
import { lastDailyBarDate } from './sessionBars';

/** 마지막 마감 세션의 종가. */
export interface SessionClose {
    readonly price: number;
    /** 전 거래일 대비 등락률(%). 앞 봉이 없으면 `null`. */
    readonly changePercent: number | null;
    /** 세션 날짜 `YYYY-MM-DD`. */
    readonly date: string;
}

/** 세션까지로 자른 일봉의 마지막 종가와 전일 대비 등락률. 봉이 없거나 값이 가격이 아니면 `null`. */
export function sessionCloseOf(bars: readonly Bar[]): SessionClose | null {
    const last = bars.at(-1);
    const date = lastDailyBarDate(bars);
    if (last === undefined || date === null || !(last.close > 0)) return null;
    return {
        price: last.close,
        changePercent: pctVs(last.close, bars.at(-2)?.close),
        date,
    };
}
