import 'server-only';
import {
    buildLevelLadder,
    buildPlanCheck,
    peekAnalysisCache,
    peekOverallAnalysisCache,
    planEntryPrice,
    TIER_CONFIG,
    type ActionRecommendation,
    type AnalysisResponse,
    type Bar,
    type FilteredAnalysisResponse,
    type IndicatorResult,
    type InstrumentKind,
    type KeyLevel,
    type LevelLadder,
    type KeyLevels,
    type Timeframe,
} from '@y0ngha/siglens-core';
import {
    DrizzleAnalysisHistoryRepository,
    type AnalysisHistoryTab,
} from '@/entities/analysis/analysisHistoryRepository';
import { overallFundamentalAxisOption } from '@/entities/analysis/lib/overallFundamentalAxis';
import { pctVs } from '@/entities/bars/lib/percent';
import { getCachedBarsWithIndicators } from '@/entities/bars/server/barsDataCache';
import { resolvePeekMarketOptions } from '@/entities/market-expectations/api/resolvePeekMarketOptions';
import {
    resolveHoldingPositionBucket,
    type ResolveHoldingPositionBucketInput,
} from '@/entities/portfolio/server/resolveHoldingPositionBucket';
import { DrizzleSeoSnapshotRepository } from '@/entities/seo-snapshot/api';
import { filterWithinMaxAge } from '@/entities/seo-snapshot/lib/snapshotRows';
import type { SeoAnalysisSnapshot } from '@/entities/seo-snapshot/model';
import { resolveMarketProfile } from '@/entities/ticker/lib/resolveMarketProfile';
import { loadInstrumentProfileForPeek } from '@/entities/ticker/server/loadInstrumentProfile';
import { resolveAssetInfoOrNull } from '@/entities/ticker/server/resolveAssetInfo';
import type { ChartAnalysisSource } from '@/features/agent-tools/lib/chartBlock';
import {
    chartReferenceLevels,
    technicalLevelCandidates,
    type ChartReferenceLevels,
} from '@/features/agent-tools/lib/levelCandidates';
import {
    fitTechnicalAnalysis,
    projectTechnicalAnalysis,
} from '@/features/agent-tools/lib/projectTechnicalAnalysis';
import type { ToolExecutor } from '@/features/agent-tools/model';
import {
    loadAnalysisChartBlock,
    peekChartDrawings,
} from '@/features/agent-tools/server/chartBlock';
import { ANALYSIS_RESULT_NOTES } from '@/features/agent-tools/spec/resultNotes';
import { getCachedMarketDataProvider } from '@/shared/api/market/getCachedMarketDataProvider';
import { quoteWithTimeout } from '@/shared/api/market/quoteTimeout';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import { benchmarkFor } from '@/shared/config/marketProfile/benchmark';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { MS_PER_DAY } from '@/shared/config/time';
import { getDatabaseClient } from '@/shared/db/client';
import { isGuestSubject } from '@/shared/lib/guestSubject';
import { logToolDegrade } from '@/shared/lib/logToolDegrade';
import { zonedDate } from '@/shared/lib/marketSessionDate';
import { loadSinceEarlier } from './sinceEarlier';

const STALE_AFTER_MS: Record<string, number> = {
    technical: MS_PER_DAY,
    overall: MS_PER_DAY,
};
const DEFAULT_STALE_MS = 7 * MS_PER_DAY;
const DEFAULT_TIMEFRAME: Timeframe = '1Day';
const isHistoryTab = (tab: string): tab is AnalysisHistoryTab =>
    tab === 'technical' || tab === 'overall';

/**
 * SEO 스냅샷의 technical/overall은 일봉 분석이다 — 프리웜(`prewarmTechnical`·`prewarmOverall`)이 일봉으로만 만들고,
 * `seo_analysis_snapshots`에는 timeframe 열이 없다(symbol+tab+locale 유일). 그래서 다른 타임프레임 요청에
 * 스냅샷을 돌려주면 일봉 분석이 4시간봉·1시간봉 분석인 척하게 된다. 그 요청에서는 스냅샷을 없는 것으로 본다.
 * 나머지 탭(fundamental·news 등)은 타임프레임과 무관하다.
 */
const SNAPSHOT_TIMEFRAME: Timeframe = '1Day';
const snapshotServesTimeframe = (tab: string, timeframe: Timeframe): boolean =>
    !isHistoryTab(tab) || timeframe === SNAPSHOT_TIMEFRAME;
/** Age-only fallback rule — used when bar-based staleness (below) can't load bars. */
const stale = (tab: string, generatedAt: Date): boolean =>
    Date.now() - generatedAt.getTime() >
    (STALE_AFTER_MS[tab] ?? DEFAULT_STALE_MS);

/**
 * Bar-count-based staleness (spec §3.2, audit B4): a fixed 24h rule refreshed
 * for nothing over a weekend and never caught up on an intraday timeframe
 * where 24h of bars is dozens of candles. Stale once at least this many bars
 * newer than `generatedAt` have printed, or once age exceeds the 7-day hard
 * cap regardless of bar count (a market that never opened again should still
 * eventually be flagged as old).
 */
const STALE_NEW_BARS: Record<Timeframe, number> = {
    '1Day': 1,
    // 에이전트의 timeframe 열거(`spec/toolSchema.ts`의 `TIMEFRAME_ENUM`)에는 주봉이 없고, 공개 API가 이 값을 쓴다.
    '1Week': 1,
    '4Hour': 2,
    '1Hour': 4,
    '30Min': 4,
    '15Min': 6,
    '5Min': 12,
};
const STALE_HARD_CAP_MS = 7 * MS_PER_DAY;

/** The date a `1Day` or `1Week` bar carries — both are stamped at UTC midnight (of the trading date, or of the week's Monday), so the bar's OWN date is just its UTC calendar date. */
function barDateUtc(timeSec: number): string {
    return new Date(timeSec * 1000).toISOString().slice(0, 10);
}

/**
 * Staleness plus, for a `1Day` analysis, the cached daily series the staleness read already loaded — the ladder
 * reuses it, so one bars read serves both. `dailySeries` is `null` for any other timeframe, an empty series
 * or a bars failure (the ladder then has analysis levels only).
 */
interface StaleAndSeries {
    stale: boolean;
    dailySeries: { bars: readonly Bar[]; indicators: IndicatorResult } | null;
}

