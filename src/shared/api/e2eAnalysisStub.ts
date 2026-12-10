import type {
    AnalysisResponse,
    CongressTrendResponse,
    FinancialsAnalysisResponse,
    FundamentalAnalysisResponse,
    InvestorFlowsAnalysisResponse,
    NewsAnalysisResponse,
    OptionsAnalysisResponse,
    OverallAnalysisResponse,
    RunAnalysisResult,
    RunInvestorFlowsAnalysisCached,
    RunInvestorFlowsAnalysisFetchError,
    Tier,
    SubmitCongressTrendCached,
    SubmitCongressTrendFetchError,
    SubmitFinancialsAnalysisCached,
    SubmitFinancialsAnalysisFetchError,
    SubmitFundamentalAnalysisCached,
    SubmitNewsAnalysisCached,
    SubmitOptionsAnalysisCached,
    SubmitOptionsAnalysisNoChainsError,
    SubmitOverallAnalysisCached,
} from '@y0ngha/siglens-core';
import { filterAnalysisResult } from '@y0ngha/siglens-core';
import fixture from '@e2e/fixtures/analysis.json';
import { e2eFixtureTimeOffsetSeconds } from './market/FakeMarketProvider';

/**
 * The fixture is authored by hand to match each core `*AnalysisResponse` shape.
 * This typed view re-narrows the imported JSON to the exact core response types
 * so the per-type getters below return the correct discriminated cached-result
 * union without per-field casts.
 *
 * Why an `as` assertion and NOT a plain type annotation: with
 * `resolveJsonModule`, TS infers every JSON string value at its WIDENED type
 * (`trend: string`, not `'neutral'`), even though the literal is a valid member
 * of the core union (`Trend = 'bullish' | 'bearish' | 'neutral'`). A type
 * annotation (`const x: {...} = fixture`) — or `satisfies`, or a per-field
 * annotation — therefore fails to compile (`string` not assignable to `Trend`)
 * for ANY fixture content, so it cannot be used here. The single assertion only
 * erases that JSON literal-widening; structural drift (a missing/renamed
 * required field, or a wrong-typed field) is still caught at compile time
 * because the assertion target is the real core interface set.
 */
interface E2eAnalysisFixture {
    technical: AnalysisResponse;
    overall: OverallAnalysisResponse;
    fundamental: FundamentalAnalysisResponse;
    news: NewsAnalysisResponse;
    options: OptionsAnalysisResponse;
    financials: FinancialsAnalysisResponse;
    congressTrend: CongressTrendResponse;
    investorFlows: InvestorFlowsAnalysisResponse;
}
const typedFixture = fixture as E2eAnalysisFixture;

/** 봉 시각을 담는 오버레이 좌표 키 — 픽스처에서 봉 픽스처의 `time`에 맞춰 적어 둔 값들이다. */
const BAR_TIME_KEYS: ReadonlySet<string> = new Set(['time', 'fromTime']);

function shiftBarTimes(node: unknown, offset: number): unknown {
    if (Array.isArray(node))
        return node.map(item => shiftBarTimes(item, offset));
    if (node === null || typeof node !== 'object') return node;
    return Object.fromEntries(
        Object.entries(node).map(([key, value]) => [
            key,
            BAR_TIME_KEYS.has(key) && typeof value === 'number'
                ? value + offset
                : shiftBarTimes(value, offset),
        ])
    );
}

/**
 * 기술적 분석 픽스처 — 오버레이 좌표를 `FakeMarketProvider`가 옮긴 봉과 같은 만큼 옮긴다. 봉만 옮기고 좌표를 그대로
 * 두면 패턴·추세선·피보나치가 차트 범위 밖이 되어 오버레이 메뉴("차트 작도")가 통째로 사라진다.
 */
function technicalFixture(): AnalysisResponse {
    return shiftBarTimes(
        typedFixture.technical,
        e2eFixtureTimeOffsetSeconds(Date.now())
    ) as AnalysisResponse;
}

/** Fixed `{ status: 'cached' }` technical analysis result for E2E runs. */
export function e2eCachedTechnical(tier: Tier = 'free'): RunAnalysisResult {
    return {
        status: 'cached',
        ...filterAnalysisResult(technicalFixture(), tier),
    };
}

/**
 * Fixed `{ status: 'done' }` technical analysis result for E2E runs — the shape a
 * real force re-analysis (`reanalyze` intent) returns.
 *
 * 운영에서 재분석 의도가 쿨다운을 잡으면 `force=true`로 캐시를 건너뛰고 새로 생성하므로
 * 응답은 언제나 `done`이다(못 잡으면 `reanalyze_cooldown`). E2E 단락이 이 경우에도
 * `cached`를 돌려주면 클라이언트는 그것을 "생성 없이 즉시 온 응답"
 * (`useAnalysis.isInstantResponse`)으로 보고 진행 화면의 마무리 시퀀스를 건너뛴다 —
 * 운영에서 일어나지 않는 흐름을 E2E만 타게 된다.
 */
export function e2eGeneratedTechnical(tier: Tier = 'free'): RunAnalysisResult {
    const technical = technicalFixture();
    return {
        status: 'done',
        ...filterAnalysisResult(technical, tier),
        unfilteredResult: technical,
    };
}

/** Fixed `{ status: 'cached' }` overall analysis result for E2E runs. */
export function e2eCachedOverall(): SubmitOverallAnalysisCached {
    return { status: 'cached', result: typedFixture.overall };
}

