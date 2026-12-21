import 'server-only';
import {
    clusterKeyLevels,
    DEEPSEEK_V4_1_FLASH_MODEL,
    peekAnalysisCache,
    validateKeyLevels,
    type AnalysisLocale,
    type FilteredAnalysisResult,
    type Tier,
    type Trend,
} from '@y0ngha/siglens-core';
import { resolveCallerTier } from '@/entities/auth/server/resolveCallerTier';
import { resolvePeekMarketOptions } from '@/entities/market-expectations/api/resolvePeekMarketOptions';
import { isE2E } from '@/shared/api/e2eEnv';
import { DEFAULT_TIMEFRAME } from '@/shared/config/market';
import { benchmarkFor } from '@/shared/config/marketProfile/benchmark';
import { isKrEquitySymbol } from '@/shared/config/marketProfile/registry';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { isAdmissibleSymbolShape } from '@/shared/config/ticker';
import { MS_PER_SECOND } from '@/shared/config/time';
import { isLocale } from '@/shared/i18n/locales';
import { logActionError } from '@/shared/lib/logActionError';
import { withTimeout } from '@/shared/lib/withTimeout';
import type { ChartConclusionPeek } from '../lib/chartConclusionPeek';
import { normalizeAnalysisResponse } from '../lib/normalizeAnalysisResponse';

/** 페이지가 허용하는 심볼의 최대 길이 — 형식 검사 전에 길이부터 본다(SERVER.md#SA-7). */
const SYMBOL_MAX_LENGTH = 16;

/** 엿보기 전체(tier·프로필·맥락·Redis 읽기)의 상한. 넘기면 띠는 "없음"으로 둔다. */
export const CHART_CONCLUSION_PEEK_TIMEOUT_MS = 3 * MS_PER_SECOND;

const TIMED_OUT = Symbol('timed-out');

/** {@link peekChartConclusionForCaller}의 입력. 클라이언트가 보낸 값이라 하나씩 검증한다. */
export interface PeekChartConclusionInput {
    symbol: unknown;
    locale: unknown;
    /** 띠를 그린 서버 페이지가 이미 푼 시장 프로필. 비교 지수(`benchmarkFor`)와 시장 기대 맥락을 정한다. */
    marketProfile: unknown;
}

const MARKET_PROFILES: ReadonlySet<string> = new Set<MarketProfileId>([
    'us-equity',
    'kr-equity',
    'crypto',
]);

/**
 * 클라이언트가 보낸 시장 프로필이 알려진 값이고 심볼 형식과 맞는가. 한국 종목 형식(`005930.KS`)은 `kr-equity`만,
 * 그 밖의 형식은 `kr-equity`가 아니어야 한다. 미국 주식과 코인은 형식으로 가를 수 없어 둘 다 받는다 — 틀린 값은
 * 다른 캐시 키를 읽어 미스가 될 뿐이다.
 */
function profileMatchesSymbol(
    profile: unknown,
    upper: string
): profile is MarketProfileId {
    if (typeof profile !== 'string' || !MARKET_PROFILES.has(profile))
        return false;
    return (profile === 'kr-equity') === isKrEquitySymbol(upper);
}

function isTrend(value: unknown): value is Trend {
    return value === 'bullish' || value === 'bearish' || value === 'neutral';
}

/**
 * 캐시 항목 → 띠가 그리는 값. 지지·저항은 한눈에 보기 카드(`conclusionModel`)와 같이 core가 묶은 배열의 첫 값이다.
 * 묶음 기준가는 분석이 쓴 마지막 봉의 종가(`dataAsOf.close`)다 — 엿보기에는 봉이 없다. 그 필드가 없는 옛 항목이거나
 * 이 등급에서 레벨이 가려졌으면(`partial_detail`) 가격 없이 판정만 돌려준다.
 */
function toConclusionPeek({
    result,
    lockedInfoDepth,
}: FilteredAnalysisResult): ChartConclusionPeek {
    const trend = isTrend(result.trend) ? result.trend : null;
    const anchor = result.dataAsOf?.close;
    if (
        anchor === undefined ||
        (lockedInfoDepth ?? []).includes('partial_detail')
    ) {
        return { trend, support: null, resistance: null };
    }
    const clustered = clusterKeyLevels(
        validateKeyLevels(normalizeAnalysisResponse(result).keyLevels),
        anchor
    );
    return {
        trend,
        support: clustered.support[0]?.price ?? null,
        resistance: clustered.resistance[0]?.price ?? null,
    };
}