/**
 * Bar-based staleness with a graceful fallback to the old age-only rule when
 * bars cannot be loaded, or load but come back empty (spec §3.2) — a
 * bars-cache outage (or an empty series, which behaves the same as one for
 * this purpose) must degrade the freshness read-out, never break the whole
 * tool call.
 *
 * `1Day` and `1Week` compare DATES, not raw instants (a weekly bar is stamped at
 * UTC midnight of its Monday, so a bar dated after the analysis is a new week). FMP/Yahoo stamp a daily
 * bar at UTC midnight of the trading date it represents — a stable
 * per-provider convention, not a real intraday timestamp. An analysis
 * generated in the market's own evening (e.g. 21:30 ET, which is already
 * 01:30Z the next UTC day) is still "today" on the exchange's calendar even
 * though UTC has rolled over, so comparing raw instants (`b.time >
 * generatedAtSec`) undercounts newer bars in that window — the very next
 * trading day's bar (stamped at that day's UTC midnight) can read as NOT
 * newer than a `generatedAt` that is, in UTC terms, later in the clock but
 * earlier on the exchange's calendar. Comparing the bar's UTC date against
 * `generatedAt`'s calendar date in the MARKET's own timezone (ET for
 * us-equity, KST for kr-equity, UTC for always-open crypto — from the same
 * `session` this function already resolves) fixes both directions of the
 * error. Intraday timeframes keep the original instant comparison — there is
 * no calendar-date ambiguity to correct there.
 */
async function staleAndDailySeries(
    tab: string,
    timeframe: Timeframe,
    generatedAt: Date,
    symbol: string,
    fmpSymbol: string | undefined
): Promise<StaleAndSeries> {
    // Past the hard cap the answer is already `stale` and no bars are read (as before), so such an old analysis's
    // ladder carries analysis levels only.
    if (Date.now() - generatedAt.getTime() > STALE_HARD_CAP_MS)
        return { stale: true, dailySeries: null };
    try {
        const marketProfile = await resolveMarketProfile(symbol);
        const session = sessionSpecFor(marketProfile);
        const { bars, indicators } = await getCachedBarsWithIndicators(
            getCachedMarketDataProvider(session),
            symbol,
            timeframe,
            fmpSymbol,
            session
        );
        // Chart references are daily-bar facts: only a `1Day` analysis gets them.
        const dailySeries =
            timeframe === '1Day' && bars.length > 0
                ? { bars, indicators }
                : null;
        if (bars.length === 0)
            return { stale: stale(tab, generatedAt), dailySeries: null };
        if (timeframe === '1Day' || timeframe === '1Week') {
            const timeZone =
                session.kind === 'scheduled' ? session.timeZone : 'UTC';
            const analysisDate = zonedDate(generatedAt, timeZone);
            const newerBars = bars.filter(
                b => barDateUtc(b.time) > analysisDate
            ).length;
            return {
                stale: newerBars >= STALE_NEW_BARS[timeframe],
                dailySeries,
            };
        }
        const generatedAtSec = generatedAt.getTime() / 1000;
        const newerBars = bars.filter(b => b.time > generatedAtSec).length;
        return {
            stale: newerBars >= STALE_NEW_BARS[timeframe],
            dailySeries: null,
        };
    } catch (error) {
        logToolDegrade('get_cached_analysis', 'stale-by-bars check', error);
        return {
            stale: stale(tab, generatedAt),
            dailySeries: null,
        };
    }
}

/** `staleAndDailySeries`' staleness alone, for the paths that have no ladder. */
async function isStaleByBars(
    tab: string,
    timeframe: Timeframe,
    generatedAt: Date,
    symbol: string,
    fmpSymbol: string | undefined
): Promise<boolean> {
    return (
        await staleAndDailySeries(
            tab,
            timeframe,
            generatedAt,
            symbol,
            fmpSymbol
        )
    ).stale;
}

/**
 * Personalised cache key — the same holding→bucket resolution the analysis
 * SSE route uses when it *writes* the personalised cache, so this read hits
 * the same key. Degrades to `undefined` on any failure (including market
 * profile resolution).
 */
async function positionBucketFor(
    userId: string,
    tier: ResolveHoldingPositionBucketInput['tier'],
    symbol: string,
    fmpSymbol: string | undefined
): Promise<Awaited<ReturnType<typeof resolveHoldingPositionBucket>>> {
    const session = await resolveSessionOrUndefined(symbol);
    if (session === undefined) return undefined;
    return resolveHoldingPositionBucket({
        userId,
        tier,
        symbol,
        quoteSymbol: fmpSymbol,
        marketDataProvider: getCachedMarketDataProvider(session),
        logTag: '[AgentTool] get_cached_analysis position bucket resolution failed, degrading to no-bucket:',
    });
}

/** `resolveMarketProfile`, logged once and degraded to `undefined` on ANY failure (the peek then reads as a miss). */
async function resolveMarketProfileOrUndefined(
    symbol: string
): Promise<Awaited<ReturnType<typeof resolveMarketProfile>> | undefined> {
    try {
        return await resolveMarketProfile(symbol);
    } catch (error) {
        logToolDegrade(
            'get_cached_analysis',
            'market profile resolution for the peek key',
            error
        );
        return undefined;
    }
}

/** `sessionSpecFor(await resolveMarketProfile(symbol))`, degrading to `undefined` on ANY failure — extracted so the caller can bind it with `const`, not a mutated `let`. */
async function resolveSessionOrUndefined(
    symbol: string
): Promise<ReturnType<typeof sessionSpecFor> | undefined> {
    try {
        return sessionSpecFor(await resolveMarketProfile(symbol));
    } catch (error) {
        logToolDegrade(
            'get_cached_analysis',
            'market profile resolution',
            error
        );
        return undefined;
    }
}

/**
 * Current price for `sinceAnalysis` (spec §3.2): a quote first, falling back
 * to the last close of the same cached bars series `get_bars_indicators`
 * reads — "quote or last close" per spec. `null` on any failure (a stale
 * check on the underlying analysis must never fail the tool call).
 */
