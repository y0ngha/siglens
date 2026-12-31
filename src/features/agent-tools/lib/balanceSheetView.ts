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
 * 가장 최근 분기 행(provider는 최신순으로 준다)을 `BalanceSheetView`로 만든다. 행이 없거나 여섯 금액이 모두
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

/** 순현금·순부채 한쪽과 그 크기. `amount`는 부호 없는 금액이고, 0이면 어느 쪽도 아니라 `position`이 `null`이다. */
interface NetPosition {
    amount: number;
    position: 'net cash' | 'net debt' | null;
}

/**
 * `get_fundamentals`의 `netCash`: `balanceSheet.netDebt`의 부호를 말로 옮긴 것. 통화와 기준일을 함께 싣는다: 보고 통화는 상장 통화와
 * 다를 수 있어(TSM은 TWD) 금액만으로는 달러로 읽힌다.
 *
 * 미국 종목의 `netDebt`는 공급자가 단기 투자를 빼고 센다. 단기 투자를 넣으면 쪽이 바뀌는 회사(현금 대부분을 단기 채권으로 갖는
 * 대형 기술주)에는 같은 결과의 `cashAndShortTermInvestments`로 센 값을 `withShortTermInvestments`에 함께 싣는다. 한쪽만
 * 실으면 결과 안의 두 숫자와 어긋나는 말이 된다.
 */
export interface NetCashView extends NetPosition {
    currency: string;
    periodEnd: string;
    withShortTermInvestments?: NetPosition;
}

function netPosition(netDebt: number): NetPosition {
    if (netDebt === 0) return { amount: 0, position: null };
    return {
        amount: Math.abs(netDebt),
        position: netDebt < 0 ? 'net cash' : 'net debt',
    };
}

/** 잔고가 없거나 `netDebt`를 모르면 `null`이다. 다른 칸으로 대신 계산하지 않는다. */
export function netCashView(
    balanceSheet: BalanceSheetView | null
): NetCashView | null {
    if (balanceSheet === null || balanceSheet.netDebt === null) return null;
    const { netDebt, cashAndShortTermInvestments, totalDebt } = balanceSheet;
    const { currency, periodEnd } = balanceSheet;
    const own = { ...netPosition(netDebt), currency, periodEnd };
    if (cashAndShortTermInvestments === null || totalDebt === null) return own;
    const wider = netPosition(totalDebt - cashAndShortTermInvestments);
    return wider.position === own.position
        ? own
        : { ...own, withShortTermInvestments: wider };
}
