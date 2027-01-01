import 'server-only';
import {
    getAllowedTimeframes,
    isTimeframeAllowed,
    prepareAnalysisHandoff,
    prepareCongressHandoff,
    prepareFinancialsHandoff,
    prepareFundamentalHandoff,
    prepareInvestorFlowsHandoff,
    prepareNewsHandoff,
    prepareOptionsHandoff,
    type PromptHandoff,
} from '@y0ngha/siglens-core';
import { isOptionsOiStale } from '@/entities/analysis/server/overallAxisInputs';
import { investorFlowsCachedProvider } from '@/entities/investor-flows/server/getInvestorFlowsCachedProvider';
import { getInvestorFlowsEvaluationOptions } from '@/entities/investor-flows/server/getInvestorFlowsEvaluationOptions';
import { describeNewsSources } from '@/entities/news-article/lib/describeNewsSources';
import { dropSeenArticles } from '@/entities/news-article/lib/mergeLatestNews';
import { NEWS_ANALYSIS_LOOKBACK_DAYS } from '@/entities/news-article/lib/newsLookback';
import { fetchLatestNews } from '@/entities/news-article/server/fetchLatestNews';
import { loadNewsPromptOptions } from '@/entities/news-article/server/newsAnalysisRunner';
import { fetchOptionsSnapshot } from '@/entities/options-chain/server/optionsDataCache';
import { isFundKind } from '@/entities/ticker/lib/fundKind';
import { loadInstrumentProfile } from '@/entities/ticker/server/loadInstrumentProfile';
import { getCongressTradesProvider } from '@/shared/api/fmp/getCongressTradesProvider';
import { getFinancialStatementsProvider } from '@/shared/api/fmp/getFinancialStatementsProvider';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import type { ClientAnalysisKind } from '@/shared/lib/clientAnalysisKinds';
import { API_STATUS } from './apiResponse';
import { prepareOverall } from './clientAnalysisOverall';
import type { ClientAnalysisRequest } from './clientAnalysisRequest';
import { fail, type Failure } from './freshAnalysisOutcomes';
import { fundamentalPromptOptions } from './fundamentalPromptOptions';
import { isOwnerOnlyMode } from './ownerOnlyMode';
import { loadTechnicalPromptOptions } from './technicalPromptOptions';

/** 준비한 프롬프트, 또는 이 종목으로 그 분석을 만들 수 없는 이유. */
export type PreparedClientAnalysis = PreparedPrompt | Failure;

/** core가 만든 프롬프트. `notes`는 재료의 출처와 한계로, 답을 쓰는 모델이 프롬프트보다 먼저 읽는다. */
export interface PreparedPrompt extends PromptHandoff {
    readonly notes?: string;
}

const STALE_OPEN_INTEREST_NOTE =
    'The US options market is closed and the source blanked most open interest in this data. Do not draw conclusions from open interest or from ratios built on it, and say so in the answer.';

/** 이 종목에는 분석할 자료가 없다. `code`는 `run_fresh_analysis`의 422와 같은 자리에 싣는다. */
const unavailable = (code: string, message: string): Failure =>
    fail(API_STATUS.unprocessable, 'analysis_failed', message, { code });

const fetchFailed = (): Failure =>
    unavailable(
        'fetch_failed',
        'The data for this analysis could not be loaded. Try again shortly.'
    );

const timeframeNotAllowed = ({
    principal: { tier },
}: ClientAnalysisRequest): Failure =>
    fail(
        API_STATUS.forbidden,
        'timeframe_not_allowed',
        'This timeframe is not available for the account tier.',
        { tier, allowedTimeframes: getAllowedTimeframes(tier) }
    );

/** 코인에도 있는 분석인가. 종류가 늘면 여기서 타입 오류가 나므로 정하지 않은 채 넘어가지 않는다. */
const EXISTS_FOR_CRYPTO: Readonly<Record<ClientAnalysisKind, boolean>> = {
    technical: true,
    news: true,
    overall: true,
    options: false,
    fundamental: false,
    financials: false,
    congress: false,
    investorFlows: false,
};

async function prepareTechnical(
    request: ClientAnalysisRequest,
    logTag: string
): Promise<PreparedClientAnalysis> {
    const { symbol, companyName, timeframe, fmpSymbol } = request;
    const handoff = await prepareAnalysisHandoff(
        symbol,
        companyName,
        timeframe,
        fmpSymbol,
        await loadTechnicalPromptOptions({ ...request, logTag })
    );
    if (handoff.status === 'error') return timeframeNotAllowed(request);
    return handoff.dataAsOf === null
        ? fail(
              API_STATUS.notFound,
              'bars_not_found',
              'No price bars exist for this symbol and timeframe.'
          )
        : handoff;
}

/** 지금 가져온 기사(원문)를 앞에, 사이트가 이미 분류해 둔 기사를 뒤에 싣는다. */
async function prepareNews(
    request: ClientAnalysisRequest
): Promise<PreparedClientAnalysis> {
    const [stored, latest] = await Promise.all([
        loadNewsPromptOptions(request),
        fetchLatestNews({
            symbol: request.symbol,
            profile: request.profile,
            fmpSymbol: request.fmpSymbol,
            includeUnofficial: isOwnerOnlyMode(),
        }),
    ]);
    const fresh = dropSeenArticles(latest.articles, stored.news);
    const handoff = await prepareNewsHandoff({
        ...stored,
        news: [...fresh, ...stored.news],
        tier: request.principal.tier,
    });
    const found = describeNewsSources(latest);
    if (handoff.status !== 'ready')
        return unavailable(
            'no_news',
            `No article from the last ${NEWS_ANALYSIS_LOOKBACK_DAYS} days was found for this symbol (${found}).`
        );
    return {
        ...handoff,
        notes: `Articles in it: ${fresh.length} fresh ones without a label, ${stored.news.length} labelled by SIGLENS. Found at the sources just now: ${found}. The newest ones of each are used.`,
    };
}

