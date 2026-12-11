import 'server-only';
import type { AnalysisMarketContext, AssetClass } from '@y0ngha/siglens-core';
import { redisExpectationCache } from '@/entities/market-expectations/api/expectationCache';
import { deriveAnalysisMarketContext } from '@/entities/market-expectations/lib/deriveAnalysisMarketContext';
import type {
    LatestByFamily,
    ZqRawInput,
} from '@/entities/market-expectations/lib/displayModel';
import type { ExpectationFamily } from '@/entities/market-expectations/model';
import { getOrSetCache } from '@/shared/cache/getOrSetCache';
import { CRYPTO_DERIVS_ENABLED } from '@/shared/config/marketExpectations';
import { SECONDS_PER_MINUTE } from '@/shared/config/time';

/**
 * 분석이 읽는 최신값 사본의 보관 시간. 수집은 한 시간마다라 15분 안에서는 값이 바뀌지 않는다 — 분석 요청마다 Redis를
 * 다섯 번 읽지 않으려는 것이다.
 */
const ANALYSIS_INPUTS_TTL_SECONDS = 15 * SECONDS_PER_MINUTE;
const ANALYSIS_INPUTS_KEY = 'market-expectations:analysis-inputs:v1';
/** 분석이 읽는 가족. 채권·포지션·가격대는 프롬프트에 넣지 않는다. */
const ANALYSIS_FAMILIES: readonly ExpectationFamily[] = [
    'policy_rate',
    'macro_print',
    ...(CRYPTO_DERIVS_ENABLED ? (['crypto_derivs'] as const) : []),
];

interface AnalysisInputs {
    readonly latest: LatestByFamily;
    readonly zqRaw: ZqRawInput | null;
}

async function readInputs(now: Date): Promise<AnalysisInputs> {
    const [latests, zqRaw] = await Promise.all([
        Promise.all(
            ANALYSIS_FAMILIES.map(family =>
                redisExpectationCache.readLatest(family)
            )
        ),
        redisExpectationCache.readZqRaw(now),
    ]);
    return {
        latest: Object.fromEntries(
            ANALYSIS_FAMILIES.map((family, index) => [
                family,
                latests[index] ?? null,
            ])
        ),
        zqRaw,
    };
}

/** 금리·지표 값이 하나도 없으면(수집 전·Redis 장애) 사본으로 굳히지 않는다. */
const hasRateOrMacro = (inputs: AnalysisInputs): boolean =>
    inputs.latest.policy_rate !== null || inputs.latest.macro_print !== null;

export interface BuildAnalysisMarketContextParams {
    readonly now: Date;
    readonly assetClass: AssetClass;
    /** 코인이면 DVOL·펀딩비를 읽을 기초 자산을 정한다. */
    readonly symbol?: string;
}

/**
 * 분석 프롬프트에 넣을 시장 기대 맥락을 만든다(서버 전용). 저장된 최신값(Redis)을 15분 사본(`getOrSetCache`)으로 읽고,
 * 값 계산은 순수 함수 `deriveAnalysisMarketContext`가 한다. 읽기 실패는 던진다 — 분석을 막지 않는 일은
 * `resolveAnalysisMarketContext`가 맡는다.
 *
 * 확률을 5%p로 묶고 수치를 거친 단위로 반올림하는 일은 core가 블록을 찍을 때 한다. 그래서 값이 조금 움직여도 블록이
 * 같으면 분석 캐시 키가 같다.
 */
export async function buildAnalysisMarketContext(
    params: BuildAnalysisMarketContextParams
): Promise<AnalysisMarketContext | undefined> {
    const inputs = await getOrSetCache(
        ANALYSIS_INPUTS_KEY,
        ANALYSIS_INPUTS_TTL_SECONDS,
        () => readInputs(params.now),
        hasRateOrMacro
    );
    return deriveAnalysisMarketContext({
        now: params.now,
        assetClass: params.assetClass,
        symbol: params.symbol,
        latest: inputs.latest,
        zqRaw: inputs.zqRaw,
    });
}