/** Fixed `{ status: 'cached' }` fundamental analysis result for E2E runs. */
export function e2eCachedFundamental(): SubmitFundamentalAnalysisCached {
    return { status: 'cached', result: typedFixture.fundamental };
}

/** Fixed `{ status: 'cached' }` news analysis result for E2E runs. */
export function e2eCachedNews(): SubmitNewsAnalysisCached {
    return { status: 'cached', result: typedFixture.news };
}

/** Fixed `{ status: 'cached' }` options analysis result for E2E runs. */
export function e2eCachedOptions(): SubmitOptionsAnalysisCached {
    return { status: 'cached', result: typedFixture.options };
}

/** Fixed `{ status: 'cached' }` financials analysis result for E2E runs. */
export function e2eCachedFinancials(): SubmitFinancialsAnalysisCached {
    return { status: 'cached', result: typedFixture.financials };
}

/**
 * Cookie name an E2E test sets to force the next options-analysis submit to
 * return a transient failure instead of the cached fixture. Read server-side by
 * `submitOptionsAnalysisAction` (only under `E2E_TEST=1`). The resilience spec
 * sets it, asserts the error fallback, then clears it so the retry recovers.
 * The e2e spec imports this constant directly; the only literal copy is the
 * vi.mock factory in optionsActions.test.ts (hoisted before imports) — keep that
 * one in sync if this value changes.
 */
export const E2E_FORCE_ANALYSIS_ERROR_COOKIE = 'e2e_force_analysis_error';

/**
 * Cookie name an E2E test sets to force the next financials-analysis submit to
 * return a transient failure instead of the cached fixture. Read server-side by
 * `submitFinancialsAnalysisAction` (only under `E2E_TEST=1`).
 */
export const E2E_FORCE_FINANCIALS_ERROR_COOKIE = 'e2e_force_financials_error';

/**
 * Deterministic transient-failure result for E2E resilience tests. Returned by
 * the options submit action (under E2E_TEST) when the force-error cookie is
 * present, so `useOptionsAnalysis` throws and surfaces OptionsAiAnalysisError
 * ("다시 시도"). Reuses the real `no_chains_error` variant — any error-producing
 * status drives the same error boundary, and this one needs no jobId/poll.
 */
export function e2eForcedOptionsError(): SubmitOptionsAnalysisNoChainsError {
    return {
        status: 'no_chains_error',
        code: 'no_options_chains',
        error: 'E2E 강제 분석 실패 (resilience 테스트용)',
    };
}

/**
 * Deterministic transient-failure result for E2E resilience tests targeting the
 * financials analysis flow. Returned by `submitFinancialsAnalysisAction` (under
 * `E2E_TEST=1`) when `E2E_FORCE_FINANCIALS_ERROR_COOKIE` is present.
 */
export function e2eForcedFinancialsError(): SubmitFinancialsAnalysisFetchError {
    return {
        status: 'error',
        code: 'fetch_failed',
        error: 'E2E 강제 재무제표 분석 실패 (resilience 테스트용)',
    };
}

/**
 * Cookie name an E2E test sets to force the next congress-trend submit to
 * return a transient failure instead of the cached fixture. Read server-side by
 * `submitCongressTrendAction` (only under `E2E_TEST=1`). The resilience spec
 * sets it, asserts the error fallback, then clears it so the retry recovers.
 */
export const E2E_FORCE_CONGRESS_ERROR_COOKIE = 'e2e_force_congress_error';

/** Fixed `{ status: 'cached' }` congress trend result for E2E runs. */
export function e2eCachedCongressTrend(): SubmitCongressTrendCached {
    return { status: 'cached', result: typedFixture.congressTrend };
}

/**
 * Deterministic transient-failure result for E2E resilience tests targeting the
 * congress trend analysis flow. Returned by `submitCongressTrendAction` (under
 * `E2E_TEST=1`) when `E2E_FORCE_CONGRESS_ERROR_COOKIE` is present.
 */
export function e2eForcedCongressError(): SubmitCongressTrendFetchError {
    return {
        status: 'error',
        code: 'fetch_failed',
        error: 'E2E 강제 congress 동향 분석 실패 (resilience 테스트용)',
    };
}

/**
 * Cookie name an E2E test sets to force the next investor-flows analysis to
 * return a transient failure instead of the cached fixture. Read server-side by
 * `runInvestorFlowsAction` (only under `E2E_TEST=1`).
 */
export const E2E_FORCE_INVESTOR_FLOWS_ERROR_COOKIE =
    'e2e_force_investor_flows_error';

/** Fixed `{ status: 'cached' }` investor-flows result for E2E runs. */
export function e2eCachedInvestorFlows(): RunInvestorFlowsAnalysisCached {
    return { status: 'cached', result: typedFixture.investorFlows };
}

/**
 * Deterministic transient-failure result for E2E resilience tests targeting the
 * investor-flows analysis flow. Returned by `runInvestorFlowsAction` (under
 * `E2E_TEST=1`) when `E2E_FORCE_INVESTOR_FLOWS_ERROR_COOKIE` is present.
 */
export function e2eForcedInvestorFlowsError(): RunInvestorFlowsAnalysisFetchError {
    return {
        status: 'error',
        code: 'fetch_failed',
        error: 'E2E 강제 수급 분석 실패 (resilience 테스트용)',
    };
}
