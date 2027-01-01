import type {
    EarningsReport,
    FundamentalAnalystEstimateInput,
    FundamentalCashFlowInput,
    FundamentalDataProvider,
    FundamentalFinancialScoresInput,
    FundamentalGradesConsensusInput,
    FundamentalGrowthInput,
    FundamentalPeerInput,
    FundamentalPriceTargetConsensusInput,
    FundamentalPriceTargetSummaryInput,
    FundamentalProfile,
    FundamentalRatiosInput,
    FundamentalSectorHistoricalInput,
    FundamentalSectorPerformanceInput,
    FundamentalValuationMetrics,
    GradesAction,
    GradesEvent,
} from '@y0ngha/siglens-core';
import { toUtcIsoDate } from '@/shared/lib/isoDate';
import { positiveOrNull } from '@/shared/lib/positiveOrNull';
import { normalizeReportedCurrency } from '@/shared/lib/reportedCurrency';
import { fmpGet } from './httpClient';
import { toFiniteNumber } from './toFiniteNumber';
import type {
    RawFmpAnalystEstimate,
    RawFmpCashFlowStatement,
    RawFmpEarningsReport,
    RawFmpFinancialScore,
    RawFmpGradesConsensus,
    RawFmpGradesEvent,
    RawFmpIncomeGrowth,
    RawFmpKeyMetricsTtm,
    RawFmpPriceTargetConsensus,
    RawFmpPriceTargetSummary,
    RawFmpProfile,
    RawFmpRatiosTtm,
    RawFmpSectorPerformance,
    RawFmpStockPeer,
} from './types';

const ANALYST_ESTIMATES_PERIOD = 'annual';
const ANALYST_ESTIMATES_PAGE = '0';
const ANALYST_ESTIMATES_LIMIT = '10';
const EARNINGS_REPORT_LIMIT = 5;

/** Raw TTM valuation pair fetched together (key-metrics-ttm + ratios-ttm); either side may be `null`. */
interface ValuationRaw {
    metrics: RawFmpKeyMetricsTtm | null;
    ratios: RawFmpRatiosTtm | null;
}

/** Company profile with the price its `marketCap` was computed at (`null` when FMP omits it). */
export interface PricedProfile {
    profile: FundamentalProfile;
    providerPrice: number | null;
}

/** TTM multiples and ratios with what is needed to restate the multiples at another price. */
export interface PricedTtm {
    keyMetrics: FundamentalValuationMetrics;
    ratios: FundamentalRatiosInput;
    /**
     * FMP's quote price fetched together with the multiples, which FMP computes at its live price.
     * Not derived from `P/E × EPS` or a market-cap ratio: FMP's per-share EPS uses another share
     * count than its multiples, and the TTM market cap is in the reporting currency, which for EUR
     * filers sits close enough to USD to pass for a price move. Measured 2026-12-30: RIVN 11.70 vs
     * 12.80, ASML cap ratio 0.94. Re-check by comparing `quote.price` with
     * `priceToEarningsRatioTTM × netIncomePerShareTTM`, and the two `marketCap`s.
     */
    providerPrice: number | null;
    /**
     * Market cap as a fraction of enterprise value — the part of EV/EBITDA that moves with the
     * price. Above 1 for a net-cash company. `null` when FMP gave no way to split EV.
     */
    equityShareOfEv: number | null;
}

function toKeyMetrics({
    metrics,
    ratios,
}: ValuationRaw): FundamentalValuationMetrics | null {
    if (metrics === null && ratios === null) return null;
    return {
        peRatioTTM: toFiniteNumber(
            ratios?.priceToEarningsRatioTTM ?? metrics?.peRatioTTM
        ),
        priceToSalesRatioTTM: toFiniteNumber(
            ratios?.priceToSalesRatioTTM ?? metrics?.priceToSalesRatioTTM
        ),
        pbRatioTTM: toFiniteNumber(
            ratios?.priceToBookRatioTTM ?? metrics?.pbRatioTTM
        ),
        pegRatioTTM: toFiniteNumber(
            ratios?.priceToEarningsGrowthRatioTTM ?? metrics?.pegRatioTTM
        ),
        enterpriseValueOverEBITDATTM: toFiniteNumber(
            metrics?.evToEBITDATTM ??
                ratios?.enterpriseValueMultipleTTM ??
                metrics?.enterpriseValueOverEBITDATTM
        ),
        epsTTM: toFiniteNumber(ratios?.netIncomePerShareTTM ?? metrics?.epsTTM),
    };
}

