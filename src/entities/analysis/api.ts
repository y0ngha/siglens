import 'server-only';
import {
    runAnalysis,
    runOverallAnalysis,
    runFundamentalAnalysis,
    runFinancialsAnalysis,
    runCongressTrend,
    peekOverallAnalysisCache,
    DEEPSEEK_V4_1_FLASH_MODEL,
    type AssembledPromptRecord,
    type RunAnalysisResult,
    type RunOverallAnalysisResult,
    type RunFundamentalAnalysisResult,
    type RunFinancialsAnalysisResult,
    type RunCongressTrendResult,
    type EnrichedNewsItem,
} from '@y0ngha/siglens-core';
import {
    getNextEarningsReport,
    listEarningsDatesAfterRefresh,
    resolveEarningsDates,
} from '@/entities/earnings-report/api';
// 뉴스 분석과 종합 분석의 뉴스 축이 같은 매크로 캘린더를 넘겨야 core의 뉴스 캐시 키가 두 경로에서 일치한다.
import { loadNewsMacroCalendar } from '@/entities/economy/api/loadNewsMacroCalendar';
// 종합 분석이 수급 점수표를 입력으로 받는다. 웹·공개 API·SEO 프리웜 세 경로가 같은 함수를 불러야
// core의 inputHash(캐시 키)가 일치한다.
import { getOverallInvestorFlowsScorecard } from '@/entities/investor-flows/server/getOverallInvestorFlowsScorecard';
// 한국 종목의 PER·PBR·EPS를 DART 기준 값으로 바꾼 provider를 분석 입력에 넘긴다. 탭·에이전트와 같은 기준을
// 읽어야 core의 inputHash와 화면·에이전트 숫자가 갈라지지 않는다.
import { withKrValuation } from '@/entities/kr-valuation/server/withKrValuation';
import { resolveAnalysisMarketContext } from '@/entities/market-expectations/api/resolveAnalysisMarketContext';
import { resolvePeekMarketOptions } from '@/entities/market-expectations/api/resolvePeekMarketOptions';
import { narrowToNewsContext } from '@/entities/market-expectations/lib/deriveAnalysisMarketContext';
import { DrizzleNewsRepository } from '@/entities/news-article/api';
import { buildAnalysisNewsItems } from '@/entities/news-article/lib/buildAnalysisNewsItems';
import { cacheKeyedMarketEventsInput } from '@/entities/news-article/lib/marketEventsLookback';
import { NEWS_ANALYSIS_LOOKBACK_MS } from '@/entities/news-article/lib/newsLookback';
import { findMarketEventsForPrompt } from '@/entities/news-article/marketEventsRepository';
import { newsInstrumentKindFor } from '@/entities/ticker/lib/assetClassification';
import { resolveMarketProfile } from '@/entities/ticker/lib/resolveMarketProfile';
import { resolveKrxTickTable } from '@/entities/ticker/server/resolveKrxTickTable';
import { getCongressTradesProvider } from '@/shared/api/fmp/getCongressTradesProvider';
import { getFinancialStatementsProvider } from '@/shared/api/fmp/getFinancialStatementsProvider';
import { getFundamentalDataProvider } from '@/shared/api/fmp/getFundamentalDataProvider';
import { getCachedMarketDataProvider } from '@/shared/api/market/getCachedMarketDataProvider';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import { DEFAULT_TIMEFRAME } from '@/shared/config/market';
import { benchmarkFor } from '@/shared/config/marketProfile/benchmark';
import {
    currencyForSymbol,
    getDescriptor,
} from '@/shared/config/marketProfile/registry';
import { PREWARM_PROVIDER_FALLBACK } from '@/shared/config/prewarm';
import { getDatabaseClient } from '@/shared/db/client';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import {
    DrizzleAnalysisHistoryRepository,
    resolveGeneratedAt,
    type AnalysisHistoryTab,
} from './analysisHistoryRepository';
import { fetchQuotePriceForAnalysis } from './server/fetchQuotePriceForAnalysis';
import {
    isOptionsOiStale,
    loadFinancialsScorecardOrUndefined,
    loadOptionsSnapshotOrNull,
} from './server/overallAxisInputs';

