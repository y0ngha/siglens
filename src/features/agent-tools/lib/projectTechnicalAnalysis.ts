import type {
    AnalysisResponse,
    BaseRateVerdict,
    FilteredAnalysisResponse,
    KeyLevels,
    MeasuredBaseRate,
    PriceTargets,
    RiskLevel,
    Timeframe,
    Trend,
} from '@y0ngha/siglens-core';
import { withoutLockedPrices } from '@/shared/lib/lockedPriceText';
import {
    isPooledBaseRate,
    resolvePatternBaseRate,
} from '@/shared/lib/patternBaseRate';
import { fitProse, type ProseSpec } from './fitProse';

/**
 * Both the Redis peek path (`getCachedAnalysis.ts`, tier-filtered — arrays may
 * be `null` for a locked info-depth fragment) and the fresh-analysis path
 * (`runFreshAnalysis.ts`, always the full `AnalysisResponse`) feed this
 * projection, so it must tolerate either shape.
 */
type ProjectableAnalysis = AnalysisResponse | FilteredAnalysisResponse;

/**
 * What the agent may say about how a detected pattern's target has fared: the share of
 * past targets that came before the invalidation, the share a target at the same distance
 * on other dates reached first, and the sample size. `verdict` says whether that beats the
 * placebo; the model must not present a target as likely unless it does.
 *
 * `pooled` is true when this pattern has too few samples of its own and core hands back the
 * all-pattern row (`MeasuredBaseRate.key === 'pooled'`): the shares are then the figure for
 * every pattern combined, not this pattern's own rate. Without the flag the agent would quote
 * the pooled number as if it had been measured for this pattern.
 */
interface ProjectedBaseRate {
    eventShare: number;
    placeboShare: number;
    n: number;
    verdict: BaseRateVerdict;
    pooled: boolean;
}

/** One capped entry of `ProjectedTechnicalAnalysis['patterns']`, in detection order. */
interface ProjectedPatternSummary {
    name: string;
    trend: Trend;
    /** `null` when nothing was measured (non-daily bars) or the stored card predates the field. */
    baseRate: ProjectedBaseRate | null;
    summary: string;
}

function projectBaseRate(
    rate: MeasuredBaseRate | null | undefined
): ProjectedBaseRate | null {
    if (rate === null || rate === undefined) return null;
    return {
        eventShare: rate.eventShare,
        placeboShare: rate.placeboShare,
        n: rate.n,
        verdict: rate.verdict,
        pooled: isPooledBaseRate(rate),
    };
}

/** One capped entry of `ProjectedTechnicalAnalysis['candlePatterns']` (the AI analysis's own candle-pattern verdicts — distinct from `BarCandlePattern` in `getBarsIndicators.ts`, which is raw bar-level pattern detection). */
interface ProjectedCandlePatternSummary {
    name: string;
    trend: Trend;
    summary: string;
}

/** One capped, weight-sorted entry of `ProjectedTechnicalAnalysis['strategies']`. */
interface ProjectedStrategySummary {
    name: string;
    trend: Trend;
    summary: string;
}

/**
 * Return shape of `projectTechnicalAnalysis`. `summary`/`trend`/`riskLevel`/
 * `keyLevels`/`priceTargets` are nullable because a `FilteredAnalysisResponse`
 * (tier-locked fragment) carries `null` for a locked field — this projection
 * passes that through unchanged rather than inventing a placeholder.
 */
export type ProjectedTechnicalAnalysis = {
    summary: string | null;
    trend: Trend | null;
    riskLevel: RiskLevel | null;
    keyLevels: KeyLevels | null;
    priceTargets: PriceTargets | null;
    actionRecommendation: NonNullable<
        ProjectableAnalysis['actionRecommendation']
    > | null;
    patterns: ProjectedPatternSummary[];
    candlePatterns: ProjectedCandlePatternSummary[];
    strategies: ProjectedStrategySummary[];
};

/** The model reads a handful of top signals — no reason to ship every skill verdict. */
const MAX_PATTERNS = 5;
/** Caps the AI analysis's own `candlePatterns` verdicts — distinct from `getBarsIndicators.ts`'s raw bar-level pattern detection, which selects via core's `selectLastCandlePatternEntries` (freshest multi + freshest single) rather than a flat cap. */
const MAX_ANALYSIS_CANDLE_PATTERNS = 5;
const MAX_STRATEGIES = 5;

/**
 * 가린 가격(`•••`)을 말하는 문장을 뺀 글. 비회원 분석에만 있다. 모델이 표시를 옮기거나 값을 짐작하지 않게, 넘기기 전에 뺀다.
 */
const openProse = (text: string): string => withoutLockedPrices(text).text;

