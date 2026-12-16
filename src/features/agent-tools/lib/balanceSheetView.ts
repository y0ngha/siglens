import type { BalanceSheetRow } from '@y0ngha/siglens-core';

/**
 * 잔고 행 몇 개를 provider에 요청하는가. provider는 한 캐시 목록(`financials:balance:<SYM>:quarter`, 재무 탭과
 * 공유)에서 잘라 주므로 1행만 읽어도 FMP 호출은 늘지 않는다.
 */
export const BALANCE_SHEET_FETCH_COUNT = 1;

/**
 * `get_fundamentals`의 `balanceSheet`: 가장 최근 분기 재무상태표에서 현금·부채 질문(현금 보유액, 현금성 자산,
 * 순현금, 부채)에 바로 답할 칸만 고른 것.
 *
 * - `periodEnd`·`fiscalYear`·`period`: 어느 분기 말 잔액인지. 잔액은 그 날짜의 값이지 오늘 값이 아니다.
 * - `currency`: 그 행의 보고 통화(ADR은 상장 통화가 아니다 — TSM은 TWD). 행에 없으면 종목 통화.
 * - `cashAndShortTermInvestments`: 현금 + 단기 투자(provider가 합쳐 준다). 현금만 따로는 없다.
 * - `netDebt`: 총부채 − 현금성 자산. 음수면 순현금이다.
 */
export interface BalanceSheetView {
    periodEnd: string;
    fiscalYear: string;
    period: string;
    currency: string;
    cashAndShortTermInvestments: number | null;
    totalDebt: number | null;
    netDebt: number | null;
    totalAssets: number | null;
    totalLiabilities: number | null;
    totalEquity: number | null;
}

/**
 * 가장 최근 분기 행(provider는 최신순으로 준다)을 `BalanceSheetView`로 만든다. 행이 없거나 다섯 금액이 모두
 * null이면 `null` — 그 결과에서는 SIGLENS가 잔고를 모른다(`FUNDAMENTALS_RESULT_NOTES.balanceSheetUnknown`).
 */
export function latestBalanceSheet(
    rows: readonly BalanceSheetRow[],
    fallbackCurrency: string
): BalanceSheetView | null {
    const row = rows[0];
    if (row === undefined) return null;
    const view: BalanceSheetView = {
        periodEnd: row.date,
        fiscalYear: row.fiscalYear,
        period: row.period,
        currency: row.reportedCurrency ?? fallbackCurrency,
        cashAndShortTermInvestments: row.cashAndShortTermInvestments,
        totalDebt: row.totalDebt,
        netDebt: row.netDebt,
        totalAssets: row.totalAssets,
        totalLiabilities: row.totalLiabilities,
        totalEquity: row.totalStockholdersEquity,
    };
    const amounts = [
        view.cashAndShortTermInvestments,
        view.totalDebt,
        view.netDebt,
        view.totalAssets,
        view.totalLiabilities,
        view.totalEquity,
    ];
    return amounts.every(amount => amount === null) ? null : view;
}
