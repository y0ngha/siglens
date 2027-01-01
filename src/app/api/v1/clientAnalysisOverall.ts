import 'server-only';
import {
    pickNearestExpiration,
    prepareOverallHandoff,
    runFundamentalAnalysis,
    type AnalysisResponse,
    type FundamentalAnalysisResponse,
    type NewsAnalysisResponse,
    type OptionsAnalysisResponse,
    type PrepareOverallHandoffResult,
} from '@y0ngha/siglens-core';
import {
    overallFundamentalAxisOption,
    type OverallFundamentalAxisOption,
} from '@/entities/analysis/lib/overallFundamentalAxis';
import {
    isOptionsOiStale,
    loadFinancialsScorecardOrUndefined,
    loadOptionsSnapshotOrNull,
} from '@/entities/analysis/server/overallAxisInputs';
import { loadOverallPromptInputs } from '@/entities/analysis/server/overallPromptInputs';
import { getOverallInvestorFlowsScorecard } from '@/entities/investor-flows/server/getOverallInvestorFlowsScorecard';
import { AGENT_MODEL } from '@/entities/llm-provider/api/agent/router';
import { resolveAnalysisMarketContext } from '@/entities/market-expectations/api/resolveAnalysisMarketContext';
import { describeNewsSources } from '@/entities/news-article/lib/describeNewsSources';
import { fetchLatestNews } from '@/entities/news-article/server/fetchLatestNews';
import { executeNewsAnalysis } from '@/entities/news-article/server/newsAnalysisRunner';
import { executeOptionsAnalysis } from '@/entities/options-chain/server/optionsAnalysisRunner';
import {
    readClientAxisResult,
    type ClientAxisRecord,
    type ClientAxisResults,
} from '@/entities/siglens-api-key/server/clientAnalysisStore';
import { loadInstrumentProfile } from '@/entities/ticker/server/loadInstrumentProfile';
import { peekTechnicalCacheHit } from '@/features/agent-tools/server/tools/getCachedAnalysis';
import { getCachedMarketDataProvider } from '@/shared/api/market/getCachedMarketDataProvider';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import { resolveReasoning } from '@/shared/lib/byokGate';
import {
    resolveCallerKeyOptions,
    type AnalysisCaller,
} from '@/shared/lib/byokOnly';
import type { OptionsExpirationSelector } from '@/shared/lib/types';
import type { ClientAnalysisRequest } from './clientAnalysisRequest';
import { fundamentalPromptOptions } from './fundamentalPromptOptions';
import { isOwnerOnlyMode } from './ownerOnlyMode';

/** 종합 분석의 재료가 되는 분석의 종류. */
export type OverallAxis = keyof ClientAxisResults;

/** 찾은 재료와 그 출처. 이 종목에 없는 축은 `result`가 `null`이고 `source`가 이유다. */
interface Axis<T> {
    readonly result: T;
    /** 프롬프트 머리말에 적는 출처와 시각. 종합 프롬프트 본문에는 재료가 언제 만들어졌는지 나오지 않는다. */
    readonly source: string;
}

/** `missing`은 만들 수 있는데 아직 없는 축이다. */
type AxisLookup<T> = Axis<T> | 'missing';

const LOG_TAG = '[api/v1/mcp] prepare_analysis overall';

/** 공유 캐시만 읽는 호출자. 키 없이 보내며, 미스면 core가 모델을 부르지 않고 `miss_no_trigger`로 끝낸다. */
const cacheReader = ({ principal }: ClientAnalysisRequest): AnalysisCaller => ({
    userId: principal.userId,
    tier: principal.tier,
    byokOnly: true,
});

/** 펀드(ETF와 ETN)에도 회사의 재무와 밸류에이션이 없어 펀더멘털 축이 없다. 사이트의 종합 분석과 같은 판정이다. */
const fundamentalAxisOf = async ({
    symbol,
    krxTickTable,
    profile,
}: ClientAnalysisRequest): Promise<OverallFundamentalAxisOption> =>
    overallFundamentalAxisOption(
        (await loadInstrumentProfile(symbol, krxTickTable))?.kind,
        getDescriptor(profile).assetClass
    );

/** 펀더멘털과 옵션은 코인에 없는 축이다. 사이트의 종합 분석도 두 축을 빼고 쓴다. */
const isCrypto = ({ profile }: ClientAnalysisRequest): boolean =>
    getDescriptor(profile).assetClass === 'crypto';

const OVERALL_AXES: readonly OverallAxis[] = [
    'technical',
    'fundamental',
    'news',
    'options',
];

const own = <K extends OverallAxis>({
    savedAt,
    result,
}: ClientAxisRecord<K>): Axis<ClientAxisResults[K]> => ({
    result,
    source: `yours, submitted ${savedAt}`,
});

