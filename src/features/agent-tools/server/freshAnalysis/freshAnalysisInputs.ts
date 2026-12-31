import 'server-only';
import type {
    AnalysisMarketContext,
    KrxTickTable,
    PriorAnalysis,
    MarketSessionSpec,
    Timeframe,
} from '@y0ngha/siglens-core';
import { DrizzleAnalysisHistoryRepository } from '@/entities/analysis/analysisHistoryRepository';
import {
    loadTechnicalPromptInputs,
    type TechnicalPromptInputs,
} from '@/entities/analysis/server/technicalPromptInputs';
import { resolveAnalysisMarketContext } from '@/entities/market-expectations/api/resolveAnalysisMarketContext';
import { cacheKeyedMarketEventsInput } from '@/entities/news-article/lib/marketEventsLookback';
import {
    findPromptMarketEvents,
    type PromptMarketEvents,
} from '@/entities/news-article/marketEventsRepository';
import { resolveHoldingPositionBucket } from '@/entities/portfolio/server/resolveHoldingPositionBucket';
import type { resolveMarketProfile } from '@/entities/ticker/lib/resolveMarketProfile';
import { getCachedMarketDataProvider } from '@/shared/api/market/getCachedMarketDataProvider';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import { getDatabaseClient } from '@/shared/db/client';
import { isGuestSubject } from '@/shared/lib/guestSubject';

type MarketProfile = Awaited<ReturnType<typeof resolveMarketProfile>>;
type Tier = Parameters<typeof resolveHoldingPositionBucket>[0]['tier'];

/**
 * Member position-bucket hint — the same holding→bucket resolution the
 * analysis SSE route and `get_cached_analysis` use, so a fresh analysis
 * triggered from chat WRITES the same personalized cache key the site reads.
 * Degrades to `undefined` (no holding, guest, or lookup failure) — see
 * `resolveHoldingPositionBucket`'s own JSDoc.
 *
 * Not shared with `get_cached_analysis`'s `positionBucketFor`: that one takes only a symbol and resolves the market
 * profile itself (degrading on failure), while a fresh run already holds the resolved profile.
 */
async function freshRunPositionBucket(
    userId: string,
    tier: Tier,
    symbol: string,
    fmpSymbol: string | undefined,
    profile: MarketProfile,
    logTag: string
): Promise<Awaited<ReturnType<typeof resolveHoldingPositionBucket>>> {
    if (isGuestSubject(userId)) return undefined;
    return resolveHoldingPositionBucket({
        userId,
        tier,
        symbol,
        quoteSymbol: fmpSymbol,
        marketDataProvider: getCachedMarketDataProvider(
            sessionSpecFor(profile)
        ),
        logTag,
    });
}

export interface TechnicalAnalysisInputs {
    readonly session: MarketSessionSpec;
    /** 스트림 경로와 같은 로더가 읽은 core 프롬프트 입력. 그대로 펼쳐 넘긴다. */
    readonly promptInputs: TechnicalPromptInputs;
    readonly positionBucket: Awaited<
        ReturnType<typeof resolveHoldingPositionBucket>
    >;
    /** 시장 기대 블록의 입력. 스위치가 꺼져 있거나 읽지 못하면 `undefined`(옵션 생략). */
    readonly marketContext: AnalysisMarketContext | undefined;
}

/**
 * Same prompt inputs (`loadTechnicalPromptInputs`) and positionBucket wiring
 * as the SSE route's technical branch and `get_cached_analysis`, so a fresh
 * analysis triggered from chat (or the public API) writes the SAME cache key
 * the site reads/writes.
 *
 * One spec for history, events and core — the history query's
 * `generatedBeforeMs` must sit on the same session boundary core uses to cut
 * the cache-key history.
 */
export async function loadTechnicalAnalysisInputs(input: {
    readonly symbol: string;
    readonly timeframe: Timeframe;
    readonly profile: MarketProfile;
    readonly fmpSymbol: string | undefined;
    readonly krxTickTable: KrxTickTable | undefined;
    readonly userId: string;
    readonly tier: Tier;
    readonly positionBucketLogTag: string;
}): Promise<TechnicalAnalysisInputs> {
    const { symbol, timeframe, profile } = input;
    const session = sessionSpecFor(profile);
    const [promptInputs, positionBucket, marketContext] = await Promise.all([
        // 사용자 대면 경로라 실적일은 DB만 읽는다(FMP 갱신 없음) — 실적 테이블은 종합·프리웜 경로가 갱신한다.
        loadTechnicalPromptInputs({
            symbol,
            timeframe,
            session,
            krxTickTable: input.krxTickTable,
        }),
        freshRunPositionBucket(
            input.userId,
            input.tier,
            symbol,
            input.fmpSymbol,
            profile,
            input.positionBucketLogTag
        ),
        resolveAnalysisMarketContext({
            assetClass: getDescriptor(profile).assetClass,
            symbol,
        }),
    ]);
    return { session, promptInputs, positionBucket, marketContext };
}

export interface OverallHistoryInputs extends Readonly<PromptMarketEvents> {
    readonly technicalPriorAnalyses: readonly PriorAnalysis[];
    readonly overallPriorAnalyses: readonly PriorAnalysis[];
}

/**
 * Task S5 — same two-array split as the SSE route's overall branch (S2): the
 * technical axis and overall's own top-level `priorAnalyses` read different
 * recency windows (`analysisHistoryQuery`'s axis argument).
 */
export async function loadOverallHistoryInputs(input: {
    readonly symbol: string;
    readonly timeframe: Timeframe;
    readonly profile: MarketProfile;
}): Promise<OverallHistoryInputs> {
    const { symbol, timeframe, profile } = input;
    const overallDb = getDatabaseClient().db;
    const overallHistoryRepo = new DrizzleAnalysisHistoryRepository(overallDb);
    // Same spec `executeOverallAnalysis` hands core as `technical.session`
    // (both derive it from this profile).
    const session = sessionSpecFor(profile);
    const now = new Date();
    const [technicalPriorAnalyses, overallPriorAnalyses, events] =
        await Promise.all([
            overallHistoryRepo.findRecentForPrompt({
                symbol,
                timeframe,
                tab: 'technical',
                session,
            }),
            overallHistoryRepo.findRecentForPrompt({
                symbol,
                timeframe,
                tab: 'technical',
                axis: 'overall',
                session,
            }),
            findPromptMarketEvents(
                overallDb,
                cacheKeyedMarketEventsInput(symbol, timeframe, session, now),
                now
            ),
        ]);
    return { technicalPriorAnalyses, overallPriorAnalyses, ...events };
}