/**
 * 이 파일의 모든 seam이 `modelId: DEEPSEEK_V4_1_FLASH_MODEL`을 직접 명시 전달하는
 * 이유 — 익명/free 방문자가 실제로 보내는 기본 모델이다. `SymbolModelContext`의
 * `useSelectedModel` 기본값(`DEFAULT_MODEL = DEEPSEEK_V4_1_FLASH_MODEL`)과
 * 동일 — `[symbol]/page.tsx`·`[symbol]/overall/page.tsx`의 SSR peek도 이
 * 값으로 캐시를 읽는다. core의 각 submit 함수는 `modelId`를 옵션으로 받을 때
 * "생략(undefined)"에 대해 서로 다르게 동작한다: technical(`runAnalysis`)만
 * 내부적으로 `DEFAULT_ANALYSIS_MODEL_ID`('analysis-worker')로 폴백하고, 나머지
 * 축(fundamental/financials/congress/news/options/overall)은 `modelId`를
 * 캐시 키에 그대로 사용하므로 생략 시 실제 방문자가 쓰는 키와 어긋난다. 그래서
 * 모든 seam이 `DEEPSEEK_V4_1_FLASH_MODEL`을 명시적으로 전달해 anonymous writer와
 * 캐시 키를 맞춘다(캐시 키 5축 정합).
 */

/**
 * prewarm 결과를 `analysis_history`에 best-effort로 기록한다. SSE 경로
 * (`app/api/analysis/stream/_lib/persistAnalysisHistory.ts`의 `schedulePersistAnalysisHistory`)와 같은
 * 목적, 같은 컬럼 집합이지만 **`after()`로 감싸지 않는다.**
 *
 * `prewarmTechnical`/`prewarmOverall`은 이미 seo-prewarm cron route의
 * `after()` 콜백 안에서 실행된다(`route.ts` PATCH → `after()` →
 * `runPrewarmBatch()` → `harvest.ts`의 `TAB_SEAMS` → 여기). 즉 호출 시점에
 * 이미 응답이 나간 뒤의 백그라운드 실행이므로, SSE 경로처럼 "사용자 체감
 * 지연을 피하려고" 한 겹 더 `after()`로 미룰 이유가 없다 — 그냥 곧장
 * await한다.
 *
 * 실제로 이 자리에 중첩 `after()`를 넣으면 오히려 위험하다: Next.js 소스
 * (`next/dist/server/after/after-context.js`)를 확인한 결과 중첩 `after()`
 * 호출 자체는 기술적으로 지원된다(`afterTaskAsyncStorage`의
 * `rootTaskSpawnPhase`가 최상위/중첩 호출을 구분하도록 명시적으로 설계돼
 * 있다). 하지만 이 cron route의 SIGTERM 드레인은 그 큐를 모른다 —
 * `route.ts`는 `fireAndForget(batchDone)`으로 `runPrewarmBatch()`가
 * **반환하는 순간**만 기다리고, 그 안에서 중첩 `after()`가 예약한 콜백은
 * 별도 큐에 남아 있을 수 있다. SIGTERM이 그 사이에 오면 락 해제 후
 * 프로세스가 종료되며 예약된 쓰기가 고아가 된다. 직접 호출하면 이 레이스
 * 자체가 존재하지 않는다.
 *
 * `saveAnalysisHistory`는 절대 throw하지 않는다(내부에서 catch+log) — 이
 * 함수도 마찬가지로 실패를 삼킨다(`getDatabaseClient`가 동기적으로 던질
 * 가능성까지 방어).
 */
async function persistPrewarmAnalysis(input: {
    symbol: string;
    timeframe: string;
    tab: AnalysisHistoryTab;
    result: unknown;
    prompt: AssembledPromptRecord | undefined;
}): Promise<void> {
    try {
        const { db } = getDatabaseClient();
        await new DrizzleAnalysisHistoryRepository(db).saveAnalysisHistory({
            symbol: input.symbol,
            timeframe: input.timeframe,
            tab: input.tab,
            // 요청한 모델이지 실제로 생성한 모델이 아닐 수 있다: core 1.7.0의 opt-in
            // provider 폴백은 DeepSeek 실패 시 폴백 모델(DEEPSEEK_FALLBACK_MODEL, 현재 gpt-6-luna)로 답할 수 있지만 결과가 어느
            // 모델이 돌았는지 알려 주지 않아 기록할 다른 값이 없다. core 자신의
            // usage 행 정책과 같은 한계다. 폴백 여부는 `[callAnalysisAi] DeepSeek
            // failed; retrying once on fallback model` 경고와 provider의 `[Usage]`
            // 텔레메트리로 확인할 수 있다.
            modelId: DEEPSEEK_V4_1_FLASH_MODEL,
            // 프리웜은 항상 free tier로 생성한다(캐시 키 5축 정합 때문에 올릴 수 없다).
            tier: 'free',
            // 프리웜은 free tier라 포지션 버킷이 없다.
            personalized: false,
            // 프리웜은 현재 한국어로만 생성한다(harvest.ts의 `resolveHarvest`가
            // 같은 이유로 스냅샷에 `DEFAULT_LOCALE`을 적는 것과 동일한 근거).
            locale: DEFAULT_LOCALE,
            result: input.result,
            generatedAt: resolveGeneratedAt(input.result),
            prompt: input.prompt,
        });
    } catch (err) {
        console.error(
            '[entities/analysis/api] persistPrewarmAnalysis failed:',
            redactDbErrorForLog(err)
        );
    }
}