async function prepareOptions({
    symbol,
    companyName,
    locale,
}: ClientAnalysisRequest): Promise<PreparedClientAnalysis> {
    const none = unavailable(
        'no_options_chains',
        'There is no options data for this symbol right now. Either it has no listed options or the data source did not answer.'
    );
    const snapshot = await fetchOptionsSnapshot(symbol);
    if (snapshot === null) return none;
    const handoff = await prepareOptionsHandoff({
        symbol,
        companyName,
        locale,
        snapshot,
        expirationDate: 'all',
    });
    if (handoff.status !== 'ready') return none;
    // 웹의 옵션 탭은 이때 새 분석을 만들지 않는다. 여기서는 종합 분석의 재료로 필요할 수 있어 만들되 한계를 알린다.
    return isOptionsOiStale(snapshot, new Date())
        ? { ...handoff, notes: STALE_OPEN_INTEREST_NOTE }
        : handoff;
}

async function prepareFundamental(
    request: ClientAnalysisRequest
): Promise<PreparedClientAnalysis> {
    const instrument = await loadInstrumentProfile(
        request.symbol,
        request.krxTickTable
    );
    if (isFundKind(instrument?.kind))
        return unavailable(
            'not_for_funds',
            'This analysis does not exist for ETFs and ETNs: a fund has no company financials, valuation or analyst consensus. Use technical, news, options or overall.'
        );
    const handoff = await prepareFundamentalHandoff(
        fundamentalPromptOptions(request)
    );
    return handoff.status === 'ready'
        ? handoff
        : unavailable(
              'fetch_failed',
              'The data for this analysis could not be loaded, or this symbol has no company profile (indices often have none). Try once more. If it fails again, this analysis and the overall analysis are not available for the symbol.'
          );
}

async function prepareFinancials({
    symbol,
    locale,
    principal,
}: ClientAnalysisRequest): Promise<PreparedClientAnalysis> {
    const handoff = await prepareFinancialsHandoff({
        symbol,
        locale,
        tier: principal.tier,
        dataProvider: getFinancialStatementsProvider(symbol),
    });
    return handoff.status === 'ready' ? handoff : fetchFailed();
}

async function prepareCongress({
    symbol,
    locale,
    principal,
}: ClientAnalysisRequest): Promise<PreparedClientAnalysis> {
    const handoff = await prepareCongressHandoff({
        symbol,
        locale,
        tier: principal.tier,
        dataProvider: getCongressTradesProvider(),
    });
    switch (handoff.status) {
        case 'ready':
            return handoff;
        case 'no_trades':
            return unavailable(
                'no_trades',
                'No trades by members of the US Congress are on record for this symbol.'
            );
        case 'error':
            return fetchFailed();
    }
}

async function prepareInvestorFlows({
    symbol,
    locale,
}: ClientAnalysisRequest): Promise<PreparedClientAnalysis> {
    const { includeFinraData, includeExchangeLists, squeezeContext } =
        await getInvestorFlowsEvaluationOptions(symbol);
    const handoff = await prepareInvestorFlowsHandoff({
        symbol,
        locale,
        dataProvider: investorFlowsCachedProvider,
        includeFinraData,
        includeExchangeLists,
        ...(squeezeContext === undefined ? {} : { squeezeContext }),
    });
    switch (handoff.status) {
        case 'ready':
            return handoff;
        case 'no_data':
            return unavailable(
                'no_data',
                'There is no investor flow data for this symbol.'
            );
        case 'error':
            return fetchFailed();
    }
}

async function prepareOverallAnalysis(
    request: ClientAnalysisRequest
): Promise<PreparedClientAnalysis> {
    // 재료를 찾기 전에 본다. 나중에 보면 쓸 수 없는 시간대의 기술적 분석부터 만들라고 안내하게 된다.
    if (!isTimeframeAllowed(request.principal.tier, request.timeframe))
        return timeframeNotAllowed(request);
    const overall = await prepareOverall(request);
    if (overall.status === 'axes_missing')
        return fail(
            API_STATUS.unprocessable,
            'analysis_inputs_missing',
            `An overall analysis is written from other analyses, and these are missing: ${overall.missing.join(', ')}. Prepare and submit each of them for the same symbol first (technical with the same timeframe), then prepare overall again.`,
            { missing: overall.missing }
        );
    const { handoff, notes } = overall;
    return handoff.status === 'ready'
        ? { ...handoff, notes }
        : timeframeNotAllowed(request);
}

/** 요청한 종류의 프롬프트를 사이트의 그 분석과 같은 입력으로 만든다. 모델은 부르지 않는다. */
export async function prepareClientAnalysis(
    request: ClientAnalysisRequest,
    logTag: string
): Promise<PreparedClientAnalysis> {
    const { kind, profile } = request;
    if (
        getDescriptor(profile).assetClass === 'crypto' &&
        !EXISTS_FOR_CRYPTO[kind]
    )
        return unavailable(
            'not_for_crypto',
            'This analysis does not exist for crypto. Use technical, news or overall.'
        );
    switch (kind) {
        case 'technical':
            return prepareTechnical(request, logTag);
        case 'overall':
            return prepareOverallAnalysis(request);
        case 'news':
            return prepareNews(request);
        case 'options':
            return prepareOptions(request);
        case 'fundamental':
            return prepareFundamental(request);
        case 'financials':
            return prepareFinancials(request);
        case 'congress':
            return prepareCongress(request);
        case 'investorFlows':
            return prepareInvestorFlows(request);
    }
}