async function priceNowFor(
    symbol: string,
    fmpSymbol: string | undefined
): Promise<number | null> {
    const session = await resolveSessionOrUndefined(symbol);
    try {
        const quote = await quoteWithTimeout(
            getCachedMarketDataProvider(session),
            fmpSymbol ?? symbol
        );
        // A failed lookup is `null`; a zero/negative price is bad upstream
        // data — both mean "unknown", never a real price.
        if (quote && Number.isFinite(quote.price) && quote.price > 0)
            return quote.price;
    } catch (error) {
        logToolDegrade('get_cached_analysis', 'quote lookup', error);
        // fall through to last close
    }
    try {
        const { bars } = await getCachedBarsWithIndicators(
            getCachedMarketDataProvider(session),
            symbol,
            DEFAULT_TIMEFRAME,
            fmpSymbol,
            session
        );
        const lastClose = bars.at(-1)?.close;
        return lastClose !== undefined &&
            Number.isFinite(lastClose) &&
            lastClose > 0
            ? lastClose
            : null;
    } catch (error) {
        logToolDegrade('get_cached_analysis', 'last-close lookup', error);
        return null;
    }
}

/** A price level is usable only if it's a real, positive price — a `0`/negative/non-finite level (bad upstream data) must never enter a "nearest"/"broken" computation. */
const isValidLevel = (l: KeyLevel): boolean =>
    Number.isFinite(l.price) && l.price > 0;

/**
 * Support levels the price has fallen through / resistance levels it has broken above, since the analysis was generated.
 * A level already on the wrong side of `analysisPrice` (a "support" listed above it) was never crossed, so it is not
 * broken. With `analysisPrice` unknown the current price alone decides.
 */
function levelsBrokenFrom(
    keyLevels: KeyLevels | null | undefined,
    priceNow: number,
    analysisPrice: number | null
): Array<{ kind: 'support' | 'resistance'; price: number }> {
    if (!keyLevels) return [];
    const brokenSupport = (keyLevels.support ?? [])
        .filter(
            l =>
                isValidLevel(l) &&
                priceNow < l.price &&
                (analysisPrice === null || analysisPrice >= l.price)
        )
        .map(l => ({ kind: 'support' as const, price: l.price }));
    const brokenResistance = (keyLevels.resistance ?? [])
        .filter(
            l =>
                isValidLevel(l) &&
                priceNow > l.price &&
                (analysisPrice === null || analysisPrice <= l.price)
        )
        .map(l => ({ kind: 'resistance' as const, price: l.price }));
    return [...brokenSupport, ...brokenResistance];
}

interface SinceAnalysis {
    analysisPrice: number | null;
    priceNow: number;
    movePct: number | null;
    levelsBroken: Array<{ kind: 'support' | 'resistance'; price: number }>;
    /**
     * Analysis levels plus (daily analyses) the chart references, placed by their side of `priceNow`, nearest first.
     * Replaces the old `nearestSupport`/`nearestResistance` pair (analysis levels only, named by role): two
     * "nearest" notions in one result is how an answer called two different prices the nearest resistance.
     * Absent when no usable level exists.
     */
    levelLadder?: LevelLadder;
    planNow: {
        riskReward: number | null;
        belowStopLoss: boolean;
        exceedsEntryZone: boolean;
    } | null;
}

/**
 * "Has the analysis's own view of price moved since it was generated?"
 * (spec §3.2, audit B4) — `undefined` when no current price is reachable
 * (neither a quote nor a last close), per the null rule (spec §0): a
 * `sinceAnalysis` block with every field `null` would look like a real
 * reading rather than an unavailable one. `priceNow` is resolved by the
 * caller: only AFTER a confirmed redis cache hit (never on a miss, which
 * would waste the lookup), and in parallel with `isStaleByBars` there —
 * both are independent bounded lookups, so a technical peek never pays two
 * sequential worst-case waits.
 */
function sinceAnalysisFrom(
    a: AnalysisResponse | FilteredAnalysisResponse,
    priceNow: number | null,
    dailySeries: StaleAndSeries['dailySeries'] = null
): SinceAnalysis | undefined {
    if (priceNow === null) return undefined;
    const analysisPrice =
        a.actionRecommendation?.planCheck?.currentPrice ?? null;
    // `FilteredActionRecommendation` only narrows the four PROSE fields
    // (positionAnalysis/entry/exit/riskReward) to `string | null` —
    // `entryPrices`/`stopLoss`/`takeProfitPrices`/`reconciledLevels`, the
    // only fields `buildPlanCheck` reads, are unchanged from
    // `ActionRecommendation`. Safe to treat as one for this call.
    const rec = (a.actionRecommendation ?? null) as ActionRecommendation | null;
    const planCheck = rec
        ? buildPlanCheck(rec, priceNow, planEntryPrice(rec, analysisPrice))
        : null;
    const levelLadder = buildLevelLadder(
        priceNow,
        technicalLevelCandidates(
            a,
            dailySeries === null
                ? null
                : chartReferenceLevels(dailySeries.bars, dailySeries.indicators)
        )
    );
    return {
        analysisPrice,
        priceNow,
        movePct: pctVs(priceNow, analysisPrice),
        levelsBroken: levelsBrokenFrom(a.keyLevels, priceNow, analysisPrice),
        ...(levelLadder === null ? {} : { levelLadder }),
        planNow: planCheck
            ? {
                  riskReward: planCheck.riskRewardAtCurrent,
                  belowStopLoss: planCheck.belowStopLoss,
                  exceedsEntryZone: planCheck.exceedsEntryZone,
              }
            : null,
    };
}

/**
 * Rebuilds `sinceAnalysis.levelLadder` on an already-built `get_cached_analysis` result and drops the old
 * `nearestSupport`/`nearestResistance` pair. A pure function of the result shape plus the chart references, so the
 * evaluation replay can turn a recorded old-shape result into the new shape with production code (the analysis
 * and `priceNow` are read from the result itself). A result without `sinceAnalysis` or `analysis` is returned
 * unchanged.
 */
export function withLevelLadder<
    T extends {
        analysis?: unknown;
        sinceAnalysis?: { priceNow?: unknown } | undefined;
    },
>(result: T, chart: ChartReferenceLevels | null): T {
    const since = result.sinceAnalysis;
    const analysis = result.analysis;
    if (
        since === undefined ||
        typeof since.priceNow !== 'number' ||
        typeof analysis !== 'object' ||
        analysis === null
    )
        return result;
    const {
        nearestSupport: _s,
        nearestResistance: _r,
        ...rest
    } = since as Record<string, unknown>;
    const ladder = buildLevelLadder(
        since.priceNow,
        technicalLevelCandidates(
            analysis as AnalysisResponse | FilteredAnalysisResponse,
            chart
        )
    );
    const { levelLadder: _old, ...withoutLadder } = rest;
    return {
        ...result,
        sinceAnalysis:
            ladder === null
                ? withoutLadder
                : { ...withoutLadder, levelLadder: ladder },
    };
}

