import 'server-only';
import type {
    BalanceSheetRow,
    CashFlowGrowthRow,
    CashFlowRow,
    FinancialGrowthRow,
    FinancialStatementsProvider,
    IncomeGrowthRow,
    IncomeStatementRow,
    StatementPeriod,
} from '@y0ngha/siglens-core';
import { cache } from 'react';
import { getOrSetCache } from '@/shared/cache/getOrSetCache';
import { revenueKeySuffix } from '@/shared/cache/revenueKeySuffix';
import { FMP_STATEMENTS_CACHE_TTL_SECONDS } from '@/shared/config/time';
import { toUtcIsoDate } from '@/shared/lib/isoDate';
import { cachedListWithLimit } from './cachedListWithLimit';
import {
    isAwaitingNextStatement,
    statementsTtlSeconds,
} from './statementsCachePolicy';
import { sym } from './symKey';

/**
 * Cold-cache fetch는 항상 이 고정 상한으로 inner를 호출하고 전체 배열을 캐싱한다.
 * 호출자의 `limit`은 캐시된 배열을 읽을 때 `.slice(0, limit)`로 적용한다.
 *
 * 이렇게 하지 않고 호출자의 `limit`을 그대로 inner에 넘기면, 키에 `limit`이 없으므로
 * cold `limit=2` 호출이 2행만 캐싱하고 이후 `limit=10` 호출이 그 2행만 받는 truncation
 * 버그가 생긴다. `limit`을 키에 포함하는 대안은 같은 심볼+기간에 대해 캐시 엔트리가
 * limit별로 쪼개져(캐시 키 폭증) FMP 호출 절감 효과가 떨어진다. 최대치를 한 번 fetch해
 * 단일 엔트리에 캐싱하고 읽을 때 slice하는 쪽이 키 스킴(`:<SYM>:<period>`)을 유지하면서
 * 모든 limit을 만족시킨다.
 *
 * 40은 분기 데이터 ~10년(40분기) 또는 연간 데이터 40년을 커버한다 — UI가 표시하는
 * 5~10행보다 충분히 크고, FMP가 무료 플랜에서 돌려주는 행 수 상한과도 정합적이다.
 */
const MAX_STATEMENT_LIMIT = 40;

const cashFlowKey = (symbol: string, period: StatementPeriod): string =>
    `financials:cashflow:${sym(symbol)}:${period}`;

const incomeGrowthKey = (symbol: string, period: StatementPeriod): string =>
    `financials:income-growth:${sym(symbol)}:${period}${revenueKeySuffix(symbol)}`;

const incomeKey = (symbol: string, period: StatementPeriod): string =>
    `financials:income:${sym(symbol)}:${period}${revenueKeySuffix(symbol)}`;

const financialGrowthKey = (symbol: string, period: StatementPeriod): string =>
    `financials:financial-growth:${sym(symbol)}:${period}${revenueKeySuffix(symbol)}`;

/** 다음 실적 예정일을 돌려주는 함수 — 일정이 없거나 조회에 실패하면 던지지 않고 `null`이어야 한다. */
export type NextEarningsDateSource = (symbol: string) => Promise<string | null>;

/** 결산일(`date`)을 실은 재무제표 행 — 손익·재무상태·현금흐름표. */
interface DatedRow {
    date: string;
}

/** 결산 이름표만 있는 성장률 행. */
interface LabelledRow {
    fiscalYear: string;
    period: string;
}

/**
 * `FinancialStatementsProvider`를 감싸 메서드별 Redis 캐싱을 주입하는 데코레이터.
 *
 * 재무제표(income/balance/cashflow) 및 성장률 시계열은 회사가 새 결산을 낼 때만 바뀐다. FMP
 * 경로는 새 결산이 나올 수 없는 동안 7일, 나올 수 있는 동안 24시간 둔다
 * (`statementsCachePolicy.ts`). 각 메서드는 `React.cache`로 RSC 요청 스코프
 * dedup + `getOrSetCache`로 cross-request Redis 캐싱을 적용한다.
 *
 * inner throw(FMP 장애)는 빈 배열 `[]`로 graceful fallback해 페이지 렌더를 막지 않는다.
 * 장애 결과는 캐싱되지 않는다(`getOrSetCache`는 fetcher가 throw하면 set을 건너뜀) —
 * 이후 요청에서 재시도할 수 있다.
 *
 * 키 스킴: `financials:<type>:<SYM>:<period>` — 예) `financials:income:AAPL:annual`.
 * 매출이 든 income·income-growth·financial-growth는 한국 종목이면 끝에 `:v2`가 붙는다
 * (`revenueKeySuffix`).
 * symbol은 항상 대문자로 정규화해 대소문자 차이로 캐시가 분리되는 것을 막는다.
 * `limit`은 캐시 키에 포함하지 않는다 — 대신 항상 `MAX_STATEMENT_LIMIT`로 fetch·캐싱하고
 * 호출자의 `limit`은 읽을 때 slice로 적용한다(상세는 `MAX_STATEMENT_LIMIT` JSDoc 참고).
 */