/**
 * SEO pre-warm 전용 technical submit. 익명 free 방문자의 submitAnalysisAction 익명 브랜치와 동일한 core 호출을
 * 재현한다(캐시 키 5축 정합: model default / tier free / reasoning false /
 * no bucket / 동일 core fingerprint). 차이는 skipEnqueueIfMiss:false와 force 뿐.
 * ⚠️ request-context 호출(요청 헤더 읽기·세션 사용자 조회·봇 판별·쿠키 접근)
 * 금지 — cron의 after() 컨텍스트에서 실행되며 React 요청 스코프가 없다.
 */
export async function prewarmTechnical(
    symbol: string,
    companyName: string,
    fmpSymbol: string | undefined,
    force: boolean
): Promise<RunAnalysisResult> {
    const [marketProfile, krxTickTable] = await Promise.all([
        resolveMarketProfile(symbol),
        resolveKrxTickTable(symbol),
    ]);
    const descriptor = getDescriptor(marketProfile);
    const { assetClass } = descriptor;
    const session = sessionSpecFor(marketProfile);
    const marketDataProvider = getCachedMarketDataProvider(session);
    const timeframe = '1Day';

    // core 호출 **전에** 무조건 읽는다(SSE 라우트의 크롤러 요청 skip과 달리: 프리웜은
    // 그 신호를 끌어낼 요청 컨텍스트가 없고 항상 생성을 일으키려는 것이라 "생성하지 않을"
    // 경우를 단락할 이유가 없다). core는 이 값의 지문을 캐시 키에 접는다(core의
    // `SubmitAnalysisOptions.priorAnalyses` JSDoc 참고) — `analysis_history`에 행이
    // 쌓이기 시작한 뒤 여기서 생략하면 같은 (symbol, timeframe, tab)에 대해 프리웜이
    // 비봇 SSE 경로와 **다른** 캐시 키를 계산해, 실제 방문자가 적중하도록 그 캐시 항목을
    // 데우는 목적 자체가 무너진다.
    // 스트림 경로와 **같은** lookback을 써야 한다 — 창이 갈리면 두 경로가
    // 서로 다른 이벤트 집합을 core에 넘기고, core가 그것을 캐시 키에 접으므로
    // pre-warm이 채운 캐시를 방문자가 맞히지 못한다.
    const prewarmDb = getDatabaseClient().db;
    const [priorAnalyses, marketEvents, earningsDates, marketContext] =
        await Promise.all([
            new DrizzleAnalysisHistoryRepository(prewarmDb).findRecentForPrompt(
                {
                    symbol,
                    timeframe,
                    tab: 'technical',
                    // core에 넘기는 것과 같은 세션 — 이력 경계가 core 캐시 키 경계와 맞는다.
                    session,
                }
            ),
            findMarketEventsForPrompt(
                prewarmDb,
                cacheKeyedMarketEventsInput(symbol, timeframe, session)
            ),
            // 이 회사의 실적 발표일 — 뉴스 이벤트가 회사 본인 실적인지 가리는 데 쓴다.
            // 실패하면 `undefined`(캘린더 모름, 안전 쪽)이고 캐시 키에는 접히지 않는다.
            resolveEarningsDates(symbol, prewarmDb),
            // 방문자 경로(SSE)와 같은 값 — 빠지면 프리웜이 채운 캐시를 방문자가 못 맞힌다(스위치가 꺼지면 `undefined`).
            resolveAnalysisMarketContext({ assetClass, symbol }),
        ]);

    // core의 `onPromptAssembled`는 캐시 미스에서 정확히 한 번, 프로바이더
    // 호출 직전에 **동기로** 캡처만 한다(SSE 경로와 동일 계약 —
    // `schedulePersistAnalysisHistory` 주석 참고).
    let capturedPrompt: AssembledPromptRecord | undefined;

    const result = await runAnalysis(
        symbol,
        companyName,
        timeframe,
        force,
        fmpSymbol,
        {
            modelId: DEEPSEEK_V4_1_FLASH_MODEL,
            skipEnqueueIfMiss: false,
            marketDataProvider,
            // provider와 같은 세션 — 분석 캐시 만료를 해당 시장의 다음 마감에 맞춘다.
            session,
            assetClass,
            // 스트림 경로와 같은 5축 정합을 유지한다 — 통화가 빠지면 prewarm이 쓴
            // 캐시와 방문자 요청의 산출 텍스트가 갈린다.
            currency: descriptor.priceFormat.currency,
            // 방문자 경로와 같은 호가 표 — core 캐시 키에 접히지 않아 어긋나면 틀린 표가 TTL까지 남는다.
            krxTickTable,
            // 방문자 경로와 같은 비교 지수 — core 캐시 키(`:bm=`)에 접혀, 어긋나면 프리웜 결과를 peek이 못 맞힌다.
            benchmark: benchmarkFor(marketProfile, symbol),
            tierContext: { userId: null, tier: 'free' },
            reasoning: false,
            providerFallback: PREWARM_PROVIDER_FALLBACK,
            positionBucket: undefined,
            priorAnalyses,
            marketEvents,
            earningsDates,
            ...(marketContext !== undefined ? { marketContext } : {}),
            onPromptAssembled: record => {
                capturedPrompt = record;
            },
        }
    );

    // 'cached'는 이미 존재하는 행을 가리키므로 다시 저장하지 않는다 — 새로
    // 생성된('done') 결과만 히스토리에 남긴다(SSE 경로와 동일 규칙).
    if (result.status === 'done') {
        await persistPrewarmAnalysis({
            symbol,
            timeframe,
            tab: 'technical',
            // 필터 전 결과를 저장한다 — pre-warm은 `tier: 'free'`로 돌아
            // `result.result`에는 `riskLevel`이 없다(스트림 경로의 같은 지점
            // 주석 참고). 그 모양으로 남기면 읽기가 전부 버린다.
            result: result.unfilteredResult,
            prompt: capturedPrompt,
        });
    }

    return result;
}