const stored = <T>(result: T, madeAt?: string): Axis<T> => ({
    result,
    source: `stored on SIGLENS${madeAt === undefined ? '' : `, made ${madeAt}`}`,
});

const absent = (reason: string): Axis<null> => ({
    result: null,
    source: `none, ${reason}`,
});

function readOwn<K extends OverallAxis>(
    { principal, symbol, timeframe, locale }: ClientAnalysisRequest,
    kind: K
): Promise<ClientAxisRecord<K> | null> {
    return readClientAxisResult(principal.userId, {
        symbol,
        timeframe,
        locale,
        kind,
    });
}

/** "깊은 생각"을 켠 분석은 캐시 키가 다르다. 켤 수 있는 등급은 둘 다 찾는다. */
const reasoningVariants = ({ principal }: ClientAnalysisRequest): boolean[] =>
    resolveReasoning(principal.tier, true) ? [false, true] : [false];

/**
 * 기술적 분석은 봉이 마감될 때마다 낡으므로 회원의 것과 공유 캐시의 것 가운데 나중에 만든 것을 쓴다. 다른 축은 공유 결과에
 * 만든 시각이 없어 견줄 수 없고, 회원의 것을 먼저 쓴다.
 */
async function findTechnical(
    request: ClientAnalysisRequest
): Promise<AxisLookup<AnalysisResponse>> {
    const { symbol, timeframe, fmpSymbol, principal, locale } = request;
    const [mine, hit] = await Promise.all([
        readOwn(request, 'technical'),
        peekTechnicalCacheHit(
            symbol,
            timeframe,
            fmpSymbol,
            {
                userId: principal.userId,
                tier: principal.tier,
                locale,
                signal: new AbortController().signal,
            },
            { analysisModel: AGENT_MODEL }
        ),
    ]);
    // 잠긴 항목이 있는 결과는 재료로 모자란다.
    if (hit === null || hit.cached.lockedInfoDepth.length > 0)
        return mine === null ? 'missing' : own(mine);
    // 안전한 캐스트: 잠긴 항목이 없으면 core는 거르기 전의 분석을 그대로 돌려준다.
    const shared = hit.cached.result as AnalysisResponse;
    const { analyzedAt } = shared;
    return mine !== null &&
        !(
            analyzedAt !== undefined &&
            Date.parse(analyzedAt) > Date.parse(mine.savedAt)
        )
        ? own(mine)
        : stored(shared, analyzedAt);
}

async function findFundamental(
    request: ClientAnalysisRequest,
    { skipFundamental }: OverallFundamentalAxisOption
): Promise<AxisLookup<FundamentalAnalysisResponse | null>> {
    if (isCrypto(request)) return absent('crypto has no fundamentals');
    if (skipFundamental === true)
        return absent('a fund has no company fundamentals');
    const mine = await readOwn(request, 'fundamental');
    if (mine !== null) return own(mine);
    for (const reasoning of reasoningVariants(request)) {
        const found = await runFundamentalAnalysis({
            ...fundamentalPromptOptions(request),
            modelId: AGENT_MODEL,
            reasoning,
            skipEnqueueIfMiss: true,
            ...resolveCallerKeyOptions(cacheReader(request), true),
        });
        if (found.status === 'cached') return stored(found.result);
    }
    return 'missing';
}

async function findNews(
    request: ClientAnalysisRequest
): Promise<AxisLookup<NewsAnalysisResponse | null>> {
    const mine = await readOwn(request, 'news');
    if (mine !== null) return own(mine);
    const { symbol, companyName, locale } = request;
    for (const reasoning of reasoningVariants(request)) {
        const found = await executeNewsAnalysis({
            caller: cacheReader(request),
            symbol,
            companyName,
            locale,
            modelId: AGENT_MODEL,
            reasoning,
            cacheOnly: true,
        });
        if (found.status === 'cached') return stored(found.result);
        if (found.status === 'error' && found.code === 'no_news') {
            // 저장된 기사가 없어도 지금 가져올 기사가 있으면 뉴스 분석을 만들 수 있다.
            const latest = await fetchLatestNews({
                symbol,
                profile: request.profile,
                fmpSymbol: request.fmpSymbol,
                includeUnofficial: isOwnerOnlyMode(),
            });
            return latest.articles.length > 0
                ? 'missing'
                : absent(`no article found (${describeNewsSources(latest)})`);
        }
    }
    return 'missing';
}