export class CachedFinancialStatementsProvider implements FinancialStatementsProvider {
    /**
     * @param nextEarningsDate 주면 결산 주기에 맞춰 TTL을 늘린다. 주지 않으면(yahoo 경로) 늘
     *   24시간이다.
     */
    constructor(
        private readonly inner: FinancialStatementsProvider,
        private readonly nextEarningsDate: NextEarningsDateSource | null = null
    ) {}

    /** 가장 최근 결산일이 `latestPeriodEnd`인 재무제표의 TTL(초). 던지지 않는다. */
    private async ttlFor(
        symbol: string,
        period: StatementPeriod,
        latestPeriodEnd: string | null
    ): Promise<number> {
        if (this.nextEarningsDate === null)
            return FMP_STATEMENTS_CACHE_TTL_SECONDS;
        const today = toUtcIsoDate(new Date());
        const earningsDate = isAwaitingNextStatement(
            latestPeriodEnd,
            period,
            today
        )
            ? await this.nextEarningsDate(symbol)
            : null;
        return statementsTtlSeconds(
            latestPeriodEnd,
            period,
            earningsDate,
            today
        );
    }

    /** 결산일을 실은 표의 TTL 함수. FMP는 최신 결산을 맨 앞에 준다. */
    private statementTtl(
        symbol: string,
        period: StatementPeriod
    ): (rows: readonly DatedRow[]) => Promise<number> {
        return rows => this.ttlFor(symbol, period, rows[0]?.date ?? null);
    }

    /**
     * 성장률 행의 TTL 함수. 성장률 행에는 결산일이 없어 같은 결산의 손익계산서에서 가져온다(같은
     * Redis 키라 대개 캐시 hit이고, 6종을 함께 읽는 화면에서는 진행 중인 요청을 나눠 쓴다). 손익이
     * 비었거나 다른 결산이면 날짜를 모르는 것으로 보고 24시간 둔다.
     */
    private growthTtl(
        symbol: string,
        period: StatementPeriod
    ): (rows: readonly LabelledRow[]) => Promise<number> {
        return async rows => {
            const latest = rows[0];
            if (this.nextEarningsDate === null || latest === undefined)
                return FMP_STATEMENTS_CACHE_TTL_SECONDS;
            const [income] = await this.getIncomeStatements(symbol, period, 1);
            const isSamePeriod =
                income?.fiscalYear === latest.fiscalYear &&
                income?.period === latest.period;
            return this.ttlFor(
                symbol,
                period,
                isSamePeriod ? income.date : null
            );
        };
    }

    getIncomeStatements = cache(
        (
            symbol: string,
            period: StatementPeriod,
            limit: number
        ): Promise<IncomeStatementRow[]> =>
            cachedListWithLimit(
                incomeKey(symbol, period),
                this.statementTtl(symbol, period),
                limit,
                () =>
                    this.inner.getIncomeStatements(
                        symbol,
                        period,
                        MAX_STATEMENT_LIMIT
                    ),
                {
                    onError: 'empty',
                    logPrefix: '[CachedFinancials] income failed:',
                }
            )
    );

    getBalanceSheets = cache(
        (
            symbol: string,
            period: StatementPeriod,
            limit: number
        ): Promise<BalanceSheetRow[]> =>
            cachedListWithLimit(
                `financials:balance:${sym(symbol)}:${period}`,
                this.statementTtl(symbol, period),
                limit,
                () =>
                    this.inner.getBalanceSheets(
                        symbol,
                        period,
                        MAX_STATEMENT_LIMIT
                    ),
                {
                    onError: 'empty',
                    logPrefix: '[CachedFinancials] balance failed:',
                }
            )
    );