/**
 * SEO pre-warm 전용 fundamental submit. `submitFundamentalAnalysisAction`의 기본
 * 경로(2026-09-27부터 봇/사람 구분 없음)를 request-context 없이 재현한다.
 */
export async function prewarmFundamental(
    symbol: string,
    force: boolean
): Promise<RunFundamentalAnalysisResult> {
    // 지연 getter(core의 `currentPrice?: number | null | (() => Promise<number | null>)`)
    // — core는 캐시 미스에서만 호출하므로 캐시 적중은 이 시세 조회 비용을 내지 않는다.
    // `runFundamentalAnalysisAction`의 요청 경로와 같은 seam이라 프리웜도 `## Derived
    // Metrics`의 목표가 상승여력 행을 채운다 — 즉시 await하던 예전 모양이 적중마다
    // 치르던 왕복 없이.
    return runFundamentalAnalysis({
        symbol,
        modelId: DEEPSEEK_V4_1_FLASH_MODEL,
        // 프리웜은 기다리는 사람이 없어 DART를 크론 기본 옵션(`background`)으로 읽는다.
        dataProvider: withKrValuation(
            getFundamentalDataProvider(symbol),
            symbol,
            { mode: 'background' }
        ),
        // 방문자 경로와 같은 통화를 넘겨야 prewarm이 채운 캐시의 산출 텍스트가 갈리지 않는다.
        currency: currencyForSymbol(symbol),
        currentPrice: () =>
            fetchQuotePriceForAnalysis(symbol).then(price => price ?? null),
        tier: 'free',
        reasoning: false,
        providerFallback: PREWARM_PROVIDER_FALLBACK,
        skipEnqueueIfMiss: false,
        ...(force ? { force: true } : {}),
    });
}

/**
 * SEO pre-warm 전용 financials submit. `submitFinancialsAnalysisAction`의 기본
 * 경로(2026-09-27부터 봇/사람 구분 없음)를 request-context 없이 재현한다.
 */