async function findOptions(
    request: ClientAnalysisRequest
): Promise<AxisLookup<OptionsAnalysisResponse | null>> {
    if (isCrypto(request)) return absent('crypto has no listed options here');
    const mine = await readOwn(request, 'options');
    if (mine !== null) return own(mine);
    const { symbol, companyName, locale } = request;
    const snapshot = await loadOptionsSnapshotOrNull(symbol, LOG_TAG);
    // Yahoo 장애도 `null`로 온다. 사이트의 종합 분석처럼 옵션 없이 쓰되, 단정하지 않는다.
    if (snapshot === null) return absent('no options data right now');
    // 사이트의 종합 분석이 옵션 축에 쓰는 만기다. 없으면 모든 만기를 본 분석을 찾는다.
    const expiration = pickNearestExpiration(snapshot, new Date());
    if (expiration === null) return absent('no upcoming expiration');
    const expirations: OptionsExpirationSelector[] = [expiration, 'all'];
    for (const expirationDate of expirations) {
        for (const reasoning of reasoningVariants(request)) {
            const found = await executeOptionsAnalysis({
                caller: cacheReader(request),
                symbol,
                companyName,
                locale,
                expirationDate,
                modelId: AGENT_MODEL,
                reasoning,
                cacheOnly: true,
            });
            if (found.status === 'cached') return stored(found.result);
        }
    }
    return 'missing';
}

/** 재료가 모자라 종합 분석을 시작할 수 없다. */
export interface OverallAxesMissing {
    readonly status: 'axes_missing';
    readonly missing: readonly OverallAxis[];
}

/**
 * 종합 분석의 프롬프트를 만든다. 재료(축 분석)는 이 회원이 만든 것과 사이트의 공유 캐시에서 찾고, 어디에도 없으면 무엇을
 * 먼저 만들어야 하는지 돌려준다. 여기서 모델을 부르는 일은 없다.
 *
 * 축이 원래 없는 종목(코인과 펀드의 펀더멘털, 기사가 없는 종목, 옵션이 없는 종목)은 그 축 없이 쓴다. 사이트의 종합 분석처럼
 * 펀드에서 펀더멘털 축을 빼고, core에도 같은 옵션을 넘겨 프롬프트가 데이터가 없다고 하지 않고 이 상품에는 해당하지 않는다고
 * 말하게 한다.
 */
export async function prepareOverall(request: ClientAnalysisRequest): Promise<
    | {
          readonly status: 'prepared';
          readonly notes: string;
          readonly handoff: PrepareOverallHandoffResult;
      }
    | OverallAxesMissing
> {
    const { symbol, companyName, timeframe, profile, locale, principal } =
        request;
    const fundamentalAxisPromise = fundamentalAxisOf(request);
    const [technical, fundamental, news, options, fundamentalAxis] =
        await Promise.all([
            findTechnical(request),
            fundamentalAxisPromise.then(axis => findFundamental(request, axis)),
            findNews(request),
            findOptions(request),
            fundamentalAxisPromise,
        ]);
    if (
        technical === 'missing' ||
        fundamental === 'missing' ||
        news === 'missing' ||
        options === 'missing'
    ) {
        const lookups = { technical, fundamental, news, options };
        return {
            status: 'axes_missing',
            missing: OVERALL_AXES.filter(axis => lookups[axis] === 'missing'),
        };
    }

    const now = new Date();
    const { assetClass, priceFormat } = getDescriptor(profile);
    const session = sessionSpecFor(profile);
    const [
        history,
        marketContext,
        financialsScorecard,
        investorFlowsScorecard,
        optionsSnapshot,
    ] = await Promise.all([
        loadOverallPromptInputs({ symbol, timeframe, session }),
        resolveAnalysisMarketContext({ assetClass, symbol, now }),
        loadFinancialsScorecardOrUndefined(symbol, LOG_TAG),
        getOverallInvestorFlowsScorecard(symbol, profile),
        loadOptionsSnapshotOrNull(symbol, LOG_TAG),
    ]);
    const handoff = await prepareOverallHandoff({
        symbol,
        companyName,
        timeframe,
        fmpSymbol: request.fmpSymbol,
        tier: principal.tier,
        locale,
        assetClass,
        currency: priceFormat.currency,
        krxTickTable: request.krxTickTable,
        session,
        marketDataProvider: getCachedMarketDataProvider(session),
        priorAnalyses: history.overallPriorAnalyses,
        ...(marketContext === undefined ? {} : { marketContext }),
        financialsScorecard,
        investorFlowsScorecard,
        optionsOiStale: isOptionsOiStale(optionsSnapshot, now),
        now,
        technical: technical.result,
        fundamental: fundamental.result,
        ...fundamentalAxis,
        news: news.result,
        options: options.result,
    });
    const inputs = { technical, fundamental, news, options };
    return {
        status: 'prepared',
        handoff,
        notes: [
            'It is written from these analyses:',
            ...OVERALL_AXES.map(axis => `- ${axis}: ${inputs[axis].source}`),
            'If one is too old for the question, prepare and submit it again, then prepare overall again.',
        ].join('\n'),
    };
}