    getCashFlowStatements = cache(
        (
            symbol: string,
            period: StatementPeriod,
            limit: number
        ): Promise<CashFlowRow[]> =>
            cachedListWithLimit(
                cashFlowKey(symbol, period),
                this.statementTtl(symbol, period),
                limit,
                () =>
                    this.inner.getCashFlowStatements(
                        symbol,
                        period,
                        MAX_STATEMENT_LIMIT
                    ),
                {
                    onError: 'empty',
                    logPrefix: '[CachedFinancials] cashflow failed:',
                }
            )
    );

    getIncomeStatementGrowths = cache(
        (
            symbol: string,
            period: StatementPeriod,
            limit: number
        ): Promise<IncomeGrowthRow[]> =>
            cachedListWithLimit(
                incomeGrowthKey(symbol, period),
                this.growthTtl(symbol, period),
                limit,
                () =>
                    this.inner.getIncomeStatementGrowths(
                        symbol,
                        period,
                        MAX_STATEMENT_LIMIT
                    ),
                {
                    onError: 'empty',
                    logPrefix: '[CachedFinancials] income-growth failed:',
                }
            )
    );

    getFinancialGrowths = cache(
        (
            symbol: string,
            period: StatementPeriod,
            limit: number
        ): Promise<FinancialGrowthRow[]> =>
            cachedListWithLimit(
                financialGrowthKey(symbol, period),
                this.growthTtl(symbol, period),
                limit,
                () =>
                    this.inner.getFinancialGrowths(
                        symbol,
                        period,
                        MAX_STATEMENT_LIMIT
                    ),
                {
                    onError: 'empty',
                    logPrefix: '[CachedFinancials] financial-growth failed:',
                }
            )
    );

    getCashFlowGrowths = cache(
        (
            symbol: string,
            period: StatementPeriod,
            limit: number
        ): Promise<CashFlowGrowthRow[]> =>
            cachedListWithLimit(
                `financials:cashflow-growth:${sym(symbol)}:${period}`,
                this.growthTtl(symbol, period),
                limit,
                () =>
                    this.inner.getCashFlowGrowths(
                        symbol,
                        period,
                        MAX_STATEMENT_LIMIT
                    ),
                {
                    onError: 'empty',
                    logPrefix: '[CachedFinancials] cashflow-growth failed:',
                }
            )
    );

    /**
     * 최신 연간 현금흐름표 한 행. 펀더멘털 탭(`CachedFundamentalProvider.getCashFlowStatement`)이
     * 쓴다 — 그 탭은 따로 `cash-flow-statement`를 받아 `fundamental:cash-flow` 키에 두었는데,
     * 그건 이 클래스가 `financials:cashflow:<SYM>:annual`에 이미 둔 응답의 첫 행과 같은
     * 데이터라 FMP 호출만 종목당 하루 한 번 더 났다. 그래서 같은 키를 같은 fetcher로 읽는다.
     *
     * 목록 메서드와 달리 **FMP 장애를 삼키지 않고 throw한다.** 펀더멘털 탭은 throw를 받아야
     * `staticSymbolCache`가 결과를 굽지 않고 ISR 주기를 줄인다(`degradeSection`). 빈 배열로
     * 바꾸면 장애가 "데이터 없음"으로 하루 동안 굳는다.
     */
    getLatestAnnualCashFlow = cache(
        async (symbol: string): Promise<CashFlowRow | null> => {
            const rows = await getOrSetCache(
                cashFlowKey(symbol, 'annual'),
                this.statementTtl(symbol, 'annual'),
                () =>
                    this.inner.getCashFlowStatements(
                        symbol,
                        'annual',
                        MAX_STATEMENT_LIMIT
                    )
            );
            return rows[0] ?? null;
        }
    );

    /**
     * 최신 연간 손익 성장률 한 행. {@link getLatestAnnualCashFlow}와 같은 이유로
     * `getIncomeStatementGrowths`의 연간 키(`incomeGrowthKey`)를 공유하고, FMP 장애는 throw한다.
     */
    getLatestAnnualIncomeGrowth = cache(
        async (symbol: string): Promise<IncomeGrowthRow | null> => {
            const rows = await getOrSetCache(
                incomeGrowthKey(symbol, 'annual'),
                this.growthTtl(symbol, 'annual'),
                () =>
                    this.inner.getIncomeStatementGrowths(
                        symbol,
                        'annual',
                        MAX_STATEMENT_LIMIT
                    )
            );
            return rows[0] ?? null;
        }
    );
}