/**
 * Projects a technical `AnalysisResponse` (or its tier-filtered variant) to
 * the shape both `get_cached_analysis` and `run_fresh_analysis` return, so
 * the model sees one consistent shape regardless of which tool produced it.
 *
 * Drops `indicatorResults` and `trendlines` — the bulk of the payload and
 * never needed by the model, which only reads the summarized verdict. Keeps
 * a capped slice of `patternSummaries`/`strategyResults`/`candlePatterns` so
 * the model can answer "is there a head-and-shoulders?" without the prose
 * summary having to mention it. Patterns keep detection order and carry their
 * measured `baseRate` instead of the catalog `confidenceWeight` (a literature
 * value, not a measurement); strategies still sort by their catalog weight.
 *
 * A stored card that predates `baseRate` gets its row from the same table the panel and the
 * chart use (`resolvePatternBaseRate`), so the agent never reads a different rate from the
 * one on screen. That lookup needs the analysis timeframe; without one the stored value
 * (or `null`) is passed through unchanged.
 */
export function projectTechnicalAnalysis(
    a: ProjectableAnalysis,
    timeframe?: Timeframe
): ProjectedTechnicalAnalysis {
    return {
        summary: a.summary === null ? null : openProse(a.summary),
        trend: a.trend,
        riskLevel: a.riskLevel,
        keyLevels: a.keyLevels,
        priceTargets: a.priceTargets,
        actionRecommendation: a.actionRecommendation ?? null,
        patterns: (a.patternSummaries ?? [])
            .filter(p => p.detected === true)
            .slice(0, MAX_PATTERNS)
            .map(p => ({
                name: p.patternName,
                trend: p.trend,
                baseRate: projectBaseRate(
                    timeframe === undefined
                        ? p.baseRate
                        : resolvePatternBaseRate(p, timeframe)
                ),
                summary: openProse(p.summary),
            })),
        candlePatterns: (a.candlePatterns ?? [])
            .filter(p => p.detected === true)
            .slice(0, MAX_ANALYSIS_CANDLE_PATTERNS)
            .map(p => ({
                name: p.patternName,
                trend: p.trend,
                summary: openProse(p.summary),
            })),
        strategies: (a.strategyResults ?? [])
            .toSorted((x, y) => y.confidenceWeight - x.confidenceWeight)
            .slice(0, MAX_STRATEGIES)
            .map(s => ({
                name: s.strategyName,
                trend: s.trend,
                summary: openProse(s.summary),
            })),
    };
}

/**
 * The `fitProse` field spec for a `projectTechnicalAnalysis` result —
 * `summary` is free-form prose; `patterns`/`candlePatterns`/`strategies`
 * are variable-length lists (already capped, but a realistic analysis can
 * still carry enough Korean prose per entry to overflow the budget).
 * `keyLevels`, `priceTargets` and `actionRecommendation` are bounded
 * structured objects (numbers + a handful of short fields) and are left
 * untouched by the fit.
 */
function technicalProseSpec(
    projected: ProjectedTechnicalAnalysis
): Record<string, ProseSpec> {
    return {
        summary: { kind: 'text', value: projected.summary },
        patterns: { kind: 'list', value: projected.patterns },
        candlePatterns: { kind: 'list', value: projected.candlePatterns },
        strategies: { kind: 'list', value: projected.strategies },
    };
}

/**
 * Fits an already-assembled technical-analysis envelope's `analysis` leaf
 * (a `projectTechnicalAnalysis` result) to `CACHED_ANALYSIS_MAX_CHARS`.
 *
 * Shared by `get_cached_analysis` (Redis peek path) and `run_fresh_analysis`
 * so an oversized technical projection is protected IDENTICALLY regardless
 * of which tool produced it. Before this helper existed, only the fresh
 * path ran `fitProse` — the Redis path returned `projectTechnicalAnalysis`
 * unfitted, so an oversized `patterns`/`candlePatterns`/`strategies` slice
 * would fall through to the registry-level `truncateToolResult`, which
 * collapses the WHOLE payload into a front-cut preview blob (losing
 * `keyLevels`/`priceTargets` too, not just the oversized field).
 *
 * `envelope` must already carry the final `analysis` (unfitted) — the
 * overflow is measured against the FULL envelope (tab/source/timeframe/etc.
 * included), matching what the registry will actually serialize.
 */
export function fitTechnicalAnalysis<
    T extends { analysis: ProjectedTechnicalAnalysis },
>(envelope: T): T {
    const fitted = fitProse(envelope, technicalProseSpec(envelope.analysis));
    return { ...envelope, analysis: { ...envelope.analysis, ...fitted } };
}