export async function prewarmFinancials(
    symbol: string,
    force: boolean
): Promise<RunFinancialsAnalysisResult> {
    return runFinancialsAnalysis({
        symbol,
        modelId: DEEPSEEK_V4_1_FLASH_MODEL,
        dataProvider: getFinancialStatementsProvider(symbol),
        tier: 'free',
        reasoning: false,
        providerFallback: PREWARM_PROVIDER_FALLBACK,
        skipEnqueueIfMiss: false,
        ...(force ? { force: true } : {}),
    });
}

/**
 * SEO pre-warm 전용 congress submit. `submitCongressTrendAction`의 기본 경로
 * (2026-09-27부터 봇/사람 구분 없음)를 request-context 없이 재현한다.
 * 이 경로는 액션 레이어(BYOK 게이트 포함)를 우회해 core를 직접 호출한다 — 실 사용자
 * 컨텍스트가 없는 pre-warm이라 gate 대상이 아니다. 항상 free-tier 비프리미엄 모델
 * (DEEPSEEK_V4_1_FLASH_MODEL)만 사용하므로 프리미엄/BYOK 상황 자체가 발생하지 않는다.
 */
export async function prewarmCongress(
    symbol: string,
    force: boolean
): Promise<RunCongressTrendResult> {
    return runCongressTrend({
        symbol,
        modelId: DEEPSEEK_V4_1_FLASH_MODEL,
        dataProvider: getCongressTradesProvider(),
        skipEnqueueIfMiss: false,
        reasoning: false,
        providerFallback: PREWARM_PROVIDER_FALLBACK,
        tier: 'free',
        ...(force ? { force: true } : {}),
    });
}

/**
 * SEO pre-warm 전용 overall(4축 종합) submit. `submitOverallAnalysisAction`의 기본
 * 경로(2026-09-27부터 봇/사람 구분 없음)를 request-context 없이 재현한다.
 *
 * options snapshot·financials scorecard fetch는 prewarm에서도, 이제는 실 요청
 * (봇 포함)에서도 항상 실행된다 — 의도된 동작이며 FMP 예산 산정에 포함돼 있다.
 * 2026-09-27 이전엔 봇 트래픽만 이 fetch를 skip했지만, 그 skip이 캐시 미스에서
 * 사람과 다른(빈약한) 본문을 만들어 제거했다.
 */