/** 이미 지난 레벨이 있으면 그 레벨을 앞으로의 기준으로 말하지 않게 하는 notes. 없으면 키를 싣지 않는다. */
const sinceAnalysisFields = (
    sinceAnalysis: SinceAnalysis | undefined
): { sinceAnalysis?: SinceAnalysis; notes?: string[] } =>
    sinceAnalysis === undefined
        ? {}
        : {
              sinceAnalysis,
              ...(sinceAnalysis.levelsBroken.length > 0 && {
                  notes: [ANALYSIS_RESULT_NOTES.levelsBroken],
              }),
          };

/**
 * 방금 끝난 기술 분석의 `sinceAnalysis`와 notes. `run_fresh_analysis`가 쓴다: 새 분석도 만드는 동안 가격이 움직이고(장중), 캐시
 * 적중이면 몇 시간 전 분석이다. 캐시 분석과 같은 함수로 계산하므로 같은 분석에 두 도구가 다른 값을 내지 않는다. 현재가를 모르면 빈
 * 객체이고, 던지지 않는다.
 */
export async function loadSinceAnalysisFields(
    analysis: AnalysisResponse | FilteredAnalysisResponse,
    symbol: string,
    timeframe: Timeframe,
    fmpSymbol: string | undefined
): Promise<ReturnType<typeof sinceAnalysisFields>> {
    const [{ dailySeries }, priceNow] = await Promise.all([
        staleAndDailySeries(
            'technical',
            timeframe,
            analysis.analyzedAt ? new Date(analysis.analyzedAt) : new Date(),
            symbol,
            fmpSymbol
        ),
        priceNowFor(symbol, fmpSymbol),
    ]);
    return sinceAnalysisFields(
        sinceAnalysisFrom(analysis, priceNow, dailySeries)
    );
}

type CallerCtx = Parameters<ToolExecutor>[1];

/**
 * 회원 등급 호출자 — 게스트와 free는 SEO 프리웜 스냅샷(free 등급으로 생성)과 정보 깊이가
 * 같아 공개 분석을 그대로 받아도 되지만, 회원은 그렇지 않다.
 */
export function isMemberCaller(
    ctx: Pick<CallerCtx, 'userId' | 'tier'>
): boolean {
    return !isGuestSubject(ctx.userId) && ctx.tier !== 'free';
}

/**
 * 같은 키에서 reasoning off/on을 병렬로 peek해 더 늦게 생성된 쪽을 고른다 — 종목 페이지에서
 * 추론을 켜고 만든 회원 분석도 찾기 위함. 둘 다 있으면 `analyzedAt`이 늦은 쪽, 시각을
 * 알 수 없으면 0으로 보고(동률이면 reasoning off) 우선순위를 준다.
 */
async function peekMemberLatest<T>(
    peek: (reasoning: boolean) => Promise<T | null | undefined>,
    analyzedAtOf: (hit: T) => string | undefined
): Promise<{ hit: T | null; reasoning: boolean }> {
    const [off, on] = await Promise.all([peek(false), peek(true)]);
    if (!off && !on) return { hit: null, reasoning: false };
    if (!on) return { hit: off ?? null, reasoning: false };
    if (!off) return { hit: on, reasoning: true };
    const at = (hit: T): number => {
        const t = Date.parse(analyzedAtOf(hit) ?? '');
        return Number.isNaN(t) ? 0 : t;
    };
    return at(on) > at(off)
        ? { hit: on, reasoning: true }
        : { hit: off, reasoning: false };
}

/**
 * 이력 폴백이 있는 탭(technical·overall)의 만료된 스냅샷 행(`SNAPSHOT_MAX_AGE_MS` 초과)만 버린다.
 *
 * 프리웜이 2026-12-17부터 technical을 굽지 않아(overall은 그 전부터) 마지막으로 구운 행이 남는다. 그 행이
 * 더 신선한 분석 이력 digest를 영구히 가리지 않게 이력 폴백으로 넘긴다. 다른 탭(fundamental 등)의 옛 행은
 * 대신할 이력이 없어 종전대로 쓴다 — `stale` 표시가 오래됨을 알린다.
 */
function dropExpiredHistoryTabRows(
    rows: readonly SeoAnalysisSnapshot[]
): SeoAnalysisSnapshot[] {
    const fresh = new Set(filterWithinMaxAge(rows, Date.now()));
    return rows.filter(row => !isHistoryTab(row.tab) || fresh.has(row));
}

/** 회원 miss 응답의 `publicAnalysisAt`용 — 스냅샷 한 번 조회. 실패는 생략으로 열화한다. 일봉이 아닌 요청이면 조회하지 않는다(스냅샷은 일봉 분석). */
async function findPublicSnapshotGeneratedAt(
    symbol: string,
    tab: string,
    timeframe: Timeframe,
    locale: CallerCtx['locale']
): Promise<string | undefined> {
    if (!snapshotServesTimeframe(tab, timeframe)) return undefined;
    try {
        const { db } = getDatabaseClient();
        // 프리웜이 technical을 더 이상 굽지 않아 옛 행이 남는다 — 만료된 행은 공개 분석으로 보고하지 않는다.
        const snapshot = dropExpiredHistoryTabRows(
            await new DrizzleSeoSnapshotRepository(db).findBySymbol(
                symbol,
                locale,
                { anyLocale: true }
            )
        ).find(s => s.tab === tab);
        return snapshot?.generatedAt.toISOString();
    } catch (error) {
        logToolDegrade('get_cached_analysis', 'public snapshot lookup', error);
        return undefined;
    }
}

/** 기술 분석 적중의 차트 블록을 실행부로 넘긴다(`ToolRuntime.emitChart`). 차트를 받지 않는 실행이면 봉도 읽지 않는다. */
function emitAnalysisChart(
    runtime: Parameters<ToolExecutor>[2],
    symbol: string,
    timeframe: Timeframe,
    fmpSymbol: string | undefined,
    loadAnalysis: () => Promise<ChartAnalysisSource>
): void {
    runtime.emitChart?.(
        loadAnalysisChartBlock({ symbol, timeframe, fmpSymbol, loadAnalysis })
    );
}

