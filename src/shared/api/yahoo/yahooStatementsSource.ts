import 'server-only';
import type { StatementPeriod } from '@y0ngha/siglens-core';
import { MS_PER_SECOND } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { toUtcIsoDate } from '@/shared/lib/isoDate';
import { getYahooClient } from './createYahooClient';

const yahooFinance = getYahooClient();

/**
 * 조회 하한. 연간은 재무제표 탭이 보여 주는 최대 연수를 덮고, 분기는 전년 동기 대비
 * 성장률을 내려면 최소 5개 분기가 필요하므로 넉넉히 3년을 잡는다.
 */
const ANNUAL_LOOKBACK_YEARS = 10;
const QUARTERLY_LOOKBACK_YEARS = 3;

/** `yahooFundamentalSource`와 같은 이유의 dedup 창 — 세 재무제표를 병렬로 요구받는다. */
const DEDUP_WINDOW_MS = 60 * MS_PER_SECOND;

export interface YahooStatementRaw {
    date?: Date;
    periodType?: string;
    // income
    totalRevenue?: number;
    operatingRevenue?: number;
    grossProfit?: number;
    operatingIncome?: number;
    netIncome?: number;
    /** 지배주주 순이익 — 한국 PER의 분자(`mapKeyMetrics`). 없으면 `netIncome`으로 떨어진다. */
    netIncomeCommonStockholders?: number;
    EBITDA?: number;
    basicEPS?: number;
    dilutedEPS?: number;
    // balance sheet
    totalAssets?: number;
    currentAssets?: number;
    totalLiabilitiesNetMinorityInterest?: number;
    currentLiabilities?: number;
    cashCashEquivalentsAndShortTermInvestments?: number;
    totalDebt?: number;
    netDebt?: number;
    stockholdersEquity?: number;
    // cash flow
    operatingCashFlow?: number;
    capitalExpenditure?: number;
    freeCashFlow?: number;
    cashDividendsPaid?: number;
}

export interface YahooStatements {
    /** 모두 최신순(newest first)으로 정렬되어 있다 — 도메인 행 계약과 동일. */
    income: YahooStatementRaw[];
    balance: YahooStatementRaw[];
    cashFlow: YahooStatementRaw[];
}

const EMPTY: YahooStatements = { income: [], balance: [], cashFlow: [] };

const cache = new Map<
    string,
    { at: number; value: Promise<YahooStatements> }
>();

/** @internal 테스트에서 케이스 간 캐시를 비운다. */
export function _resetYahooStatementsCacheForTest(): void {
    cache.clear();
}

function lookbackStart(period: StatementPeriod): string {
    const years =
        period === 'annual' ? ANNUAL_LOOKBACK_YEARS : QUARTERLY_LOOKBACK_YEARS;
    const d = new Date();
    d.setUTCFullYear(d.getUTCFullYear() - years);
    return toUtcIsoDate(d);
}

/**
 * 매출이 빠진 행을 `operatingRevenue`로 채운다.
 *
 * yahoo 시계열이 `totalRevenue`를 어느 종목에도 주지 않는다(2026-12-23 실측, 미국 종목도 같다. EPS와 주식 수도 함께
 * 빠졌다). 그대로 두면 매출과 이익률이 모두 비어 재무 점수표의 수익성을 매길 수 없다. 한국 상장사 15곳을 비교하니
 * `operatingRevenue`는 매출원가가 있는 10곳에서 매출총이익 + 매출원가와 같았고, 매출원가가 없는 은행·보험사에도 있었다.
 * 둘 다 없는 종목(증권사 한 곳)은 빈 채로 둔다.
 */
function withRevenue(row: YahooStatementRaw): YahooStatementRaw {
    const revenue = row.totalRevenue ?? row.operatingRevenue;
    return revenue === undefined ? row : { ...row, totalRevenue: revenue };
}

async function fetchModule(
    symbol: string,
    module: 'financials' | 'balance-sheet' | 'cash-flow',
    period: StatementPeriod
): Promise<YahooStatementRaw[]> {
    try {
        const rows = await yahooFinance.fundamentalsTimeSeries(
            symbol,
            {
                period1: lookbackStart(period),
                module,
                // 도메인의 `'quarter'`와 yahoo의 `'quarterly'`는 표기가 다르다.
                type: period === 'annual' ? 'annual' : 'quarterly',
            },
            // 스키마 검증을 끄는 근거는 `yahooFundamentalSource`의
            // `SKIP_SCHEMA_VALIDATION` 주석 참조 — 필드 하나의 결측이 제표 전체를
            // 버리게 두지 않는다.
            { validateResult: false }
        );
        // yahoo는 오래된 기간부터 반환한다. 도메인 계약(newest first)에 맞춰 뒤집는다 —
        // 이 순서를 어기면 성장률이 부호까지 반대로 계산된다.
        //
        // Safe cast: `fundamentalsTimeSeries`의 반환 타입은 module 인자에 따라 필드가
        // 완전히 달라지는 넓은 형태라 세 제표의 합집합인 우리 타입과 구조적으로
        // 대응하지 않는다. `YahooStatementRaw`는 모든 필드를 optional로 선언하고
        // 매핑 단계가 결측을 `null`로 흡수하므로 형상이 어긋나도 런타임에서 안전하다.
        return (rows as unknown as YahooStatementRaw[])
            .toReversed()
            .map(withRevenue);
    } catch (e) {
        console.warn(
            '[yahooStatements] fetch failed',
            symbol,
            module,
            redactDbErrorForLog(e)
        );
        return [];
    }
}

