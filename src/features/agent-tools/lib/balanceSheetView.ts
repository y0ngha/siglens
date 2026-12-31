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
 * `get_fundamentals`의 `netCash`: "순현금이야 순부채야?"의 답. `position`이 답이고 `counts`가 무엇을 세었는지 말한다. 통화와
 * 기준일을 함께 싣는다: 보고 통화는 상장 통화와 다를 수 있어(TSM은 TWD) 금액만으로는 달러로 읽힌다.
 *
 * 답은 같은 결과의 `totalDebt`와 `cashAndShortTermInvestments`로 센다. 미국 종목의 공급자 `netDebt`는 단기 투자를 빼고 세어,
 * 현금 대부분을 단기 채권으로 갖는 대형 기술주가 순부채로 읽히기 때문이다. 그 값은 쪽이 달라질 때만 `cashOnly`에 싣는다.
 */
export interface NetCashView extends NetPosition {
    counts: 'cash and short-term investments' | 'provider net debt';
    currency: string;
    periodEnd: string;
    cashOnly?: NetPosition;
}

function netPosition(netDebt: number): NetPosition {
    if (netDebt === 0) return { amount: 0, position: null };
    return {
        amount: Math.abs(netDebt),
        position: netDebt < 0 ? 'net cash' : 'net debt',
    };
}

/**
 * 현금이나 총부채를 모르면 공급자의 `netDebt`로 답하고, 그것도 모르면 `null`이다. 한쪽이 정확히 0(`position: null`)이고 다른 쪽이
 * 아닐 때도 쪽이 다른 것으로 보아 `cashOnly`를 싣는다.
 *
 * 불변식: `netDebt`는 총부채에서 현금(미국은 현금성 자산까지, 한국은 단기 투자까지)을 뺀 값이므로 `totalDebt - netDebt`는 0 이상
 * `cashAndShortTermInvestments` 이하다. 벗어나면 0으로 채워졌거나 서로 어긋난 행이라, 두 칸으로 세지 않고 공급자의 값으로 답한다.
 */
export function netCashView(
    balanceSheet: BalanceSheetView | null
): NetCashView | null {
    if (balanceSheet === null) return null;
    const { netDebt, cashAndShortTermInvestments, totalDebt } = balanceSheet;
    const { currency, periodEnd } = balanceSheet;
    const provider = netDebt === null ? null : netPosition(netDebt);
    const isCountable =
        cashAndShortTermInvestments !== null &&
        totalDebt !== null &&
        (netDebt === null ||
            (totalDebt - netDebt >= 0 &&
                totalDebt - netDebt <= cashAndShortTermInvestments));
    if (!isCountable)
        return provider === null
            ? null
            : { ...provider, counts: 'provider net debt', currency, periodEnd };
    const own: NetCashView = {
        ...netPosition(totalDebt - cashAndShortTermInvestments),
        counts: 'cash and short-term investments',
        currency,
        periodEnd,
    };
    return provider === null || provider.position === own.position
        ? own
        : { ...own, cashOnly: provider };
}