interface LoadPublicAnalysisInput {
    symbol: string;
    tab: string;
    timeframe: Timeframe;
    locale: CallerCtx['locale'];
    fmpSymbol: string | undefined;
}

/**
 * 공개 분석 폴백: SEO 스냅샷(모든 탭, `SNAPSHOT_MAX_AGE_MS` 이내만) → 이력 digest(technical/overall). 없으면 `null`.
 * `get_cached_analysis`의 기본 경로와 `run_fresh_analysis`의 회원 실패 폴백이 함께 쓴다.
 * technical/overall 스냅샷은 일봉 요청에만 쓴다(`snapshotServesTimeframe`) — 다른 타임프레임의 분석을 요청한
 * 타임프레임 분석으로 돌려주지 않는다. 이력 digest는 요청 타임프레임으로 조회하므로 그대로 맞는다.
 */
export async function loadPublicAnalysis({
    symbol,
    tab,
    timeframe,
    locale,
    fmpSymbol,
}: LoadPublicAnalysisInput): Promise<Record<string, unknown> | null> {
    const { db } = getDatabaseClient();
    const snapshot =
        snapshotServesTimeframe(tab, timeframe) &&
        // Any language: the model answers in the user's language regardless of
        // what the analysis was written in (verified on Korean snapshots with
        // en/ja/zh questions), so the freshest row per tab wins in any language
        // and a Japanese-only row still beats a fresh run.
        // technical·overall의 만료된 행(`SNAPSHOT_MAX_AGE_MS` 초과)은 무시한다(`dropExpiredHistoryTabRows`).
        dropExpiredHistoryTabRows(
            await new DrizzleSeoSnapshotRepository(db).findBySymbol(
                symbol,
                locale,
                { anyLocale: true }
            )
        ).find(s => s.tab === tab);
    if (snapshot) {
        return {
            found: true,
            source: 'snapshot',
            tab,
            // 스냅샷 technical/overall은 일봉 분석이다 — 위 조건으로 요청도 일봉이다.
            ...(isHistoryTab(tab) ? { timeframe: SNAPSHOT_TIMEFRAME } : {}),
            generatedAt: snapshot.generatedAt.toISOString(),
            // Bar-based staleness for technical/overall (same rule the redis
            // branches above use) — every other tab has no price bars to
            // compare against, so it keeps the age-only rule.
            stale: isHistoryTab(tab)
                ? await isStaleByBars(
                      tab,
                      SNAPSHOT_TIMEFRAME,
                      snapshot.generatedAt,
                      symbol,
                      fmpSymbol
                  )
                : stale(tab, snapshot.generatedAt),
            model: snapshot.model,
            contentLanguage: snapshot.locale,
            // Analysis first, plain rewrite second: if the payload ever outgrows
            // its budget, the cut lands on the paraphrase, not the source.
            analysis: snapshot.content,
            plain: snapshot.plain,
        };
    }
    if (isHistoryTab(tab)) {
        // 챗 폴백은 "지금 존재하는 가장 최신 행"을 원한다 — 캐시 키에 접히는
        // eviction-loop 방지용 `generatedBeforeMs` 제외는 여기 적용 대상이
        // 아니다(그 제외는 core 캐시 키 fingerprint용이지, 챗이 사용자에게
        // 보여줄 "최근 분석"의 정의가 아니다). 그래서 현재 캐시 버킷 안의
        // 행도 포함해서 읽는다. `session`을 넘기지 않는 것도 같은 이유다 —
        // core 2.14.0에서 session은 `generatedBeforeMs`에만 영향을 주는데,
        // `includeCurrentWindow`가 그 경계를 아예 쓰지 않는다.
        const [latest] = await new DrizzleAnalysisHistoryRepository(
            db
        ).findRecentForPrompt({
            symbol,
            timeframe,
            tab,
            includeCurrentWindow: true,
        });
        if (latest)
            return {
                found: true,
                source: 'history',
                tab,
                timeframe,
                generatedAt: latest.generatedAt.toISOString(),
                // `isHistoryTab` already restricts this branch to
                // technical/overall — same bar-based staleness as the redis
                // and snapshot branches above.
                stale: await isStaleByBars(
                    tab,
                    timeframe,
                    latest.generatedAt,
                    symbol,
                    fmpSymbol
                ),
                digest: latest,
            };
    }
    return null;
}

/** technical redis 적중: 모델에 줄 결과와, 차트 블록의 작도를 다시 꺼낼 함수. */
interface TechnicalPeek {
    result: Record<string, unknown>;
    /**
     * 같은 캐시 항목을 작도 제한 없이 다시 꺼낸다(`peekChartDrawings`) — 모델이 읽는 `result`는 호출자 티어로 걸렀으므로,
     * 무료 등급이면 작도가 빠져 있다. 차트를 그릴 때만 부른다.
     */
    loadChartAnalysis: () => Promise<ChartAnalysisSource>;
}

/** technical redis peek의 적중: 호출자 티어로 거른 분석과, 그 키를 만든 reasoning·보유 버킷·벤치마크. */
export interface TechnicalCacheHit {
    cached: NonNullable<Awaited<ReturnType<typeof peekAnalysisCache>>>;
    reasoning: boolean;
    positionBucket: Awaited<ReturnType<typeof positionBucketFor>>;
    /** 캐시 키의 `:bm=`. 같은 분석의 차트 작도를 읽을 때 같은 값을 넘긴다. */
    benchmarkSymbol: string | undefined;
    /** 캐시 키의 `:inst=`. `benchmarkSymbol`처럼 작도를 읽을 때 같은 값을 넘긴다. */
    instrumentKind: InstrumentKind | undefined;
    /** peek이 이미 정한 종목의 시장 — 같은 결과의 `sinceEarlier`가 다시 묻지 않고 쓴다. */
    marketProfile: MarketProfileId;
}

/**
 * technical redis peek(회원은 reasoning off/on 중 늦은 쪽) — 호출자 티어로 거른 분석을 돌려주고 없으면 `null`.
 * `get_cached_analysis`(technical·overall 대체)와 `propose_price_alert`가 **같은 peek**을 쓴다: 가격대 알림이 읽는
 * 진입 구간·무효화 기준은 이 도구가 사용자에게 보여 주는 분석과 같은 항목이어야 하고, 잠긴 필드는 둘 다 같이
 * 비어 있어야 한다(`actionRecommendation`이 `null`).
 */