async function fetchAll(
    symbol: string,
    period: StatementPeriod
): Promise<YahooStatements> {
    const [income, balance, cashFlow] = await Promise.all([
        fetchModule(symbol, 'financials', period),
        fetchModule(symbol, 'balance-sheet', period),
        fetchModule(symbol, 'cash-flow', period),
    ]);
    return { income, balance, cashFlow };
}

/**
 * 심볼×주기 단위로 세 재무제표를 한 번에 가져온다. `DEDUP_WINDOW_MS` 안의 중복 호출은
 * 같은 promise를 공유한다 — 재무제표 탭은 6개 메서드를 병렬로 부르므로 dedup이 없으면
 * 한 종목이 yahoo에 18번 동시 요청을 보낸다.
 *
 * throw하지 않는다. 모듈 단위로 실패를 흡수해 빈 배열로 degrade하므로, 일부 제표가
 * 없는 종목(신규 상장 등)도 나머지는 정상 렌더된다.
 */
export function getYahooStatements(
    symbol: string,
    period: StatementPeriod
): Promise<YahooStatements> {
    const key = statementsCacheKey(symbol, period);
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < DEDUP_WINDOW_MS) return hit.value;

    const value = fetchAll(symbol.toUpperCase(), period).catch((e: unknown) => {
        console.warn(
            '[yahooStatements] fetch failed',
            key,
            redactDbErrorForLog(e)
        );
        cache.delete(key);
        return EMPTY;
    });
    cache.set(key, { at: Date.now(), value });
    return value;
}

function statementsCacheKey(symbol: string, period: StatementPeriod): string {
    return `${symbol.toUpperCase()}:${period}`;
}

/**
 * 재무상태표 한 장만 가져온다.
 *
 * PBR·부채비율의 분모(자기자본·총자산)만 필요한 호출부를 위한 경량 경로다.
 * `getYahooStatements`를 쓰면 손익·현금흐름까지 3개 모듈을 함께 받는데, 그 두 개는
 * 그대로 버려져 yahoo 호출 2회가 낭비된다 — 사용자가 financials 탭을 열지 않고
 * fundamental 탭만 보는 가장 흔한 경로에서 매번 발생한다.
 *
 * **캐시는 `getYahooStatements`와 공유한다.** 같은 심볼·주기의 전체 제표가 이미
 * 캐시에 있으면 그걸 그대로 쓰고, 없을 때만 balance-sheet 하나를 받아 부분 결과로
 * 채운다. 반대로 이 함수가 먼저 캐시를 채운 뒤 전체 제표가 필요해지면 income·cashFlow가
 * 빈 배열이 되므로, **그 경우는 캐시를 재사용하지 않고 전체를 다시 받는다**(아래 참조).
 */
export function getYahooBalanceSheet(
    symbol: string,
    period: StatementPeriod
): Promise<YahooStatementRaw[]> {
    return getSingleStatement(symbol, period, 'balance-sheet', 'balance');
}

/**
 * 손익계산서 한 장만 가져온다 — {@link getYahooBalanceSheet}의 손익 대응물.
 *
 * 한국 PER·EPS의 분자를 최근 4분기 순이익 합(TTM)으로 계산하려고 분기 손익만 필요한 호출부
 * (`yahooFundamentalSource`)를 위한 경로다. yahoo 요약 통계의 `netIncomeToCommon`은 회계연도
 * 갱신이 멈춘 종목이 있다(실측 2026-10-22: 피노 033790.KQ가 2022년 값이라 PER 12,249배).
 * 캐시 공유 규칙은 {@link getYahooBalanceSheet}와 같다.
 */
export function getYahooIncomeStatement(
    symbol: string,
    period: StatementPeriod
): Promise<YahooStatementRaw[]> {
    return getSingleStatement(symbol, period, 'financials', 'income');
}

function getSingleStatement(
    symbol: string,
    period: StatementPeriod,
    module: 'financials' | 'balance-sheet',
    field: 'income' | 'balance'
): Promise<YahooStatementRaw[]> {
    const key = statementsCacheKey(symbol, period);
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < DEDUP_WINDOW_MS) {
        return hit.value.then(s => s[field]);
    }

    // 부분 결과를 공유 캐시에 넣지 않는다 — 넣으면 뒤이어 전체 제표를 요구하는
    // 호출부가 빈 income/cashFlow를 캐시 히트로 받아 재무 탭이 통째로 비어 버린다.
    // 그 사고를 막는 대신 이 경로가 캐시를 채우지 못하는 비용을 감수한다.
    return fetchModule(symbol.toUpperCase(), module, period).catch(
        (e: unknown) => {
            console.warn(
                '[yahooStatements] single-module fetch failed',
                key,
                module,
                redactDbErrorForLog(e)
            );
            return [];
        }
    );
}