export async function prewarmOverall(
    symbol: string,
    companyName: string,
    force: boolean
): Promise<RunOverallAnalysisResult> {
    const { db } = getDatabaseClient();
    const newsRepo = new DrizzleNewsRepository(db);

    const optionsSnapshotPromise = loadOptionsSnapshotOrNull(
        symbol,
        '[prewarmOverall]'
    );
    const financialsScorecardPromise = loadFinancialsScorecardOrUndefined(
        symbol,
        '[prewarmOverall]'
    );

    // 웹·공개 API 경로(`executeOverallAnalysis`)와 같은 함수 — 프리웜이 데운 캐시를 사용자가 맞히려면
    // inputHash에 접히는 수급 입력이 두 경로에서 같아야 한다.
    const marketProfilePromise = resolveMarketProfile(symbol);
    const krxTickTablePromise = resolveKrxTickTable(symbol);
    // 일찍 시작해 아래 `Promise.all` 뒤에 기다린다 — 그사이 거부되면 처리기가 없어
    // unhandled rejection이 된다. 처리기를 먼저 달아 두고, 아래 `await`가 원래 오류를 그대로 전한다.
    void krxTickTablePromise.catch(() => undefined);
    const investorFlowsScorecardPromise = marketProfilePromise.then(profile =>
        getOverallInvestorFlowsScorecard(symbol, profile)
    );

    // 실적 발표일은 같은 갱신(`getNextEarningsReport`) 뒤에 DB에서 읽는다 — 별도 갱신을
    // 또 돌리면 FMP 호출이 겹친다. 갱신이 실패해도 분석은 계속(`undefined` = 캘린더 모름).
    const nextEarningsPromise = getNextEarningsReport(symbol, db);
    const earningsDatesPromise = listEarningsDatesAfterRefresh(
        nextEarningsPromise,
        symbol,
        db
    );

    // 방문자 경로(`executeOverallAnalysis`)와 같은 입력·같은 좁힘 — 빠지면 캐시 키가 갈린다.
    const analysisNow = new Date();
    const marketContextPromise = marketProfilePromise.then(profile =>
        resolveAnalysisMarketContext({
            assetClass: getDescriptor(profile).assetClass,
            symbol,
            now: analysisNow,
        })
    );

    const [
        rows,
        next,
        optionsSnapshot,
        financialsScorecard,
        investorFlowsScorecard,
        earningsDates,
        marketContext,
    ] = await Promise.all([
        newsRepo.listBySymbol(symbol, NEWS_ANALYSIS_LOOKBACK_MS),
        nextEarningsPromise,
        optionsSnapshotPromise,
        financialsScorecardPromise,
        investorFlowsScorecardPromise,
        earningsDatesPromise,
        marketContextPromise,
    ]);

    const enrichedNews: ReadonlyArray<EnrichedNewsItem> =
        buildAnalysisNewsItems(rows);

    const optionsOiStale = isOptionsOiStale(optionsSnapshot, new Date());

    const [marketProfile, krxTickTable] = await Promise.all([
        marketProfilePromise,
        krxTickTablePromise,
    ]);
    const descriptor = getDescriptor(marketProfile);
    const { assetClass } = descriptor;
    const session = sessionSpecFor(marketProfile);
    const marketDataProvider = getCachedMarketDataProvider(session);
    const timeframe = '1Day';

    // `prewarmTechnical`과 같은 캐시 키 정합 근거다(그 함수의 읽기 호출 주석 참고).
    //
    // 두 벌을 따로 읽는다 — technical 탭과 overall의 technical 축은 recency
    // 윈도우가 다르다(`ANALYSIS_CACHE_TTL[timeframe]` vs
    // `OVERALL_CACHE_TTL_SECONDS`). 스트림 경로
    // (`app/api/analysis/stream/_lib/overallDispatch.ts`)와 같은 이유로, 하나의
    // 배열을 양쪽에 동시에 흘려보내면 한쪽이 틀린 창으로 읽은 이력을 갖게 된다.
    const historyRepo = new DrizzleAnalysisHistoryRepository(db);
    const [
        technicalPriorAnalyses,
        overallPriorAnalyses,
        marketEvents,
        macroCalendar,
    ] = await Promise.all([
        historyRepo.findRecentForPrompt({
            symbol,
            timeframe,
            // overall도 technical 이력을 읽는다 — 근거는 스트림 경로의 같은 호출부
            // 주석 참고(`OverallAnalysisResponse`에는 `PriorAnalysis`가 요구하는
            // trend/riskLevel이 없다). 스트림과 **같은 tab**을 읽어야 core가 캐시 키에
            // 접는 history fingerprint가 갈리지 않는다.
            tab: 'technical',
            // `technical.session`으로 core에 넘기는 것과 같은 세션.
            session,
        }),
        historyRepo.findRecentForPrompt({
            symbol,
            timeframe,
            tab: 'technical',
            axis: 'overall',
            session,
        }),
        findMarketEventsForPrompt(
            db,
            cacheKeyedMarketEventsInput(symbol, timeframe, session)
        ),
        loadNewsMacroCalendar(),
    ]);

    const newsMarketContext = narrowToNewsContext(marketContext, analysisNow);

    const result = await runOverallAnalysis({
        symbol,
        companyName,
        timeframe,
        modelId: DEEPSEEK_V4_1_FLASH_MODEL,
        fundamentalProvider: withKrValuation(
            getFundamentalDataProvider(symbol),
            symbol,
            { mode: 'background' }
        ),
        marketDataProvider,
        newsItems: enrichedNews,
        upcomingCalendar: next !== null ? [next] : [],
        // `/news`·prewarmNews와 같은 헬퍼 — 뉴스 축 캐시 키 일치 불변식.
        macroCalendar,
        /*
         * technical 축에도 `prewarmTechnical`과 **같은** 이력·이벤트를 넘긴다.
         * 두 값은 technical 캐시 키의 `:hist=`·`:evt=` 구간으로 접히므로, 빠지면
         * 이 축이 바로 앞 technical 탭이 채운 캐시를 못 맞히고 같은 분석을 한 번 더
         * 생성한다(2026-09 실측: 심볼당 1Day 호출 2회, 프리웜 DeepSeek 지출의
         * ~25%). core 1.13.1이 이 필드를 열었다 — 양쪽 다 넘기거나 양쪽 다 생략해야
         * 하고, 한쪽만 넘기면 타입도 테스트도 잡지 못한다.
         *
         * core 2.8.1부터는 키가 어긋나도 overall이 peek 포인터로 최신 technical을
         * 재사용한다(technical 탭과 overall 사이에 뉴스 탭이 새 기사를 분류하면
         * 이벤트 지문만 바뀌고 프롬프트는 같았다). 그래도 이 불변식은 지킨다 —
         * 정확 키 적중이 먼저이고, peek 키에는 스킬 지문이 없다.
         */
        technical: {
            tierContext: { userId: null, tier: 'free' },
            priorAnalyses: technicalPriorAnalyses,
            marketEvents,
            earningsDates,
            // provider와 같은 세션 — technical 축 캐시 만료를 해당 시장의 다음 마감에 맞춘다.
            session,
            ...(marketContext !== undefined ? { marketContext } : {}),
        },
        ...(newsMarketContext !== undefined
            ? { news: { marketContext: newsMarketContext } }
            : {}),
        ...(marketContext !== undefined ? { marketContext } : {}),
        tier: 'free',
        reasoning: false,
        providerFallback: PREWARM_PROVIDER_FALLBACK,
        skipEnqueueIfMiss: false,
        assetClass,
        // 뉴스 축 — 방문자 종합·뉴스 경로와 같은 판정.
        instrumentKind: newsInstrumentKindFor(symbol, companyName),
        currency: descriptor.priceFormat.currency,
        // 방문자 경로와 같은 호가 표 — core 캐시 키에 접히지 않는다.
        krxTickTable,
        optionsSnapshot: optionsSnapshot ?? undefined,
        optionsOiStale,
        financialsScorecard,
        investorFlowsScorecard,
        priorAnalyses: overallPriorAnalyses,
        ...(force ? { force: true } : {}),
    });

    // overall 결과는 이력으로 저장하지 않는다 — `toPriorAnalysis`가 전부 버리는
    // 모양이라 사문(死文) 행만 쌓인다(스트림 경로의 같은 지점 주석 참고).

    return result;
}