export async function peekTechnicalCacheHit(
    symbol: string,
    timeframe: Timeframe,
    fmpSymbol: string | undefined,
    ctx: CallerCtx,
    runtime: Pick<Parameters<ToolExecutor>[2], 'analysisModel'>
): Promise<TechnicalCacheHit | null> {
    const memberCaller = isMemberCaller(ctx);
    // A guest holds nothing, and its subject is not a user id the holdings
    // table could even compare against (uuid column).
    const [positionBucket, marketProfile, instrument] = await Promise.all([
        isGuestSubject(ctx.userId)
            ? undefined
            : positionBucketFor(ctx.userId, ctx.tier, symbol, fmpSymbol),
        resolveMarketProfileOrUndefined(symbol),
        loadInstrumentProfileForPeek(symbol),
    ]);
    // Without the profile the benchmark (hence the `:bm=` cache key) is unknown: any peek would read the wrong key,
    // so this is a miss, not a throw. The caller then reports "not found" and may run a fresh analysis.
    if (marketProfile === undefined) return null;
    // The writer (`runAnalysis`) folds `benchmark.symbol` into the cache key (`:bm=`): the peek must pass the same one.
    const benchmarkSymbol = benchmarkFor(marketProfile, symbol)?.symbol;
    // Same loader as the writer: `instrument.kind` is a key segment (`:inst=`).
    const instrumentKind = instrument?.kind;
    // The writer folds its market context into the key (`:mctx=`); flag off or build failure → `{}`.
    const marketOptions = await resolvePeekMarketOptions(symbol, marketProfile);
    const peekTechnical = (reasoning: boolean) =>
        peekAnalysisCache(
            symbol,
            timeframe,
            undefined,
            runtime.analysisModel,
            reasoning,
            ctx.tier,
            TIER_CONFIG,
            positionBucket,
            ctx.locale,
            { benchmarkSymbol, instrumentKind, ...marketOptions }
        );
    const { hit: cached, reasoning } = memberCaller
        ? await peekMemberLatest(peekTechnical, c => c.result.analyzedAt)
        : { hit: await peekTechnical(false), reasoning: false };
    return cached
        ? {
              cached,
              reasoning,
              positionBucket,
              benchmarkSymbol,
              instrumentKind,
              marketProfile,
          }
        : null;
}

/**
 * technical redis peek → 적중이면 예산 맞춘 payload, 아니면 `null`.
 * technical 탭과 overall 대체(`freshTechnicalInsteadOfOverall`)가 함께 쓴다.
 *
 * `extra`는 fit **전에** envelope에 합친다 — `fitProse`가 envelope 전체 길이로 맞추므로, fit 뒤에 필드를 붙이면
 * 레지스트리 상한을 넘어 결과 전체가 앞부분 미리보기로 무너질 수 있다.
 */
async function peekTechnicalResult(
    symbol: string,
    timeframe: Timeframe,
    fmpSymbol: string | undefined,
    ctx: CallerCtx,
    runtime: Parameters<ToolExecutor>[2],
    extra: Record<string, unknown> = {}
): Promise<TechnicalPeek | null> {
    const memberCaller = isMemberCaller(ctx);
    const tab = 'technical';
    const hit = await peekTechnicalCacheHit(
        symbol,
        timeframe,
        fmpSymbol,
        ctx,
        runtime
    );
    const cached = hit?.cached;
    const reasoning = hit?.reasoning ?? false;
    const positionBucket = hit?.positionBucket;
    const benchmarkSymbol = hit?.benchmarkSymbol;
    const instrumentKind = hit?.instrumentKind;
    if (hit && cached) {
        const a = cached.result;
        const generatedAt = a.analyzedAt ? new Date(a.analyzedAt) : new Date();
        // Both started only NOW (a confirmed cache hit) — on a miss,
        // nothing below this `if` ever fires, so starting either eagerly
        // (as `priceNowFor` used to, in parallel with
        // `positionBucketFor` above) paid for a quote/bars lookup on
        // every miss for no reason. Run in parallel with each other
        // instead, since all three are independent lookups with their own
        // bounded timeout.
        const [{ stale: isStale, dailySeries }, priceNow, sinceEarlier] =
            await Promise.all([
                staleAndDailySeries(
                    tab,
                    timeframe,
                    generatedAt,
                    symbol,
                    fmpSymbol
                ),
                priceNowFor(symbol, fmpSymbol),
                // 이 대화의 이전 턴에 본 같은 종목 분석과의 차이. 생성 시각을 모르면(`analyzedAt` 없음)
                // 지금 시각으로 때우지 않고 비교하지 않는다. 결과 envelope에는 fit **전에** 합친다.
                loadSinceEarlier({
                    earlierAnalyses: runtime.earlierAnalyses,
                    symbol,
                    timeframe,
                    tier: ctx.tier,
                    resultGeneratedAt: a.analyzedAt ?? null,
                    fmpSymbol,
                    marketProfile: hit.marketProfile,
                }),
            ]);
        const sinceAnalysis = sinceAnalysisFrom(a, priceNow, dailySeries);
        // Budget-fit via the SAME shared helper `run_fresh_analysis`
        // uses (`fitTechnicalAnalysis`) — without it, an oversized
        // `patterns`/`candlePatterns`/`strategies` slice would fall
        // through to the registry-level `truncateToolResult`, which
        // collapses the WHOLE payload into a front-cut preview blob
        // (losing `keyLevels`/`priceTargets` too).
        const result = fitTechnicalAnalysis({
            ...extra,
            found: true,
            source: 'redis',
            tab,
            timeframe,
            generatedAt: generatedAt.toISOString(),
            stale: isStale,
            personalized: positionBucket !== undefined,
            ...(memberCaller ? { reasoning } : {}),
            analysis: projectTechnicalAnalysis(a, timeframe),
            ...sinceAnalysisFields(sinceAnalysis),
            ...(sinceEarlier ? { sinceEarlier } : {}),
        });
        return {
            result,
            loadChartAnalysis: () =>
                peekChartDrawings(
                    {
                        symbol,
                        timeframe,
                        modelId: runtime.analysisModel,
                        reasoning,
                        tier: ctx.tier,
                        positionBucket,
                        locale: ctx.locale,
                        benchmarkSymbol,
                        instrumentKind,
                    },
                    a
                ),
        };
    }
    return null;
}