function toRatios({
    metrics,
    ratios,
}: ValuationRaw): FundamentalRatiosInput | null {
    if (ratios === null && metrics === null) return null;
    return {
        returnOnEquityTTM: toFiniteNumber(
            metrics?.returnOnEquityTTM ?? ratios?.returnOnEquityTTM
        ),
        returnOnAssetsTTM: toFiniteNumber(
            metrics?.returnOnAssetsTTM ?? ratios?.returnOnAssetsTTM
        ),
        operatingProfitMarginTTM: toFiniteNumber(
            ratios?.operatingProfitMarginTTM
        ),
        netProfitMarginTTM: toFiniteNumber(ratios?.netProfitMarginTTM),
        debtRatioTTM: toFiniteNumber(
            ratios?.debtToAssetsRatioTTM ?? ratios?.debtRatioTTM
        ),
        currentRatioTTM: toFiniteNumber(
            ratios?.currentRatioTTM ?? metrics?.currentRatioTTM
        ),
    };
}

function equityShareOfEv(
    { metrics }: ValuationRaw,
    evToEbitda: number | null
): number | null {
    const marketCap = toFiniteNumber(metrics?.marketCap);
    const enterpriseValue = toFiniteNumber(metrics?.enterpriseValueTTM);
    if (marketCap !== null && enterpriseValue !== null && enterpriseValue !== 0)
        return marketCap / enterpriseValue;
    const netDebtToEbitda = toFiniteNumber(metrics?.netDebtToEBITDATTM);
    if (netDebtToEbitda === null || evToEbitda === null || evToEbitda === 0)
        return null;
    return 1 - netDebtToEbitda / evToEbitda;
}

export interface FmpEarningsReportItem {
    symbol: string;
    earningsDate: string;
    epsActual: number | null;
    epsEstimated: number | null;
    revenueActual: number | null;
    revenueEstimated: number | null;
    lastUpdated: string | null;
    rawPayload: RawFmpEarningsReport;
}

const GRADES_ACTION_MAP: Record<string, GradesAction> = {
    upgrade: 'upgrade',
    downgrade: 'downgrade',
    maintained: 'maintained',
    reiterated: 'maintained',
    initiated: 'initiated',
    'initiated coverage': 'initiated',
};

/** Map a FMP action string to the domain `GradesAction` union; unknown strings fall back to `'other'`. */
function toGradesAction(raw: string): GradesAction {
    return GRADES_ACTION_MAP[raw.toLowerCase()] ?? 'other';
}

function toEarningsDate(value: RawFmpEarningsReport): string | null {
    if (typeof value.date === 'string') return value.date;
    return typeof value.earningsDate === 'string' ? value.earningsDate : null;
}

/**
 * Picks the consensus row for the fiscal year in progress: the earliest
 * period end on or after today. FMP returns annual rows newest-first reaching
 * about five years ahead, so taking `arr[0]` (the previous behaviour) served
 * e.g. NVDA's FY2031 consensus (EPS 20, revenue $1.1T) as if it were current —
 * in the fundamental tab, the fundamental-analysis prompt and the agent tool.
 * Falls back to the most recent past row when no future row exists, and to
 * `arr[0]` when rows carry no parsable date.
 */
export function currentFiscalYearRow(
    arr: readonly RawFmpAnalystEstimate[],
    now: Date
): RawFmpAnalystEstimate | undefined {
    const today = toUtcIsoDate(now);
    const dated = arr
        .filter(
            (r): r is RawFmpAnalystEstimate & { date: string } =>
                typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(r.date)
        )
        .toSorted((a, b) => a.date.localeCompare(b.date));
    if (dated.length === 0) return arr[0];
    return (
        dated.find(r => r.date.slice(0, 10) >= today) ?? dated[dated.length - 1]
    );
}

/** FMP adapter implementing `FundamentalDataProvider`. Uses `fmpGet` for all HTTP calls. */
export class FmpFundamentalClient implements FundamentalDataProvider {
    /** Fetch company profile; returns `null` when FMP returns an empty array. */
    async getProfile(symbol: string): Promise<FundamentalProfile | null> {
        return (await this.getPricedProfile(symbol))?.profile ?? null;
    }