/**
 * 종합 분석 캐시에 지금 결과가 있는가 — 읽기 전용(생성·enqueue 없음, LLM 없음)이다.
 *
 * 프리웜이 시간 초과로 기다리기를 포기한 종합 호출의 결과가 캐시에 올라왔는지 확인해, 올라온 뒤에만
 * 종합 탭 엿보기 태그를 털게 하는 용도다(`app/api/cron/seo-prewarm/overallWarm.ts`). 캐시 키는 종합 탭
 * SSR 엿보기(`app/[locale]/[symbol]/overall/_lib/overallPeek.ts`)와 같아야 한다 — 같은 기본 모델·
 * reasoning off·기본 타임프레임·기본 로케일. 데이터 캐시(`staticSymbolCache`)를 거치지 않고 core를 직접
 * 읽는다: 거치면 그 캐시가 들고 있는 빈 엿보기를 그대로 읽는다.
 *
 * 이 키는 최신 결과를 덮어쓰는 포인터(TTL 24시간)라 항목이 있다는 사실만으로는 **방금 포기한 호출의 새
 * 결과**인지 어제의 사전 생성·방문자가 만든 이전 결과인지 가를 수 없다. 그래서 항목의 `analyzedAt`
 * (core 2.42.0, LLM 호출 뒤에 찍힌다)이 `sinceMs`(포기한 호출의 시작 시각) 이후일 때만 true다.
 * `analyzedAt`이 없는 옛 항목은 시각을 모르므로 이전 결과로 취급해 false다.
 *
 * @param sinceMs - 이 시각(epoch ms) 이후에 생성된 결과만 새 결과로 본다.
 */
export async function hasPrewarmedOverall(
    symbol: string,
    sinceMs: number
): Promise<boolean> {
    const cached = await peekOverallAnalysisCache(
        symbol,
        symbol,
        DEFAULT_TIMEFRAME,
        DEEPSEEK_V4_1_FLASH_MODEL,
        false,
        undefined,
        undefined,
        DEFAULT_LOCALE,
        await resolvePeekMarketOptions(symbol)
    );
    if (cached === null || cached.analyzedAt === undefined) return false;
    const analyzedAtMs = Date.parse(cached.analyzedAt);
    return Number.isFinite(analyzedAtMs) && analyzedAtMs >= sinceMs;
}