/**
 * 바로 답할 신선한 결과가 아닌가. 없거나 낡은 overall은 새 생성으로 이어지거나(없음) 지난 날짜의 답이 되므로(낡음, `spec/ruleLines.ts`)
 * 신선한 technical이 있으면 그것으로 대신한다.
 */
function needsFreshRun(result: Record<string, unknown>): boolean {
    return result.found === false || result.stale === true;
}

type OverallStatus = 'missing' | 'stale';

/**
 * 대체 응답의 hint. `run_fresh_analysis` 설명은 "found:false이거나, stale:true이고 사용자가 새 분석을 청했을 때만 부르라"고 하므로, 명시적인
 * 종합 분석 요청에서는 이 결과를 overall 기준 found:false로 보라고 직접 적는다 — 그래야 found:true인 대체 응답이
 * 그 규칙과 충돌하지 않는다.
 *
 * `missing`은 "이 호출자가 쓸 수 있는 overall이 없다"이다 — 회원은 공개(비회원 등급) 분석이 있어도 쓰지 않으므로
 * (`no_member_analysis`) 그 경우도 여기에 든다. 그래서 "아예 존재하지 않는다"고 쓰지 않는다. 낡은 overall의 생성 시각은
 * 알 때만(`overallGeneratedAt`) 가리킨다.
 */
function overallSubstituteHint(
    status: OverallStatus,
    hasGeneratedAt: boolean
): string {
    const head =
        status === 'missing'
            ? 'No SIGLENS overall analysis is available for this user and timeframe yet'
            : `The SIGLENS overall analysis for this timeframe is out of date${hasGeneratedAt ? ' (generated at overallGeneratedAt)' : ''}`;
    return `${head}; this is the fresh technical analysis instead. Answer from it together with the other tools. Only if the user explicitly asked for an overall / comprehensive analysis (종합 분석), treat this as found:false for overall and call run_fresh_analysis with kind overall.`;
}

/**
 * overall이 새 생성으로 이어질 때(없음·낡음) 같은 타임프레임의 **신선한** technical redis 분석으로 대신 답한다 —
 * 종목 페이지에서 방금 만든 기술적 분석을 두고 "지금 어때?"가 30~250초짜리 종합 분석을 새로 돌리지 않게 한다.
 * 같은 `timeframe`으로 peek하므로 일봉 질문에 시간봉 분석이 섞이지 않고, 신선도는 `isStaleByBars`(타임프레임별 새 봉 수)가
 * 정한다. 스냅샷·이력 technical은 후보가 아니다(회원에게 공개 분석을 주지 않는 원칙 + "방금 만든 분석 재사용"이 목적).
 * 대체 불가·조회 실패는 `null` — 호출자는 원래 결과를 그대로 돌려준다.
 */
async function freshTechnicalInsteadOfOverall(
    symbol: string,
    timeframe: Timeframe,
    fmpSymbol: string | undefined,
    ctx: CallerCtx,
    runtime: Parameters<ToolExecutor>[2],
    overall: Record<string, unknown>
): Promise<Record<string, unknown> | null> {
    // 낡은 overall이 있으면 "없다"고 말하지 않는다 — 언제 것인지와 함께 낡았다고 알린다(본문은 싣지 않는다:
    // 모델은 낡은 결과를 받으면 어차피 새로 돌렸고, 두 분석을 함께 실으면 턴의 분석 예산을 두 배로 쓴다).
    const overallStatus: OverallStatus =
        overall.found === false ? 'missing' : 'stale';
    const overallGeneratedAt =
        overallStatus === 'stale' && typeof overall.generatedAt === 'string'
            ? overall.generatedAt
            : undefined;
    try {
        const hit = await peekTechnicalResult(
            symbol,
            timeframe,
            fmpSymbol,
            ctx,
            runtime,
            {
                requestedTab: 'overall',
                overallStatus,
                ...(overallGeneratedAt !== undefined
                    ? { overallGeneratedAt }
                    : {}),
                hint: overallSubstituteHint(
                    overallStatus,
                    overallGeneratedAt !== undefined
                ),
            }
        );
        if (hit === null || hit.result.stale !== false) return null;
        // 대체가 채택됐을 때만 그 분석의 차트를 붙인다 — 버려지는 결과의 그림을 답변에 달지 않는다.
        emitAnalysisChart(
            runtime,
            symbol,
            timeframe,
            fmpSymbol,
            hit.loadChartAnalysis
        );
        return hit.result;
    } catch (error) {
        logToolDegrade(
            'get_cached_analysis',
            'overall → technical substitute',
            error
        );
        return null;
    }
}

interface CachedAnalysisRequest {
    symbol: string;
    tab: string;
    timeframe: Timeframe;
    fmpSymbol: string | undefined;
}