    /** {@link getProfile} plus the share price FMP computed the market cap with. */
    async getPricedProfile(symbol: string): Promise<PricedProfile | null> {
        const arr = await fmpGet<RawFmpProfile[]>('profile', { symbol });
        const r = arr[0];
        if (!r) return null;
        const marketCap = toFiniteNumber(r.marketCap ?? r.mktCap);
        if (marketCap === null) return null;
        return {
            profile: {
                symbol: r.symbol,
                companyName: r.companyName,
                sector: r.sector,
                industry: r.industry,
                marketCap,
                ceo: r.ceo,
                website: r.website,
                description: r.description,
            },
            providerPrice: toFiniteNumber(r.price),
        };
    }

    /**
     * 진행 중인 valuation fetch를 심볼별로 공유하는 in-flight 메모이즈 맵.
     * 완료(성공·실패) 시 finally로 제거하므로 누수 없이 "같은 요청에서 동시에
     * 들어온 호출"만 합쳐진다. cross-request 캐싱은 CachedFundamentalProvider(Redis)가
     * 담당한다.
     */
    private valuationInflight = new Map<string, Promise<ValuationRaw>>();

    /**
     * key-metrics-ttm + ratios-ttm을 한 번에 fetch해 raw 쌍을 반환한다.
     * getKeyMetricsTtm과 getRatiosTtm이 같은 요청에서 동시에 호출돼도(core의
     * Promise.all) in-flight 공유로 각 엔드포인트 fetch가 1회로 수렴한다. React.cache는
     * RSC 렌더 스코프 전용이라 Server Action(분석 경로)에서는 dedup되지 않으므로
     * 인스턴스 in-flight 맵을 쓴다. 요청을 넘는 캐시는 데코레이터의 Redis 계층뿐이다.
     *
     * in-flight 맵 키는 대문자로 정규화한다(예: 'aapl' → 'AAPL'). Redis 계층은
     * 이미 대문자 키를 사용하며, 혼합 케이스 동시 호출('aapl' + 'AAPL')이 각각 별도
     * in-flight 항목으로 취급되는 중복 fetch 결함을 방지한다. 실제 FMP fetch에는 원래
     * `symbol` 인수를 그대로 전달한다(FMP는 케이스 무관).
     *
     * FMP 장애(429/5xx/timeout)는 `fmpGet`을 통해 그대로 throw된다 — 다른 9개
     * 메서드와 동일한 계약. 이전엔 `getOptionalArray`로 에러를 `[]`로 삼켜 null을
     * 반환했는데, 그 null이 Redis 데코레이터(CachedFundamentalProvider)에 1h TTL로
     * 캐싱돼 일시적 blip이 "valuation 데이터 없음"으로 fleet-wide 고정되는 cache
     * poisoning 버그가 있었다. 이제 throw가 전파되므로 getOrSetCache가 장애 결과를
     * 캐싱하지 못한다(빈 200 → `[]` → null 캐싱은 정상 동작으로 유지). 데코레이터가
     * 이 throw를 catch해 graceful null로 변환하는 책임을 진다.
     */
    private async fetchValuationFromFmp(symbol: string): Promise<ValuationRaw> {
        const [metricsArr, ratiosArr] = await Promise.all([
            fmpGet<RawFmpKeyMetricsTtm[]>('key-metrics-ttm', { symbol }),
            fmpGet<RawFmpRatiosTtm[]>('ratios-ttm', { symbol }),
        ]);
        return { metrics: metricsArr[0] ?? null, ratios: ratiosArr[0] ?? null };
    }

    private getValuationRaw(symbol: string): Promise<ValuationRaw> {
        const key = symbol.toUpperCase();
        const inflight = this.valuationInflight.get(key);
        if (inflight !== undefined) return inflight;

        const pending = this.fetchValuationFromFmp(symbol);

        this.valuationInflight.set(key, pending);
        // 정리(in-flight 제거)는 성공·실패 모두에서 수행한다. `pending`이 reject되면
        // 이 derived 체인도 reject되는데, 호출부는 반환된 `pending`을 직접 await/catch하지
        // 이 정리 체인을 관찰하지 않으므로 .catch(() => {})로 별도 흡수해 unhandled
        // rejection을 막는다(실제 에러는 호출부가 그대로 받는다).
        void pending
            .finally(() => this.valuationInflight.delete(key))
            .catch(() => {});
        return pending;
    }