async function peekForCaller(
    upper: string,
    locale: AnalysisLocale,
    profile: MarketProfileId
): Promise<ChartConclusionPeek | null> {
    const tier = await resolveCallerTier('peekChartConclusionForCaller');
    // 프로필을 넘겨 맥락 해석이 프로필을 다시 찾지 않게 한다(`resolveMarketProfileStatic`은 심볼별 데이터 캐시 항목을 만든다).
    const options = {
        benchmarkSymbol: benchmarkFor(profile, upper)?.symbol,
        ...(await resolvePeekMarketOptions(upper, profile)),
    };
    const read = (keyTier: Tier) =>
        peekAnalysisCache(
            upper,
            DEFAULT_TIMEFRAME,
            undefined,
            DEEPSEEK_V4_1_FLASH_MODEL,
            false,
            keyTier,
            undefined,
            undefined,
            locale,
            options
        );
    // 회원 키가 비면 비회원 키를 읽는다 — 비회원 방문·SEO 프리웜이 만든 항목이 대부분이다. 그 항목은 비회원 깊이로
    // 걸러 오므로 가격은 가려진 채(판정만) 보인다.
    const own = await read(tier);
    const hit = own ?? (tier === 'free' ? null : await read('free'));
    return hit === null ? null : toConclusionPeek(hit);
}

/**
 * 탭 화면 결론 띠가 마운트할 때 "같은 종목의 차트 분석이 캐시에 있는가"를 묻는 엿보기(`GET /api/analysis/chart-peek`가
 * 부른다). core `peekAnalysisCache`만 부른다 — 생성·큐 적재가 없고, 비회원 하루 무료 공개 미터·평이화 재작성·보유 포지션
 * 버킷·동시 분석 상한(`canAcceptAnalysisStream`)을 건드리지 않는다. 분석 스트림(`cacheOnly`)은 이 모두를 타서 탭을 열기만
 * 해도 비회원의 무료 공개를 그 종목에 쓰고 차트 분석의 동시 상한 자리를 차지했다.
 *
 * 키는 차트 탭 SSR 시드(`[symbol]/page.tsx`의 `peekAnalysisStatic`)와 같다: 기본 봉 주기, 기본 모델(DeepSeek flash), 깊은
 * 생각 끔, 요청 로케일, 시장의 비교 지수(`benchmarkFor`), 시장 기대 맥락(`resolvePeekMarketOptions`), 버킷 없음. tier만
 * 세션으로 푼다(비회원 `free`, 회원은 자기 등급 → 미스면 `free`). 회원이 고른 다른 모델·깊은 생각의 결과는 보지 않는다.
 *
 * 인증 없는 공개 경로라 아무 심볼이나 들어온다. 그래서 심볼을 키로 하는 Next 데이터 캐시(`unstable_cache`로 감싼
 * `peekAnalysisStatic`·`getAssetInfoStatic`·`resolveMarketProfileStatic` 등)를 읽지 않는다 — 입력마다 캐시 항목이 쌓인다.
 * 시장 프로필은 띠를 그린 서버 페이지가 이미 아는 값을 받아 형식만 검증하고, 분석 캐시는 core `peekAnalysisCache`로
 * Redis를 바로 읽는다. 시장 기대 맥락은 심볼과 무관한 한 키의 Redis 사본이다.
 *
 * Server Action이 아니라 GET 라우트로 노출한다 — 종합 탭 엿보기(`peekOverallForCaller`)와 같은 이유다. Next는 한 클라이언트의
 * 액션을 한 줄로 처리하는데, 뉴스 탭은 마운트하자마자 뉴스 카드 폴링 액션을 돌린다.
 *
 * **던지지 않는다.** 형식이 어긋나거나 미스·오류·시간 초과면 `null`이고, 띠는 "없음"을 그린다.
 */
export async function peekChartConclusionForCaller({
    symbol,
    locale,
    marketProfile,
}: PeekChartConclusionInput): Promise<ChartConclusionPeek | null> {
    if (typeof symbol !== 'string' || symbol.length > SYMBOL_MAX_LENGTH)
        return null;
    const upper = symbol.toUpperCase();
    if (!isAdmissibleSymbolShape(upper)) return null;
    if (typeof locale !== 'string' || !isLocale(locale)) return null;
    if (!profileMatchesSymbol(marketProfile, upper)) return null;
    // E2E는 캐시 저장소가 없다(종합 탭 엿보기와 같다).
    if (isE2E()) return null;

    // 거절은 여기서 흡수한다 — 시간 초과로 먼저 끝난 뒤 늦게 거절돼도 처리되지 않은 거절이 남지 않는다.
    const work = peekForCaller(upper, locale, marketProfile).catch(
        (error: unknown) => {
            logActionError(
                '[peekChartConclusionForCaller] degraded to null',
                error
            );
            return null;
        }
    );
    const outcome = await withTimeout<
        ChartConclusionPeek | null | typeof TIMED_OUT
    >(work, CHART_CONCLUSION_PEEK_TIMEOUT_MS, TIMED_OUT);
    if (outcome === TIMED_OUT) {
        console.warn(
            '[peekChartConclusionForCaller] timed out, degraded to null'
        );
        return null;
    }
    return outcome;
}