/** Redis peek (technical/overall) → SEO snapshot (all tabs) → history digest (technical/overall). */
async function resolveCachedAnalysis(
    { symbol, tab, timeframe, fmpSymbol }: CachedAnalysisRequest,
    ctx: CallerCtx,
    runtime: Parameters<ToolExecutor>[2]
): Promise<Record<string, unknown>> {
    const memberCaller = isMemberCaller(ctx);
    if (tab === 'technical') {
        const hit = await peekTechnicalResult(
            symbol,
            timeframe,
            fmpSymbol,
            ctx,
            runtime
        );
        if (hit) {
            emitAnalysisChart(
                runtime,
                symbol,
                timeframe,
                fmpSymbol,
                hit.loadChartAnalysis
            );
            return hit.result;
        }
    }
    if (tab === 'overall') {
        const [instrument, marketOptions] = await Promise.all([
            loadInstrumentProfileForPeek(symbol),
            resolvePeekMarketOptions(symbol),
        ]);
        // 펀드의 종합 분석은 펀더멘털 축을 뺀 키에 있다. 쓰는 쪽(`executeOverallAnalysis`)과 같은 함수로 정한다.
        const peekOptions = {
            ...marketOptions,
            ...overallFundamentalAxisOption(
                instrument?.kind,
                marketOptions.assetClass
            ),
        };
        // 한계: core의 overall peek 키(`buildOverallPeekCacheKey`)에는 tier 세그먼트가 없어,
        // 회원의 peek이 free 호출자가 만든 overall을 돌려줄 수 있다. 그래서 overall에는 technical과
        // 달리 "회원 깊이 분석" 보장을 하지 않는다(reasoning on/off 양쪽 조회만 맞춘다).
        // `_companyName` is accepted for call-site symmetry with the overall
        // submit inputs only — core's peek key is not scoped by it and the
        // synthesized narrative doesn't echo it back, so passing `symbol`
        // costs nothing and avoids an extra `getAssetInfo` DB round-trip
        // whose only output (the company name) core ignores here.
        const peekOverall = (reasoning: boolean) =>
            peekOverallAnalysisCache(
                symbol,
                symbol,
                timeframe,
                runtime.analysisModel,
                reasoning,
                ctx.tier,
                TIER_CONFIG,
                ctx.locale,
                peekOptions
            );
        const { hit: cached, reasoning } = memberCaller
            ? await peekMemberLatest(peekOverall, c => c.analyzedAt)
            : { hit: await peekOverall(false), reasoning: false };
        if (cached) {
            // `OverallAnalysisResponse.analyzedAt` (spec §2.5) — optional so
            // a cache entry written before this field existed still reads as
            // "freshness unknown" (`generatedAt: null`) rather than a type
            // error or a fabricated timestamp.
            const generatedAt = cached.analyzedAt
                ? new Date(cached.analyzedAt)
                : null;
            const isStale = generatedAt
                ? await isStaleByBars(
                      tab,
                      timeframe,
                      generatedAt,
                      symbol,
                      fmpSymbol
                  )
                : null;
            return {
                found: true,
                source: 'redis',
                tab,
                timeframe,
                // `null` = "freshness unknown" (no `analyzedAt` yet on this
                // cache entry), not "just generated".
                generatedAt: generatedAt ? generatedAt.toISOString() : null,
                stale: isStale,
                ...(memberCaller ? { reasoning } : {}),
                analysis: {
                    headline: cached.headlineKo,
                    technical: cached.technicalBulletsKo,
                    fundamental: cached.fundamentalBulletsKo,
                    news: cached.newsBulletsKo,
                    options: cached.optionsBulletsKo,
                    conclusion: cached.integratedConclusionKo,
                    scenarios: cached.scenarios,
                    risks: cached.riskFactorsKo,
                    // 보조 요약은 맨 뒤 — 이 경로는 문장 맞춤 없이 레지스트리 절단(뒤에서부터 잘림)에 맡기므로,
                    // 넘치면 결론·시나리오·리스크보다 이것이 먼저 잘린다.
                    financials: cached.financialsBulletsKo,
                    // 수급 요약 — 종합 분석이 수급을 반영하지 않은 결과(암호화폐·수집 중 등)에는 없다.
                    investorFlows: cached.investorFlowsBulletsKo ?? [],
                },
            };
        }
    }
    if (memberCaller && isHistoryTab(tab)) {
        // 회원 분석이 없으면 공개(비회원 등급) 분석으로 대체하지 않는다 — 정보 깊이가
        // 달라(프롬프트 13.6k vs 21.4k 토큰) 회원에게 더 얇은 분석을 내주게 된다.
        // 모델이 run_fresh_analysis로 회원 분석을 만들게 한다.
        // publicAnalysisAt은 스냅샷 한 번 조회로만 채운다(이력 행은 보지 않는다):
        // 이 경로는 대개 30~250초짜리 분석으로 이어지므로 DB 왕복 한 번은 무시할 만하지만,
        // 두 번째 조회까지 얹을 가치는 없다. 에이전트의 overall은 이 결과 대신 신선한 technical로
        // 답할 수도 있는데(`freshTechnicalInsteadOfOverall`), 그때는 이 조회가 버려진다 — technical을
        // 미리 병렬로 peek하면 흔한 경로(overall 적중)마다 보유종목·peek I/O가 붙어 그쪽을 택하지 않았다.
        const publicAnalysisAt = await findPublicSnapshotGeneratedAt(
            symbol,
            tab,
            timeframe,
            ctx.locale
        );
        return {
            found: false,
            tab,
            symbol,
            reason: 'no_member_analysis',
            hint: 'call run_fresh_analysis',
            ...(publicAnalysisAt ? { publicAnalysisAt } : {}),
        };
    }
    const publicHit = await loadPublicAnalysis({
        symbol,
        tab,
        timeframe,
        locale: ctx.locale,
        fmpSymbol,
    });
    if (publicHit) return publicHit;
    return { found: false, tab, symbol, hint: 'call run_fresh_analysis' };
}

/**
 * Redis peek → SEO snapshot → history digest. `overall`이 새 생성으로 이어질 결과면(에이전트만) 같은 타임프레임의
 * 신선한 technical로 대신 답한다(`freshTechnicalInsteadOfOverall`).
 */
export const getCachedAnalysisTool: ToolExecutor = async (
    args,
    ctx,
    runtime
) => {
    const symbol = String(args.symbol).toUpperCase();
    const tab = String(args.tab);
    const timeframe =
        (args.timeframe as Timeframe | undefined) ?? DEFAULT_TIMEFRAME;
    // Same symbol→fmpSymbol path `get_bars_indicators`/`get_quote` use — a
    // canonical symbol that differs from what the provider expects (e.g.
    // indices) must resolve the same fmpSymbol here too, for both the bars
    // read (staleness) and the quote read (`sinceAnalysis`'s `priceNow`).
    // Only technical/overall need it — skip the extra DB round-trip for
    // every other tab (fundamental/news/snapshot/history fallbacks).
    const fmpSymbol =
        tab === 'technical' || tab === 'overall'
            ? (await resolveAssetInfoOrNull(symbol, 'get_cached_analysis'))
                  ?.fmpSymbol
            : undefined;

    const result = await resolveCachedAnalysis(
        { symbol, tab, timeframe, fmpSymbol },
        ctx,
        runtime
    );
    if (
        tab !== 'overall' ||
        runtime.substituteFreshTechnicalForOverall === false ||
        !needsFreshRun(result)
    )
        return result;
    return (
        (await freshTechnicalInsteadOfOverall(
            symbol,
            timeframe,
            fmpSymbol,
            ctx,
            runtime,
            result
        )) ?? result
    );
};