    /** Fetch TTM key metrics (valuation multiples + EPS); returns `null` when unavailable. */
    async getKeyMetricsTtm(
        symbol: string
    ): Promise<FundamentalValuationMetrics | null> {
        return toKeyMetrics(await this.getValuationRaw(symbol));
    }

    /** Fetch TTM profitability and financial health ratios; returns `null` when unavailable. */
    async getRatiosTtm(symbol: string): Promise<FundamentalRatiosInput | null> {
        return toRatios(await this.getValuationRaw(symbol));
    }

    /**
     * {@link getKeyMetricsTtm} and {@link getRatiosTtm} from one FMP pair, plus what is needed to
     * restate the price-based multiples at another price. `null` when both endpoints are empty, in
     * which case the quote is not requested. A failed quote throws like the other two endpoints:
     * going on without it would anchor at a price up to 6 hours old and cache that for up to 7 days.
     */
    async getPricedTtm(symbol: string): Promise<PricedTtm | null> {
        const raw = await this.getValuationRaw(symbol);
        const keyMetrics = toKeyMetrics(raw);
        const ratios = toRatios(raw);
        if (keyMetrics === null || ratios === null) return null;
        const [quote] = await fmpGet<Array<{ price?: number }>>('quote', {
            symbol,
        });
        return {
            keyMetrics,
            ratios,
            providerPrice: toFiniteNumber(quote?.price),
            equityShareOfEv: equityShareOfEv(
                raw,
                keyMetrics.enterpriseValueOverEBITDATTM
            ),
        };
    }

    /** Fetch the latest annual cash flow statement (operating cash flow subset); returns `null` when unavailable. */
    async getCashFlowStatement(
        symbol: string
    ): Promise<FundamentalCashFlowInput | null> {
        const arr = await fmpGet<RawFmpCashFlowStatement[]>(
            'cash-flow-statement',
            { symbol }
        );
        const r = arr[0];
        if (!r) return null;
        return {
            operatingCashFlow: toFiniteNumber(r.operatingCashFlow),
            reportedCurrency: normalizeReportedCurrency(r.reportedCurrency),
        };
    }

    /** Fetch YoY income statement growth (revenue + EPS); returns `null` when unavailable. */
    async getIncomeStatementGrowth(
        symbol: string
    ): Promise<FundamentalGrowthInput | null> {
        const arr = await fmpGet<RawFmpIncomeGrowth[]>(
            'income-statement-growth',
            { symbol }
        );
        const r = arr[0];
        if (!r) return null;
        return {
            growthRevenue: toFiniteNumber(r.growthRevenue),
            growthEPS: toFiniteNumber(r.growthEPS),
        };
    }

    /** Fetch Altman Z-score and Piotroski F-score; returns `null` when unavailable. */
    async getFinancialScores(
        symbol: string
    ): Promise<FundamentalFinancialScoresInput | null> {
        const arr = await fmpGet<RawFmpFinancialScore[]>('financial-scores', {
            symbol,
        });
        const r = arr[0];
        if (!r) return null;
        return {
            altmanZScore: toFiniteNumber(r.altmanZScore),
            piotroskiScore: toFiniteNumber(r.piotroskiScore),
        };
    }

    /** Fetch the peer list for relative valuation context; returns an empty array when unavailable. */
    async getStockPeers(symbol: string): Promise<FundamentalPeerInput[]> {
        const arr = await fmpGet<RawFmpStockPeer[]>('stock-peers', { symbol });
        return arr.flatMap(r => {
            const marketCap = toFiniteNumber(r.marketCap ?? r.mktCap);
            return marketCap === null
                ? []
                : [
                      {
                          symbol: r.symbol,
                          companyName: r.companyName,
                          marketCap,
                      },
                  ];
        });
    }

    /** Fetch annual analyst EPS + revenue consensus estimates; returns `null` when unavailable. */
    async getAnalystEstimates(
        symbol: string
    ): Promise<FundamentalAnalystEstimateInput | null> {
        const arr = await fmpGet<RawFmpAnalystEstimate[]>('analyst-estimates', {
            symbol,
            period: ANALYST_ESTIMATES_PERIOD,
            page: ANALYST_ESTIMATES_PAGE,
            limit: ANALYST_ESTIMATES_LIMIT,
        });
        const r = currentFiscalYearRow(arr, new Date());
        if (!r) return null;
        return {
            estimatedEpsAvg: toFiniteNumber(r.epsAvg ?? r.estimatedEpsAvg),
            estimatedRevenueAvg: toFiniteNumber(
                r.revenueAvg ?? r.estimatedRevenueAvg
            ),
        };
    }

    /**
     * Fetch recent analyst grade-change events; returns events sorted descending by date.
     *
     * **정렬을 여기서 강제한다.** 예전에는 이 JSDoc이 내림차순을 약속하면서 본문은
     * FMP 응답 순서를 그대로 흘려보냈다 — 즉 계약이 상류 API의 관행에만 기대고 있었다.
     * 소비자가 "앞쪽이 최신"을 전제로 목록을 자르기 시작하면(`/[symbol]/news`가
     * 직렬화 상한을 걸며 그렇게 됐다) 상류가 순서를 바꾸는 날 **최신이 잘려 나가고
     * 가장 오래된 것만 남는다** — 렌더는 정상이라 아무도 눈치채지 못한다.
     * 날짜 문자열은 `YYYY-MM-DD` 고정폭이라 사전식 비교가 곧 시간순 비교다.
     */
    async getGrades(symbol: string): Promise<GradesEvent[]> {
        const arr = await fmpGet<RawFmpGradesEvent[]>('grades', {
            symbol,
        });
        return (
            arr
                .map(r => ({
                    symbol: r.symbol,
                    date: r.date,
                    gradingCompany: r.gradingCompany,
                    previousGrade: r.previousGrade,
                    newGrade: r.newGrade,
                    action: toGradesAction(r.action),
                }))
                // 같은 날짜 안에서도 순서를 고정한다. AAPL은 등급 변경이 하루 여러 건이라
                // 직렬화 상한(50)의 경계가 거의 항상 동률 묶음 안에 떨어지는데, 동률의
                // 상대 순서가 FMP 응답 순서에 맡겨져 있으면 재생성마다 다른 이벤트가
                // 살아남아 ISR 블롭이 흔들린다.
                //
                // 세 키를 다 써도 **완전한 전순서는 아니다**(전부 같으면 응답 순서가 남는다).
                // 그리고 비교 대상은 `fmpGet`이 검증 없이 캐스팅한 값이라 런타임에 null일
                // 수 있으므로 `?? ''`로 받는다 — 여기서 TypeError가 나면 등급 섹션 전체가
                // 그 심볼에 대해 degrade된 채 고착된다.
                .toSorted(
                    (a, b) =>
                        (b.date ?? '').localeCompare(a.date ?? '') ||
                        (a.gradingCompany ?? '').localeCompare(
                            b.gradingCompany ?? ''
                        ) ||
                        (a.newGrade ?? '').localeCompare(b.newGrade ?? '')
                )
        );
    }

    /** Fetch the current buy/hold/sell grade consensus breakdown; returns `null` when unavailable. */
    async getGradesConsensus(
        symbol: string
    ): Promise<FundamentalGradesConsensusInput | null> {
        const arr = await fmpGet<RawFmpGradesConsensus[]>('grades-consensus', {
            symbol,
        });
        const r = arr[0];
        if (!r) return null;
        return {
            strongBuy: r.strongBuy,
            buy: r.buy,
            hold: r.hold,
            sell: r.sell,
            strongSell: r.strongSell,
        };
    }

    /** Fetch analyst price target consensus (high / low / median / mean); returns `null` when unavailable. */
    async getPriceTargetConsensus(
        symbol: string
    ): Promise<FundamentalPriceTargetConsensusInput | null> {
        const arr = await fmpGet<RawFmpPriceTargetConsensus[]>(
            'price-target-consensus',
            { symbol }
        );
        const r = arr[0];
        if (!r) return null;
        return {
            targetHigh: toFiniteNumber(r.targetHigh),
            targetLow: toFiniteNumber(r.targetLow),
            targetMedian: toFiniteNumber(r.targetMedian),
            targetConsensus: toFiniteNumber(r.targetConsensus),
        };
    }

    /**
     * Fetch rolling average price targets (1-month, 3-month, 12-month); returns `null` when unavailable.
     *
     * FMP fills an average with `0` when no target was published in that period. It is "no targets", not a
     * zero-dollar target: passed through, the analysis prompt reads it as a -100% target momentum.
     */
    async getPriceTargetSummary(
        symbol: string
    ): Promise<FundamentalPriceTargetSummaryInput | null> {
        const arr = await fmpGet<RawFmpPriceTargetSummary[]>(
            'price-target-summary',
            { symbol }
        );
        const r = arr[0];
        if (!r) return null;
        return {
            lastMonth: {
                avgPriceTarget: positiveOrNull(
                    toFiniteNumber(r.lastMonthAvgPriceTarget)
                ),
            },
            lastQuarter: {
                avgPriceTarget: positiveOrNull(
                    toFiniteNumber(r.lastQuarterAvgPriceTarget)
                ),
            },
            lastYear: {
                avgPriceTarget: positiveOrNull(
                    toFiniteNumber(r.lastYearAvgPriceTarget)
                ),
            },
        };
    }

    /** Fetch sector performance for `date` (YYYY-MM-DD); returns domain-neutral entries. */
    async getSectorPerformanceSnapshot(
        date: string
    ): Promise<FundamentalSectorPerformanceInput[]> {
        const arr = await fmpGet<RawFmpSectorPerformance[]>(
            'sector-performance-snapshot',
            { date }
        );
        return arr.flatMap(r => {
            const changesPercentage = toFiniteNumber(
                r.averageChange ?? r.changesPercentage
            );
            return changesPercentage === null
                ? []
                : [{ sector: r.sector, changesPercentage }];
        });
    }

    /** FMP historical-sector-performance data is unreliable on the current plan (returns stale dates). Stub returns empty so core omits sectorHistorical from the AI prompt. */
    async getHistoricalSectorPerformance(
        _sector: string
    ): Promise<FundamentalSectorHistoricalInput[]> {
        return [];
    }

    /** Fetch the latest earnings report for a symbol; returns `null` when unavailable. */
    async getEarningsReport(symbol: string): Promise<EarningsReport | null> {
        const arr = await this.getEarningsReports(symbol, 1);
        const r = arr[0];
        if (!r) return null;
        return {
            symbol: r.symbol,
            earningsDate: r.earningsDate,
        };
    }

    /** Fetch recent/upcoming earnings rows for news-page comparison; default limit keeps payload small. */
    async getEarningsReports(
        symbol: string,
        limit = EARNINGS_REPORT_LIMIT
    ): Promise<FmpEarningsReportItem[]> {
        const arr = await fmpGet<RawFmpEarningsReport[]>('earnings', {
            symbol,
            limit: String(limit),
        });

        return arr.flatMap(raw => toFmpEarningsReportItem(raw, symbol));
    }
}

/**
 * `symbol`은 **요청한 앱 심볼**을 쓴다 — 응답의 `raw.symbol`이 아니다.
 *
 * `fmpGet`은 요청 심볼을 FMP 표기로 바꿔 보내고(`BRK.B` → `BRK-B`, `toFmpSymbol`) FMP는
 * 응답에 그 FMP 표기를 싣는다. 그 값을 그대로 저장하면 DB 행이 `BRK-B`로 들어가는데, 신선도
 * 판정(`getLatestFetchedAt`)과 비교 조회는 앱 심볼 `BRK.B`로 읽는다. 그러면 행이 영원히 안
 * 보여 매 요청 "오래됨"으로 FMP를 다시 부르고, 뉴스 탭 실적 비교도 늘 비었다. yahoo 어댑터는
 * 원래 요청 심볼을 썼다.
 */
function toFmpEarningsReportItem(
    raw: RawFmpEarningsReport,
    symbol: string
): FmpEarningsReportItem[] {
    const earningsDate = toEarningsDate(raw);
    if (earningsDate === null) return [];

    return [
        {
            symbol,
            earningsDate,
            epsActual: toFiniteNumber(raw.epsActual ?? raw.eps),
            epsEstimated: toFiniteNumber(raw.epsEstimated),
            revenueActual: toFiniteNumber(raw.revenueActual ?? raw.revenue),
            revenueEstimated: toFiniteNumber(raw.revenueEstimated),
            lastUpdated:
                typeof raw.lastUpdated === 'string' ? raw.lastUpdated : null,
            rawPayload: raw,
        },
    ];
}
