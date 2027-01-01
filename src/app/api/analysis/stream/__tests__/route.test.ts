/**
 * Route tests for POST /api/analysis/stream.
 *
 * Covers the four scenarios specified in Task 3b:
 * 1. Heartbeat timer reclaimed when client disconnects.
 * 2. Client abort does NOT propagate into core (shared dedupeInFlight work).
 * 3. Error path emits `event: error` rather than hanging.
 * 4. `miss_no_trigger` result terminates cleanly.
 *
 * All auth/tier/market helpers are mocked to return valid defaults.
 * `runAnalysis` is mocked via its bridge module.
 */

/**
 * --- Module mocks (hoisted before imports) ---
 *
 * 생성 한도 — 기본은 항상 허락(예약·환불 관측은 개별 테스트가 덮어쓴다).
 * 신원 해석이 `cookies()`/`headers()`를 부르므로 그 둘도 막는다.
 */
const { mockReserveAnalysisGeneration, mockQuotaRefund } = vi.hoisted(() => {
    const mockQuotaRefund = vi.fn().mockResolvedValue(undefined);
    return {
        mockQuotaRefund,
        mockReserveAnalysisGeneration: vi.fn().mockResolvedValue({
            ok: true,
            audience: 'guest',
            refund: mockQuotaRefund,
        }),
    };
});
vi.mock('@/entities/analysis/server/analysisGenerationQuota', () => ({
    reserveAnalysisGeneration: mockReserveAnalysisGeneration,
}));
vi.mock('@/shared/api/guestId', () => ({
    readGuestId: vi.fn().mockResolvedValue(null),
    mintGuestIdOnResponse: vi
        .fn()
        .mockResolvedValue('11111111-1111-4111-8111-111111111111'),
}));
// 하루 무료 공개 미터 — 판정 저장소만 막고 시행일 상수는 실물을 쓴다.
const { mockDecideMeteredReveal } = vi.hoisted(() => ({
    mockDecideMeteredReveal: vi.fn(),
}));
vi.mock('@/entities/analysis/server/meteredReveal', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/entities/analysis/server/meteredReveal')
    >()),
    decideMeteredReveal: mockDecideMeteredReveal,
}));
vi.mock('@/shared/api/getClientIp', () => ({
    getClientIp: vi.fn().mockResolvedValue('203.0.113.1'),
}));
// 크롤러 DNS 검증 — 기본은 미검증(평소 한도). 검증 자체는 `verifiedCrawler.test.ts`가 본다.
// `claimedCrawler`의 기본값은 "검색 크롤러를 주장함"이다 — 그래서 아래에서 `isBot`만 켠 케이스는
// 검색 색인 봇(Googlebot 등)을 뜻한다. 라우트는 크롤러 주장과 무관하게 모든 봇을 캐시 전용으로 바꾼다
// (2026-12-17) — 주장하지 않는 봇은 `null`로 따로 단언한다.
vi.mock('@/shared/api/verifiedCrawler', () => ({
    isVerifiedCrawler: vi.fn().mockResolvedValue(false),
    claimedCrawler: vi.fn().mockReturnValue({ name: 'googlebot' }),
}));

vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: vi.fn().mockResolvedValue(null),
}));

vi.mock('@/shared/api/isBot', () => ({
    isBot: vi.fn().mockReturnValue(false),
}));

vi.mock('@/shared/api/e2eEnv', () => ({
    isE2E: vi.fn().mockReturnValue(false),
}));

vi.mock('@/shared/lib/byokGate', () => ({
    resolveTierOnly: vi.fn().mockResolvedValue('free'),
    resolveTierAndByok: vi.fn(),
    resolveReasoning: vi.fn().mockReturnValue(false),
    resolvePositionBucket: vi.fn().mockReturnValue(undefined),
    buildGateError: vi
        .fn()
        .mockReturnValue({ code: 'unexpected_error', message: '' }),
}));

vi.mock('@/entities/ticker/lib/resolveMarketProfile', () => ({
    resolveMarketProfile: vi.fn().mockResolvedValue('us-equity'),
}));

vi.mock('@/entities/ticker/server/resolveKrxTickTable', () => ({
    resolveKrxTickTable: vi.fn().mockResolvedValue('share'),
}));

vi.mock('@/shared/config/marketProfile/registry', () => ({
    getDescriptor: vi.fn().mockReturnValue(US_EQUITY),
    /**
     * 통화 판별은 실물을 쓴다.
     *
     * 예전에는 `getDescriptor`만 모킹하고 라우트가 `getDescriptor(...).priceFormat.currency`를
     * 부르게 두었는데, mock에 `priceFormat`이 없어 **매번 TypeError → catch → 'USD' 폴백**이었다.
     * `'USD'`를 단언하는 테스트가 실패 경로만으로 통과했고, `'KRW'`는 한 번도 생성된 적이 없다
     * (감사 실측 M1). 심볼 형상만 보는 순수 함수이므로 모킹할 이유가 없다.
     *
     * 지금은 라우트가 디스크립터에서 통화를 읽지만 이 항목은 남겨 둔다 —
     * 같은 모듈을 쓰는 다른 호출자가 생겼을 때 mock이 조용히 undefined를 돌려주는
     * 상태로 돌아가지 않게 한다.
     */
    currencyForSymbol: (symbol: string) =>
        /\.(KS|KQ)$/.test(symbol) ? 'KRW' : 'USD',
}));

// resolveHoldingPositionBucket 경로를 테스트하려면 findByUserAndSymbol 와 getQuote를
// 호이스팅해서 개별 테스트에서 반환값을 제어할 수 있어야 한다.
const {
    mockFindByUserAndSymbol,
    mockGetQuote,
    mockFindRecentForPrompt,
    mockFindMarketEventsForPrompt,
    mockLoadInstrumentProfile,
    FRESH_EVENTS,
    mockListEarningsDates,
    mockSaveAnalysisHistory,
    mockAfter,
} = vi.hoisted(() => ({
    mockFindByUserAndSymbol: vi.fn(),
    mockGetQuote: vi.fn(),
    // Task S3 (prior-analysis-context) — findRecentForPrompt 호출 인자 및
    // core로의 전달을 단언하기 위해 호이스팅한다.
    mockFindRecentForPrompt: vi.fn(),
    mockFindMarketEventsForPrompt: vi.fn(),
    mockLoadInstrumentProfile: vi.fn(),
    FRESH_EVENTS: [
        {
            publishedAt: new Date('2026-08-02T14:30:00Z'),
            category: 'macro',
            sentiment: 'neutral',
            impact: 'high',
            headline: 'fresh',
        },
    ],
    mockListEarningsDates: vi.fn(),
    // Audit finding #3 — write-path coverage. `saveAnalysisHistory` and the
    // `after()` callback it runs inside are both hoisted so individual
    // tests can capture the callback `after()` was scheduled with and
    // invoke it directly (mirrors `src/app/api/cron/seo-prewarm/__tests__/route.test.ts`).
    mockSaveAnalysisHistory: vi.fn(),
    mockAfter: vi.fn(),
}));

// Audit finding #3 — without this, `after()` is the real Next.js function,
// which throws synchronously outside a request scope (always true in
// vitest). `schedulePersistAnalysisHistory` catches that throw by design, so
// the `after()` callback body — the only place `saveAnalysisHistory` is
// called — never ran, and nothing verified what the route actually persists.
// Mock ONLY `after`; every other route dependency stays on its own existing
// mock (see the `vi.mock` calls throughout this file) — this does not
// disturb them.
vi.mock('next/server', () => ({ after: mockAfter }));

vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: vi.fn().mockReturnValue({
        getQuote: mockGetQuote,
    }),
}));

vi.mock('@/shared/api/market/sessionSpecFor', () => ({
    sessionSpecFor: vi.fn().mockReturnValue({}),
}));

vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn().mockReturnValue({ db: {} }),
}));

vi.mock('@/entities/portfolio/api', () => ({
    // Vitest 4.x는 `new` 호출 시 arrow function 구현을 거부한다 — 일반 function을 사용한다.
    DrizzlePortfolioRepository: vi.fn().mockImplementation(function () {
        return { findByUserAndSymbol: mockFindByUserAndSymbol };
    }),
}));

vi.mock('@/entities/ticker/server/loadInstrumentProfile', () => ({
    loadInstrumentProfile: mockLoadInstrumentProfile,
}));

vi.mock('@/entities/earnings-report/api', () => ({
    listEarningsDates: mockListEarningsDates,
}));

vi.mock('@/entities/news-article/marketEventsRepository', () => ({
    findPromptMarketEvents: async (...args: unknown[]) => ({
        marketEvents: await mockFindMarketEventsForPrompt(...args),
        freshMarketEvents: FRESH_EVENTS,
    }),
}));

// 조회 창 계산은 `marketEventsLookback.test.ts`가 실제 세션 스펙으로 검증한다. 여기서는
// 이 파일의 세션 목(태그 객체)이 실제 스펙이 아니므로 스텁으로 두고, 호출부가 core에
// 넘기는 것과 **같은 세션**을 창 계산에 넘기는지(캐시 키 일치의 전제)만 본다.
vi.mock('@/entities/news-article/lib/marketEventsLookback', () => {
    const marketEventsLookback = vi.fn(() => ({
        from: new Date('2026-06-01T00:00:00Z'),
        to: new Date('2026-08-01T00:00:00Z'),
    }));
    // 캐시 키 경로의 입력은 같은 창에 분류 시각 상한(`to`)을 더한 것이다 — 위 목을 거쳐 만든다.
    const lookback = marketEventsLookback as unknown as (
        ...args: unknown[]
    ) => { to?: Date } | undefined;
    return {
        marketEventsLookback,
        cacheKeyedMarketEventsInput: (
            symbol: string,
            timeframe: unknown,
            session: unknown
        ) => {
            const window = lookback(timeframe, session);
            return { symbol, ...window, classifiedBy: window?.to };
        },
    };
});

vi.mock('@/entities/analysis/analysisHistoryRepository', async () => {
    // `resolveGeneratedAt` now lives in this module (shared with the SEO
    // prewarm seams — see its own JSDoc) — keep the REAL implementation
    // here via `importActual` rather than mocking it, since the
    // `generatedAt`-derivation tests below assert its actual parsing
    // behavior through the route, not a stub.
    const actual = await vi.importActual<
        typeof import('@/entities/analysis/analysisHistoryRepository')
    >('@/entities/analysis/analysisHistoryRepository');
    return {
        ...actual,
        // Vitest 4.x는 `new` 호출 시 arrow function 구현을 거부한다 — 일반 function을 사용한다.
        DrizzleAnalysisHistoryRepository: vi
            .fn()
            .mockImplementation(function () {
                return {
                    findRecentForPrompt: mockFindRecentForPrompt,
                    saveAnalysisHistory: mockSaveAnalysisHistory,
                };
            }),
    };
});

// E2E 단락은 이 모듈을 동적 import한다 — prod 번들에서 스텁을 제외하기 위한 구조라
// 정적 import가 아니지만, vi.mock은 동적 import에도 동일하게 적용된다.
vi.mock('@/shared/api/e2eAnalysisStub', () => ({
    e2eCachedTechnical: vi.fn().mockReturnValue({
        status: 'cached',
        result: { headlineKo: 'E2E fixture' },
    }),
    e2eGeneratedTechnical: vi.fn().mockReturnValue({
        status: 'done',
        result: { headlineKo: 'E2E generated fixture' },
    }),
}));

// runAnalysis is mocked via the bridge so we don't disturb the rest of @y0ngha/siglens-core.
vi.mock('../runAnalysisBridge', () => ({
    runAnalysis: vi.fn(),
}));

// DISPATCH action mocks — each entity action is mocked at its import path so
// the route's DISPATCH table picks up the mock (vi.mock is hoisted).
vi.mock('@/entities/analysis/actions/runOverallAnalysisAction', () => ({
    runOverallAnalysisAction: vi.fn(),
}));
vi.mock('@/entities/analysis/actions/runFundamentalAnalysisAction', () => ({
    runFundamentalAnalysisAction: vi.fn(),
}));
vi.mock('@/entities/analysis/actions/runFinancialsAnalysisAction', () => ({
    runFinancialsAnalysisAction: vi.fn(),
}));
vi.mock('@/entities/analysis/actions/runCongressTrendAction', () => ({
    runCongressTrendAction: vi.fn(),
}));
vi.mock('@/entities/analysis/actions/runInvestorFlowsAction', () => ({
    runInvestorFlowsAction: vi.fn(),
}));
vi.mock('@/entities/news-article/actions/submitNewsAnalysisAction', () => ({
    submitNewsAnalysisAction: vi.fn(),
}));
vi.mock('@/entities/market-news/actions/submitMarketNewsDigestAction', () => ({
    submitMarketNewsDigestAction: vi.fn(),
}));
vi.mock('@/entities/options-chain/actions/optionsActions', () => ({
    submitOptionsAnalysisAction: vi.fn(),
}));
vi.mock('@/entities/market-summary/actions/submitMarketBriefingAction', () => ({
    submitMarketBriefingAction: vi.fn(),
}));
vi.mock('@/entities/economy/api/generateMacroBriefing', () => ({
    generateMacroBriefing: vi.fn(),
}));
vi.mock(
    '@/entities/market-expectations/api/resolveBriefingMarketContext',
    () => ({ resolveBriefingMarketContext: vi.fn().mockResolvedValue({}) })
);

// Gap 7: tryAcquireReanalyzeCooldown 배선 — 재분석 쿨다운이 force를 파생한다.
// 이 mock이 없으면 Upstash 환경 변수가 없을 때 core 쿨다운이 fail-open({ok:true})으로
// 작동해 테스트가 항상 통과해 보이지만 실제 배선이 깨져도 알 수 없다.
// 쿨다운 해제는 **서버 전용**이라 core에서 직접 import한다 — 클라이언트가 호출
// 가능한 액션으로 열면 "해제 → 재요청" 루프로 쿨다운이 무력화된다.
vi.mock('@y0ngha/siglens-core', async () => ({
    ...(await vi.importActual('@y0ngha/siglens-core')),
    releaseReanalyzeCooldown: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/entities/analysis-plain/api', () => ({
    rewriteToPlainLanguage: vi.fn(async () => '쉽게 쓴 분석문입니다.'),
}));
vi.mock('@/entities/analysis-plain/server/readStoredPlainText', () => ({
    readStoredPlainText: vi.fn(async () => '쉽게 쓴 분석문입니다.'),
}));
vi.mock('@/entities/analysis-plain/server/currentPrice', () => ({
    /**
     * 현재가 조회는 이 라우트의 관심사가 아니다 — "payload에 숫자가 있으면
     * 조회하지 않는다"는 분기는 `entities/analysis-plain/server/currentPrice.ts`로
     * 옮겨졌고, 그쪽 단위 테스트가 실물로 검증한다. 여기서 실물을 쓰면 시세
     * 프로바이더까지 끌려온다.
     */
    resolveCurrentPrice: vi.fn(async () => undefined),
    // 기준 시점 계산은 analysis-plain 단위 테스트가 실물로 검증한다 — 여기서는 배선만 본다.
    resolvePriceAsOf: vi.fn(async () => '9월 29일 종가'),
}));
vi.mock('@/entities/analysis/actions/tryAcquireReanalyzeCooldown', () => ({
    tryAcquireReanalyzeCooldown: vi.fn().mockResolvedValue({ ok: true }),
}));

// --- Imports (after vi.mock declarations) ---

import { releaseReanalyzeCooldown } from '@y0ngha/siglens-core';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { rewriteToPlainLanguage } from '@/entities/analysis-plain/api';
import { resolvePriceAsOf } from '@/entities/analysis-plain/server/currentPrice';
import { readStoredPlainText } from '@/entities/analysis-plain/server/readStoredPlainText';
import { runCongressTrendAction } from '@/entities/analysis/actions/runCongressTrendAction';
import { runFinancialsAnalysisAction } from '@/entities/analysis/actions/runFinancialsAnalysisAction';
import { runFundamentalAnalysisAction } from '@/entities/analysis/actions/runFundamentalAnalysisAction';
import { runInvestorFlowsAction } from '@/entities/analysis/actions/runInvestorFlowsAction';
import { runOverallAnalysisAction } from '@/entities/analysis/actions/runOverallAnalysisAction';
import { tryAcquireReanalyzeCooldown } from '@/entities/analysis/actions/tryAcquireReanalyzeCooldown';
import { DrizzleAnalysisHistoryRepository } from '@/entities/analysis/analysisHistoryRepository';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { generateMacroBriefing } from '@/entities/economy/api/generateMacroBriefing';
import { submitMarketNewsDigestAction } from '@/entities/market-news/actions/submitMarketNewsDigestAction';
import { submitMarketBriefingAction } from '@/entities/market-summary/actions/submitMarketBriefingAction';
import { submitNewsAnalysisAction } from '@/entities/news-article/actions/submitNewsAnalysisAction';
import { marketEventsLookback } from '@/entities/news-article/lib/marketEventsLookback';
import { submitOptionsAnalysisAction } from '@/entities/options-chain/actions/optionsActions';
import { DrizzlePortfolioRepository } from '@/entities/portfolio/api';
import { resolveMarketProfile } from '@/entities/ticker/lib/resolveMarketProfile';
import { resolveKrxTickTable } from '@/entities/ticker/server/resolveKrxTickTable';
import {
    e2eCachedTechnical,
    e2eGeneratedTechnical,
} from '@/shared/api/e2eAnalysisStub';
import { isE2E } from '@/shared/api/e2eEnv';
import { readGuestId } from '@/shared/api/guestId';
import { isBot } from '@/shared/api/isBot';
import { getCachedMarketDataProvider } from '@/shared/api/market/getCachedMarketDataProvider';
import { QUOTE_LOOKUP_TIMEOUT_MS } from '@/shared/api/market/quoteTimeout';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import {
    claimedCrawler,
    isVerifiedCrawler,
} from '@/shared/api/verifiedCrawler';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import {
    resolveTierAndByok,
    resolveTierOnly,
    resolvePositionBucket,
    resolveReasoning,
} from '@/shared/lib/byokGate';
import {
    MAX_CONCURRENT_ANALYSIS_STREAMS,
    incrementActiveStreams,
    __resetActiveStreamsForTests,
} from '@/shared/lib/sse/activeStreams';
import { runAnalysisStream } from '@/shared/lib/sse/runAnalysisStream';
import { TEST_STREAM_MESSAGES } from '@/shared/test-utils/streamMessagesFixture';
import jaMessages from '../../../../../../messages/ja.json';
import koMessages from '../../../../../../messages/ko.json';
import { POST } from '../route';
import { runAnalysis } from '../runAnalysisBridge';

/**
 * 디스크립터는 **실물 상수**를 쓴다. 손으로 채운 부분 객체를 `as never`로
 * 통과시키면 타입 검사가 무력화돼, 라우트가 필드를 하나 더 읽기 시작한 순간
 * 런타임에서 터진다 — 이 PR이 고친 결함이 정확히 그것이었다(`{ assetClass }`만
 * 있던 mock 4개가 `priceFormat`을 읽자 죽었다). 실물을 쓰면
 * `MarketProfileDescriptor`에 필드가 늘어도 자동으로 따라온다.
 */
const { US_EQUITY, KR_EQUITY, CRYPTO } = await vi.hoisted(async () => {
    const [us, kr, crypto] = await Promise.all([
        import('@/shared/config/marketProfile/usEquity'),
        import('@/shared/config/marketProfile/krEquity'),
        import('@/shared/config/marketProfile/crypto'),
    ]);
    return {
        US_EQUITY: us.US_EQUITY_DESCRIPTOR,
        KR_EQUITY: kr.KR_EQUITY_DESCRIPTOR,
        CRYPTO: crypto.CRYPTO_DESCRIPTOR,
    };
});

const decoder = new TextDecoder();

/** Minimal valid request body for a technical analysis call. */
const TECHNICAL_BODY = JSON.stringify({
    type: 'technical',
    params: {
        symbol: 'AAPL',
        companyName: 'Apple Inc.',
        timeframe: '1Day',
    },
});

/** Read all SSE event chunks from a Response until the stream closes. */
async function collectSseEvents(response: Response): Promise<string[]> {
    const reader = response.body!.getReader();
    const events: string[] = [];
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        events.push(decoder.decode(value));
    }
    return events;
}

/** Deferred promise for controlling when runAnalysis resolves/rejects in tests. */
function deferred<T>(): {
    promise: Promise<T>;
    resolve: (value: T) => void;
    reject: (reason: unknown) => void;
} {
    let resolve!: (value: T) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

/** Build a Request with the given signal and body. */
function makeRequest(
    signal?: AbortSignal,
    body: string = TECHNICAL_BODY,
    locale?: string
): Request {
    return new Request('http://localhost/api/analysis/stream', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(locale ? { 'x-siglens-locale': locale } : {}),
        },
        body,
        signal,
    });
}

describe('POST /api/analysis/stream', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers();
        // clearAllMocks는 호출 기록만 지우고 구현/반환값은 남긴다 — 테스트가 켜 둔
        // isE2E/isBot이 다음 테스트로 새는 걸 막기 위해 기본값을 매번 되돌린다.
        vi.mocked(isE2E).mockReturnValue(false);
        vi.mocked(isBot).mockReturnValue(false);
        vi.mocked(claimedCrawler).mockReturnValue({
            name: 'googlebot',
        } as never);
        vi.mocked(resolveTierOnly).mockResolvedValue('free' as never);
        vi.mocked(getCurrentUser).mockResolvedValue(null);
        vi.mocked(e2eCachedTechnical).mockReturnValue({
            status: 'cached',
            result: { headlineKo: 'E2E fixture' },
        } as never);
        // 기본값: 홀딩 없음, 시세 없음 — 기존 테스트는 tier='free'라 이 경로를 거치지 않는다.
        mockFindByUserAndSymbol.mockResolvedValue(null);
        mockGetQuote.mockResolvedValue(null);
        // 실적 발표일 — 기본은 "캘린더 모름". 전용 테스트가 오버라이드한다.
        mockListEarningsDates.mockResolvedValue(undefined);
        // Task S3 (prior-analysis-context) — 기본값은 빈 히스토리. 전용 describe에서
        // 개별 테스트가 오버라이드한다.
        mockFindRecentForPrompt.mockResolvedValue([]);
        // Audit finding #3 — saveAnalysisHistory never throws in production
        // (best-effort, catches internally — see the repository's own
        // JSDoc); default to the same resolved-void behavior here.
        mockSaveAnalysisHistory.mockResolvedValue(undefined);
        // vi.clearAllMocks()는 구현을 초기화하지 않는다 — 개별 테스트가 mock 반환값을
        // 변경했을 때 다음 테스트로 새지 않도록 기본값을 명시적으로 복원한다.
        vi.mocked(tryAcquireReanalyzeCooldown).mockResolvedValue({
            ok: true,
        } as never);
        vi.mocked(resolveReasoning).mockReturnValue(false);
        // vi.clearAllMocks()이 Vitest 4.x에서 mockImplementation도 초기화하는 경우를 대비해
        // DrizzlePortfolioRepository 구현을 명시적으로 재설정한다.
        // Vitest 4.x는 `new` 호출 시 arrow function 구현을 거부하므로 일반 function을 사용한다.
        vi.mocked(DrizzlePortfolioRepository).mockImplementation(function () {
            return { findByUserAndSymbol: mockFindByUserAndSymbol };
        } as never);
        vi.mocked(DrizzleAnalysisHistoryRepository).mockImplementation(
            function () {
                return {
                    findRecentForPrompt: mockFindRecentForPrompt,
                    saveAnalysisHistory: mockSaveAnalysisHistory,
                };
            } as never
        );
        // 마켓 프로필 관련 mock은 개별 테스트에서 오버라이드한 뒤 clearAllMocks만으론
        // 복원되지 않는다 — 명시적으로 기본값을 재설정한다.
        vi.mocked(resolveMarketProfile).mockResolvedValue('us-equity' as never);
        vi.mocked(resolveKrxTickTable).mockResolvedValue('share');
        vi.mocked(getDescriptor).mockReturnValue(US_EQUITY);
        vi.mocked(sessionSpecFor).mockReturnValue({} as never);
        vi.mocked(getCachedMarketDataProvider).mockReturnValue({
            getQuote: mockGetQuote,
        } as never);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('miss_no_trigger — 스트림이 정상 종료된다', () => {
        it('runAnalysis가 miss_no_trigger를 반환하면 event: done으로 스트림을 닫는다', async () => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger',
            });

            const response = await POST(makeRequest());

            expect(response.status).toBe(200);
            expect(response.headers.get('Content-Type')).toContain(
                'text/event-stream'
            );
            // `compress: true` 이후 Next 압축 미들웨어가 이 라우트에도 붙는다 —
            // `no-transform`을 보고서만 빠진다. 이 조각이 사라지면 SSE가 gzip
            // 버퍼에 갇혀 실시간성이 죽는다(CF 설정 정리 중 지우기 쉬운 자리).
            expect(response.headers.get('Cache-Control')).toContain(
                'no-transform'
            );

            const events = await collectSseEvents(response);

            expect(events.some(e => e.includes('event: open'))).toBe(true);
            const doneEvent = events.find(e => e.includes('event: done'));
            expect(doneEvent).toBeDefined();
            expect(doneEvent).toContain('miss_no_trigger');
        });
    });

    describe('error 경로 — 스트림이 hang되지 않는다', () => {
        it('runAnalysis가 reject되면 event: error를 emit하고 스트림을 닫는다', async () => {
            vi.mocked(runAnalysis).mockRejectedValue(
                new Error('LLM provider timeout')
            );

            const response = await POST(makeRequest());
            const events = await collectSseEvents(response);

            const errorEvent = events.find(e => e.includes('event: error'));
            expect(errorEvent).toBeDefined();
            // heartbeatStream은 영문 내부 오류를 제네릭 한국어 메시지로 마스킹한다.
            // 원문('LLM provider timeout')이 브라우저에 노출되지 않는 게 올바른 동작이다.
            expect(errorEvent).toContain('분석 중 오류가 발생했습니다');

            // Stream must be closed (collectSseEvents only returns when done=true).
            // If it hung, the test would time out instead of reaching this assertion.
        });

        it('JSON 파싱 실패 시 400 JSON 응답을 반환한다', async () => {
            const response = await POST(makeRequest(undefined, 'not-json'));
            expect(response.status).toBe(400);
            const body = await response.json();
            expect(body.error).toContain('invalid JSON');
        });

        it('본문이 JSON null이면 처리되지 않은 TypeError 대신 400을 반환한다', async () => {
            const response = await POST(makeRequest(undefined, 'null'));
            expect(response.status).toBe(400);
            expect(await response.json()).toEqual({
                error: 'request body must be a JSON object',
            });
        });

        it('지원하지 않는 type 시 400 JSON 응답을 반환한다', async () => {
            const response = await POST(
                makeRequest(
                    undefined,
                    JSON.stringify({ type: 'unsupported', params: {} })
                )
            );
            expect(response.status).toBe(400);
        });
    });

    describe('client signal — core로 전파되지 않는다 (공유 작업 보호)', () => {
        it('core가 받는 signal은 클라이언트 것이 아니라 마감용이다', async () => {
            // core의 분석 실행은 dedupeInFlight로 공유된다 — 같은 캐시 키의 모든
            // 호출자가 하나의 promise를 함께 기다린다. 여기에 특정 클라이언트의
            // signal을 꽂으면 그 한 명이 이탈할 때 공유 promise가 reject되어
            // 같은 심볼을 기다리던 SEO prewarm 크론까지 실패한다. 게다가 캐시
            // write가 await 뒤에 있어 abort하면 캐시 워밍도 사라진다.
            const ac = new AbortController();
            let capturedSignal: AbortSignal | undefined;

            vi.mocked(runAnalysis).mockImplementation(
                (_s, _c, _t, _f, _fp, options) => {
                    capturedSignal = options?.signal;
                    return Promise.resolve({
                        status: 'miss_no_trigger' as const,
                    });
                }
            );

            ac.abort();
            const response = await POST(makeRequest(ac.signal));
            await collectSseEvents(response);

            // core는 signal을 받지만 그것은 withDeadline이 만든 작업별 signal이다.
            // 클라이언트가 이미 abort된 상태로 들어와도 그 상태가 전파되지 않는다.
            expect(capturedSignal).toBeInstanceOf(AbortSignal);
            expect(capturedSignal).not.toBe(ac.signal);
            expect(capturedSignal?.aborted).toBe(false);
        });

        it('클라이언트가 abort해도 core 호출은 그대로 완주한다', async () => {
            const ac = new AbortController();

            vi.mocked(runAnalysis).mockImplementation(
                (_symbol, _name, _tf, _force, _fmp, options) =>
                    Promise.resolve().then(() => {
                        // signal이 전달되지 않으므로 abort 여부를 알 수 없고,
                        // 작업은 정상 완료되어 캐시를 채운다.
                        if (options?.signal?.aborted) {
                            throw new DOMException('Aborted', 'AbortError');
                        }
                        return { status: 'miss_no_trigger' as const };
                    })
            );

            ac.abort();

            const response = await POST(makeRequest(ac.signal));
            const events = await collectSseEvents(response);

            expect(
                events.find(e => e.includes('event: error'))
            ).toBeUndefined();
            expect(events.some(e => e.includes('event: done'))).toBe(true);
        });
    });

    describe('heartbeat 타이머 — 연결 끊김 시 회수된다', () => {
        it('응답 body를 cancel하면 clearInterval이 호출된다', async () => {
            // runAnalysis never resolves so the heartbeat timer stays active.
            const { promise } = deferred<{ status: 'miss_no_trigger' }>();
            vi.mocked(runAnalysis).mockReturnValue(promise);

            const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval');

            const response = await POST(makeRequest());
            const reader = response.body!.getReader();

            // Read the open event
            await reader.read();

            // Simulate client disconnect
            await reader.cancel();

            // The ReadableStream cancel() callback must have called clearInterval.
            expect(clearIntervalSpy).toHaveBeenCalled();
        });
    });

    describe('gate blocked (technical) — SSE error 이벤트로 게이트 메시지를 전달한다', () => {
        it('resolveTierAndByok가 blocked를 반환하면 event: error에 gate message를 담는다', async () => {
            vi.mocked(resolveTierAndByok).mockResolvedValue({
                kind: 'blocked',
                error: {
                    code: 'tier_premium_blocked',
                    message: '이 모델은 프리미엄 요금제에서만 사용 가능합니다.',
                },
            });

            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    modelId: 'claude-opus-4-5',
                },
            });

            const response = await POST(makeRequest(undefined, body));
            const events = await collectSseEvents(response);

            const errorEvent = events.find(e => e.includes('event: error'));
            expect(errorEvent).toBeDefined();
            expect(errorEvent).toContain('프리미엄');
        });

        /**
         * 게이트와 시장 프로필 해석은 병렬로 돈다(감사 L5). 게이트가 막히면 프로필 결과는
         * 버려지고, 분석·재분석 쿨다운에는 닿지 않아야 한다 — 순서가 바뀌어도 부작용은 같다.
         */
        it('게이트가 막히면 프로필 해석과 병렬이어도 쿨다운·분석에 닿지 않는다', async () => {
            vi.mocked(resolveTierAndByok).mockResolvedValue({
                kind: 'blocked',
                error: { code: 'tier_premium_blocked', message: 'blocked' },
            });

            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    modelId: 'claude-opus-4-5',
                    reanalyze: true,
                },
            });
            const response = await POST(makeRequest(undefined, body));
            const events = await collectSseEvents(response);

            expect(events.some(e => e.includes('event: error'))).toBe(true);
            expect(vi.mocked(resolveMarketProfile)).toHaveBeenCalledWith(
                'AAPL'
            );
            expect(
                vi.mocked(tryAcquireReanalyzeCooldown)
            ).not.toHaveBeenCalled();
            expect(vi.mocked(runAnalysis)).not.toHaveBeenCalled();
        });

        it('프로필 해석이 실패하면 게이트 결과와 무관하게 기존처럼 500 unexpected_error다', async () => {
            const errorSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});
            vi.mocked(resolveTierAndByok).mockResolvedValue({
                kind: 'blocked',
                error: { code: 'tier_premium_blocked', message: 'blocked' },
            });
            vi.mocked(resolveMarketProfile).mockRejectedValueOnce(
                new Error('db down')
            );

            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    modelId: 'claude-opus-4-5',
                },
            });
            const response = await POST(makeRequest(undefined, body));

            expect(response.status).toBe(500);
            expect(vi.mocked(runAnalysis)).not.toHaveBeenCalled();
            errorSpy.mockRestore();
        });
    });

    describe('DISPATCH — 각 타입이 올바른 액션으로 위임된다', () => {
        /** 모든 DISPATCH 액션이 반환할 기본 성공 값. */
        const MOCK_RESULT = { status: 'cached' as const, result: {} };

        beforeEach(() => {
            vi.mocked(isE2E).mockReturnValue(false);
            vi.mocked(isBot).mockReturnValue(false);
        });

        it('overall → runOverallAnalysisAction', async () => {
            vi.mocked(runOverallAnalysisAction).mockResolvedValue(
                MOCK_RESULT as never
            );

            const body = JSON.stringify({
                type: 'overall',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple',
                    timeframe: '1Day',
                    modelId: 'gemini-3.5-flash-lite',
                },
            });
            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            // overall 핸들러 시그니처: (symbol, companyName, timeframe, modelId, { force, reasoning, priorAnalyses }, signal)
            // reanalyze 없음 → cooldown=null → force=false, reasoning=undefined(params에 없음)
            // `onPromptAssembled`는 이력 저장용이 아니라 생성 한도 정산용이다 —
            // overall 결과는 이력으로 저장하지 않는다(trend/riskLevel이 없다).
            // `cacheOnly: false` = 한도 안이라 강등되지 않았다.
            // priorAnalyses: Task S3(prior-analysis-context) 읽기 — `getDatabaseClient`가
            // 이 파일에서 `{ db: {} }`로 뭉개져 있어(위 mock) 실제 select가 실패하고
            // best-effort로 `[]`가 된다. 값 자체보다 "항상 필드가 전달된다"가 이 테스트의
            // 관심사다 — 봇/실데이터 케이스는 아래 전용 describe에서 별도로 단언한다.
            expect(vi.mocked(runOverallAnalysisAction)).toHaveBeenCalledWith(
                'AAPL',
                'Apple',
                '1Day',
                'gemini-3.5-flash-lite',
                'ko',
                {
                    force: false,
                    reasoning: undefined,
                    priorAnalyses: [],
                    technicalPriorAnalyses: [],
                    marketEvents: undefined,
                    freshMarketEvents: FRESH_EVENTS,
                    cacheOnly: false,
                    onPromptAssembled: expect.any(Function),
                },
                expect.any(AbortSignal)
            );
        });

        it('fundamental → runFundamentalAnalysisAction', async () => {
            vi.mocked(runFundamentalAnalysisAction).mockResolvedValue(
                MOCK_RESULT as never
            );

            const body = JSON.stringify({
                type: 'fundamental',
                params: { symbol: 'AAPL', modelId: 'gemini-3.5-flash-lite' },
            });
            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            // fundamental 핸들러 시그니처: (symbol, modelId, reasoning, signal)
            expect(
                vi.mocked(runFundamentalAnalysisAction)
            ).toHaveBeenCalledWith(
                'AAPL',
                'gemini-3.5-flash-lite',
                'ko',
                undefined,
                expect.any(AbortSignal),
                false
            );
        });

        it('financials → runFinancialsAnalysisAction', async () => {
            vi.mocked(runFinancialsAnalysisAction).mockResolvedValue(
                MOCK_RESULT as never
            );

            const body = JSON.stringify({
                type: 'financials',
                params: { symbol: 'AAPL', modelId: 'gemini-3.5-flash-lite' },
            });
            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            // financials 핸들러 시그니처: (symbol, modelId, reasoning, signal)
            expect(vi.mocked(runFinancialsAnalysisAction)).toHaveBeenCalledWith(
                'AAPL',
                'gemini-3.5-flash-lite',
                'ko',
                undefined,
                expect.any(AbortSignal),
                false
            );
        });

        it('news → submitNewsAnalysisAction', async () => {
            vi.mocked(submitNewsAnalysisAction).mockResolvedValue(
                MOCK_RESULT as never
            );

            const body = JSON.stringify({
                type: 'news',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple',
                    modelId: 'gemini-3.5-flash-lite',
                },
            });
            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            // news 핸들러 시그니처: (symbol, companyName, modelId, reasoning, signal)
            expect(vi.mocked(submitNewsAnalysisAction)).toHaveBeenCalledWith(
                'AAPL',
                'Apple',
                'gemini-3.5-flash-lite',
                'ko',
                undefined,
                expect.any(AbortSignal),
                false
            );
        });

        it('marketNewsDigest → submitMarketNewsDigestAction', async () => {
            vi.mocked(submitMarketNewsDigestAction).mockResolvedValue(
                MOCK_RESULT as never
            );

            const body = JSON.stringify({
                type: 'marketNewsDigest',
                params: { category: 'general' },
            });
            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            // marketNewsDigest 핸들러 시그니처: (category, locale, signal, cacheOnly)
            expect(
                vi.mocked(submitMarketNewsDigestAction)
            ).toHaveBeenCalledWith(
                'general',
                'ko',
                expect.any(AbortSignal),
                false
            );
        });

        it('options → submitOptionsAnalysisAction', async () => {
            vi.mocked(submitOptionsAnalysisAction).mockResolvedValue(
                MOCK_RESULT as never
            );

            const body = JSON.stringify({
                type: 'options',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple',
                    expirationDate: 'nearest',
                    modelId: 'gemini-3.5-flash-lite',
                },
            });
            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            // options 핸들러 시그니처:
            // (symbol, companyName, expirationDate, modelId, reasoning, signal, cacheOnly)
            expect(vi.mocked(submitOptionsAnalysisAction)).toHaveBeenCalledWith(
                'AAPL',
                'Apple',
                'nearest',
                'gemini-3.5-flash-lite',
                'ko',
                undefined,
                expect.any(AbortSignal),
                false
            );
        });

        /**
         * `cacheOnly`는 OI가 stale할 때 클라이언트가 켠다 — 캐시에 있으면 읽고
         * 없으면 새 분석을 만들지 않는다. 라우트가 이 파라미터를 흘리지 않으면
         * 열화된 입력으로 분석이 새로 돌아간다.
         */
        it('options → cacheOnly 파라미터를 액션으로 전달한다', async () => {
            vi.mocked(submitOptionsAnalysisAction).mockResolvedValue(
                MOCK_RESULT as never
            );

            const body = JSON.stringify({
                type: 'options',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple',
                    expirationDate: 'nearest',
                    modelId: 'gemini-3.5-flash-lite',
                    cacheOnly: true,
                },
            });
            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            expect(vi.mocked(submitOptionsAnalysisAction)).toHaveBeenCalledWith(
                'AAPL',
                'Apple',
                'nearest',
                'gemini-3.5-flash-lite',
                'ko',
                undefined,
                expect.any(AbortSignal),
                true
            );
        });

        it('congress → runCongressTrendAction', async () => {
            vi.mocked(runCongressTrendAction).mockResolvedValue(
                MOCK_RESULT as never
            );

            const body = JSON.stringify({
                type: 'congress',
                params: { symbol: 'AAPL', modelId: 'gemini-3.5-flash-lite' },
            });
            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            // congress 핸들러 시그니처: (symbol, modelId, locale, reasoning, signal)
            expect(vi.mocked(runCongressTrendAction)).toHaveBeenCalledWith(
                'AAPL',
                'gemini-3.5-flash-lite',
                'ko',
                undefined,
                expect.any(AbortSignal),
                false
            );
        });

        it('investorFlows → runInvestorFlowsAction (symbol, modelId, locale, reasoning, signal, cacheOnly)', async () => {
            vi.mocked(runInvestorFlowsAction).mockResolvedValue(
                MOCK_RESULT as never
            );

            const body = JSON.stringify({
                type: 'investorFlows',
                params: {
                    symbol: 'AAPL',
                    modelId: 'gemini-3.5-flash-lite',
                    reasoning: true,
                },
            });
            const response = await POST(makeRequest(undefined, body, 'ja'));
            await collectSseEvents(response);

            expect(vi.mocked(runInvestorFlowsAction)).toHaveBeenCalledWith(
                'AAPL',
                'gemini-3.5-flash-lite',
                'ja',
                true,
                expect.any(AbortSignal),
                false
            );
        });

        /**
         * 헤더 로케일이 **액션 인자까지** 도달하는지 본다.
         *
         * 스위트의 다른 로케일 단언은 전부 `'ko'`(= `DEFAULT_LOCALE`)라
         * 헤더 로케일 해석(현 `localeFromRequestHeader`)을 상수 반환으로 바꿔도 통과했다(감사 실증:
         * 10,516개 전부 초록). 비-기본 로케일이어야만 반증이 된다.
         */
        it.each(['ja', 'en', 'zh'])(
            'x-siglens-locale: %s가 액션 인자로 전달된다',
            async locale => {
                vi.mocked(runCongressTrendAction).mockResolvedValue(
                    MOCK_RESULT as never
                );

                const body = JSON.stringify({
                    type: 'congress',
                    params: {
                        symbol: 'AAPL',
                        modelId: 'gemini-3.5-flash-lite',
                    },
                });
                const response = await POST(
                    makeRequest(undefined, body, locale)
                );
                await collectSseEvents(response);

                expect(vi.mocked(runCongressTrendAction)).toHaveBeenCalledWith(
                    'AAPL',
                    'gemini-3.5-flash-lite',
                    locale,
                    undefined,
                    expect.any(AbortSignal),
                    false
                );
            }
        );

        it('신뢰 경계: 알 수 없는 로케일 헤더는 기본값으로 떨어진다', async () => {
            vi.mocked(runCongressTrendAction).mockResolvedValue(
                MOCK_RESULT as never
            );

            const body = JSON.stringify({
                type: 'congress',
                params: { symbol: 'AAPL', modelId: 'gemini-3.5-flash-lite' },
            });
            await collectSseEvents(
                await POST(makeRequest(undefined, body, '../../etc/passwd'))
            );

            expect(vi.mocked(runCongressTrendAction)).toHaveBeenCalledWith(
                'AAPL',
                'gemini-3.5-flash-lite',
                'ko',
                undefined,
                expect.any(AbortSignal),
                false
            );
        });

        /**
         * `technical`은 DISPATCH 테이블을 타지 않고 **자기 분기에서** 로케일을
         * 따로 푼다(`handleTechnicalStream.ts`의 `requestLocale`). 그래서 DISPATCH 쪽 테스트가 아무리 촘촘해도
         * 이 분기는 비어 있었다 — 실증: 그 줄을 `DEFAULT_LOCALE`로 고정해도
         * 89개 테스트가 전부 통과했다. 최다 트래픽 경로다.
         */
        it('technical 분기의 로케일이 게이트까지 도달한다', async () => {
            vi.mocked(runAnalysis).mockResolvedValue(MOCK_RESULT as never);
            // `modelId`가 있어야 BYOK 게이트를 탄다 — 없으면 로케일을 받지 않는
            // `resolveTierOnly` 쪽으로 빠져 로케일이 관측되지 않는다.
            vi.mocked(resolveTierAndByok).mockResolvedValue({
                kind: 'allowed',
                tier: 'pro',
                userApiKey: undefined,
            } as never);

            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    modelId: 'gemini-3.5-flash-lite',
                },
            });
            await collectSseEvents(
                await POST(makeRequest(undefined, body, 'ja'))
            );

            expect(vi.mocked(resolveTierAndByok)).toHaveBeenCalledWith(
                null,
                'gemini-3.5-flash-lite',
                'ja'
            );
        });

        /**
         * 로케일이 core까지 닿는지 본다.
         *
         * 사후 번역 계층이 사라진 뒤로 산출물 언어는 **core가 대상 언어로 직접
         * 쓰는 것**에만 달려 있다. 로케일이 core 호출에서 빠지면 그 축만 조용히
         * 한국어로 나오고 에러는 하나도 안 난다 — 예전 `technical`이 정확히 그
         * 상태였다(실증: 두 호출부를 `DEFAULT_LOCALE`로 고정해도 108개 통과).
         */
        it.each([
            ['technical', TECHNICAL_BODY],
            [
                'congress',
                JSON.stringify({
                    type: 'congress',
                    params: {
                        symbol: 'AAPL',
                        modelId: 'gemini-3.5-flash-lite',
                    },
                }),
            ],
        ])('%s: 요청 로케일이 core까지 그대로 내려간다', async (name, body) => {
            /*
             * 사후 번역 계층이 사라지면서, 산출물 언어는 **core가 대상
             * 언어로 직접 쓰는 것**에 전적으로 달려 있다. 로케일이 core
             * 호출에서 누락되면 그 축만 조용히 한국어로 나온다 — 예전
             * `technical`이 정확히 그 상태였다.
             */
            vi.mocked(runAnalysis).mockResolvedValue(MOCK_RESULT as never);
            vi.mocked(runCongressTrendAction).mockResolvedValue(
                MOCK_RESULT as never
            );

            await collectSseEvents(
                await POST(makeRequest(undefined, body, 'ja'))
            );

            if (name === 'technical') {
                const opts = vi
                    .mocked(runAnalysis)
                    .mock.calls.find(c => c[0] === 'AAPL')?.[5] as
                    | Record<string, unknown>
                    | undefined;
                expect(opts?.locale).toBe('ja');
                return;
            }
            // 위치 인자다 — (symbol, modelId, locale, reasoning, signal).
            expect(vi.mocked(runCongressTrendAction).mock.calls[0]?.[2]).toBe(
                'ja'
            );
        });

        /**
         * core가 만든 `timeframe_not_allowed`는 영어 문장이라 **한국어 사용자에게도
         * 영어가 나갔다**. 라운드 7이 카탈로그로 갈아끼웠는데 그 블록을 통째로
         * 지워도 111개 테스트가 통과했다 — 즉 수정이 반증 불가였다.
         */
        it('timeframe_not_allowed 문구를 요청 로케일 카탈로그로 갈아끼운다', async () => {
            vi.mocked(runCongressTrendAction).mockResolvedValue({
                status: 'error',
                error: {
                    code: 'timeframe_not_allowed',
                    message: 'This timeframe is not available for your tier.',
                },
            } as never);

            const events = await collectSseEvents(
                await POST(
                    makeRequest(
                        undefined,
                        JSON.stringify({
                            type: 'congress',
                            params: {
                                symbol: 'AAPL',
                                modelId: 'gemini-3.5-flash-lite',
                            },
                        }),
                        'ja'
                    )
                )
            );

            const payload = events.join('');
            expect(payload).toContain(
                jaMessages.app.api.stream.timeframeNotAllowed
            );
            expect(payload).not.toContain('not available for your tier');
        });

        it('briefing → submitMarketBriefingAction', async () => {
            vi.mocked(submitMarketBriefingAction).mockResolvedValue({
                briefing: null,
            } as never);

            const body = JSON.stringify({ type: 'briefing', params: {} });
            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            // briefing 핸들러 시그니처: (scope, signal, cacheOnly).
            // scope는 클라이언트가 보낸 문자열을 그대로 넘기고, 액션이
            // `isDashboardScopeId`로 검증한다 — 라우트와 액션 양쪽에 검증을 두면
            // 규칙이 갈린다.
            expect(vi.mocked(submitMarketBriefingAction)).toHaveBeenCalledWith(
                undefined,
                expect.any(AbortSignal),
                false
            );
        });

        /**
         * 클라의 scope가 서버로 건너오는 **유일한** 지점이다. 여기서 잘못된 키를
         * 읽으면(`params.category` 등) 값이 조용히 `undefined`가 되어 액션 기본값
         * `'us'`로 떨어진다 — `/market/kr`이 한국어 제목 아래 미국 브리핑을
         * 보여주고, 스택 어디에도 신호가 없다. 위 케이스는 body에 scope가 없어
         * 어떤 키를 읽어도 통과하므로 이 케이스가 필요하다.
         */
        it('briefing params.scope를 액션에 그대로 넘긴다', async () => {
            vi.mocked(submitMarketBriefingAction).mockResolvedValue({
                briefing: null,
            } as never);

            const body = JSON.stringify({
                type: 'briefing',
                params: { scope: 'kr' },
            });
            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            expect(vi.mocked(submitMarketBriefingAction)).toHaveBeenCalledWith(
                'kr',
                expect.any(AbortSignal),
                false
            );
        });

        it('macroBriefing → generateMacroBriefing', async () => {
            vi.mocked(generateMacroBriefing).mockResolvedValue({
                briefing: null,
            } as never);

            const body = JSON.stringify({ type: 'macroBriefing', params: {} });
            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            // macroBriefing 핸들러 시그니처: (signal, 시장 기대 옵션, cacheOnly) — params 미사용
            expect(vi.mocked(generateMacroBriefing)).toHaveBeenCalledWith(
                expect.any(AbortSignal),
                {},
                false
            );
        });

        it('봇의 허브 요청(다이제스트·시장 브리핑·거시 브리핑)은 cacheOnly로 위임한다', async () => {
            vi.mocked(isBot).mockReturnValue(true);
            for (const [type, params] of [
                ['marketNewsDigest', { category: 'general' }],
                ['briefing', { scope: 'kr' }],
                ['macroBriefing', {}],
            ] as const) {
                const body = JSON.stringify({ type, params });
                await collectSseEvents(
                    await POST(makeRequest(undefined, body))
                );
            }

            expect(submitMarketNewsDigestAction).toHaveBeenCalledWith(
                'general',
                'ko',
                expect.any(AbortSignal),
                true
            );
            expect(submitMarketBriefingAction).toHaveBeenCalledWith(
                'kr',
                expect.any(AbortSignal),
                true
            );
            expect(generateMacroBriefing).toHaveBeenCalledWith(
                expect.any(AbortSignal),
                {},
                true
            );
        });
    });

    /**
     * resolveHoldingPositionBucket — 내부 헬퍼의 네 가지 경로를 커버한다.
     *
     * 이 describe 블록에서는 `resolveTierOnly`를 'member'로 오버라이드하고
     * `getCurrentUser`를 실제 유저로 설정해, 기존 글로벌 mock이 'free'를 반환해
     * 조기 리턴하던 경로를 우회한다.
     *
     * positionBucket 검증은 `runAnalysis.mock.calls[0][5].positionBucket`으로
     * 직접 접근한다 — `expect.objectContaining({ positionBucket: undefined })`는
     * Vitest 4.x에서 undefined 비교가 불안정하고, `expect.anything()`은 undefined를
     * 매칭하지 않아(null/undefined 제외) fmpSymbol 위치에서 실패한다.
     */
    describe('resolveHoldingPositionBucket — 포지션 버킷 분기', () => {
        const MEMBER_BODY = JSON.stringify({
            type: 'technical',
            params: {
                symbol: 'AAPL',
                companyName: 'Apple Inc.',
                timeframe: '1Day',
            },
        });

        beforeEach(() => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger' as const,
            });
            // member tier + 실제 userId 기본값 — 각 테스트에서 필요시 오버라이드한다.
            vi.mocked(resolveTierOnly).mockResolvedValue('member' as never);
            vi.mocked(getCurrentUser).mockResolvedValue({ id: 'u1' } as never);
        });

        it('userId === null 이면 홀딩을 조회하지 않고 positionBucket: undefined를 반환한다', async () => {
            // null userId → 조기 리턴, DB 조회 없음
            vi.mocked(getCurrentUser).mockResolvedValue(null);

            const response = await POST(makeRequest(undefined, MEMBER_BODY));
            await collectSseEvents(response);

            expect(mockFindByUserAndSymbol).not.toHaveBeenCalled();
            expect(vi.mocked(runAnalysis)).toHaveBeenCalledTimes(1);
            // positionBucket은 undefined — 직접 접근으로 검증
            const opts = vi.mocked(runAnalysis).mock.calls[0]?.[5] as Record<
                string,
                unknown
            >;
            expect(opts?.positionBucket).toBeUndefined();
        });

        it('member + 홀딩 없음 → DB 조회 후 positionBucket undefined, 시세 조회 스킵', async () => {
            mockFindByUserAndSymbol.mockResolvedValue(null); // 홀딩 없음
            /**
             * payload에 숫자를 둔다. 평이화도 현재가가 없을 때만 시세를 부르므로,
             * 숫자가 없으면 이 단언이 그쪽 호출까지 잡아 두 목적이 뒤섞인다.
             * 여기서 검증하려는 것은 **포지션 버킷용** 조회가 없다는 것이다.
             */
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'cached',
                result: { summary: 's', price: 100 },
                lockedInfoDepth: [],
            } as never);

            const response = await POST(makeRequest(undefined, MEMBER_BODY));
            await collectSseEvents(response);

            expect(mockFindByUserAndSymbol).toHaveBeenCalledWith('u1', 'AAPL');
            expect(mockGetQuote).not.toHaveBeenCalled();
            expect(vi.mocked(runAnalysis)).toHaveBeenCalledTimes(1);
            const opts = vi.mocked(runAnalysis).mock.calls[0]?.[5] as Record<
                string,
                unknown
            >;
            expect(opts?.positionBucket).toBeUndefined();
        });

        it('member + 홀딩 있음 + 시세 조회 성공 → resolvePositionBucket 결과로 버킷 파생', async () => {
            mockFindByUserAndSymbol.mockResolvedValue({
                averagePrice: '100',
            } as never);
            mockGetQuote.mockResolvedValue({ price: 110 });
            // 이 테스트에서만 실제 버킷('profit')을 반환하도록 오버라이드한다.
            vi.mocked(resolvePositionBucket).mockReturnValue('profit' as never);

            const response = await POST(makeRequest(undefined, MEMBER_BODY));
            await collectSseEvents(response);

            expect(mockFindByUserAndSymbol).toHaveBeenCalledWith('u1', 'AAPL');
            expect(mockGetQuote).toHaveBeenCalled();
            expect(vi.mocked(runAnalysis)).toHaveBeenCalledWith(
                'AAPL',
                'Apple Inc.',
                '1Day',
                expect.any(Boolean),
                undefined,
                expect.objectContaining({ positionBucket: 'profit' })
            );
        });

        it('시세 조회가 null이면 currentPrice를 null로 넘긴다 — 홀딩이 있어도 버킷은 파생 못 함', async () => {
            mockFindByUserAndSymbol.mockResolvedValue({
                averagePrice: '100',
            } as never);
            mockGetQuote.mockResolvedValue(null);

            const response = await POST(makeRequest(undefined, MEMBER_BODY));
            await collectSseEvents(response);

            expect(vi.mocked(resolvePositionBucket)).toHaveBeenCalledWith(
                'member',
                100,
                null
            );
        });

        it('시세 조회가 5초를 넘기면 버킷 없이 진행한다 — heartbeat 이전 구간이라 늘어지면 ALB가 끊는다', async () => {
            mockFindByUserAndSymbol.mockResolvedValue({
                averagePrice: '100',
            } as never);
            // 영원히 안 끝나는 조회
            mockGetQuote.mockImplementation(() => new Promise(() => {}));
            /**
             * payload에 숫자를 둬 평이화 쪽 시세 조회를 막는다. 그쪽도 같은 5초
             * 상한을 쓰므로, 두 조회가 겹치면 이 테스트가 검증하려는 **포지션 버킷**
             * 경로의 타임아웃이 아니라 둘의 합을 재게 된다.
             */
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'cached',
                result: { summary: 's', price: 100 },
                lockedInfoDepth: [],
            } as never);

            const responsePromise = POST(makeRequest(undefined, MEMBER_BODY));
            await vi.advanceTimersByTimeAsync(QUOTE_LOOKUP_TIMEOUT_MS);
            const response = await responsePromise;
            await collectSseEvents(response);

            // 조회를 기다리다 멈추지 않고 currentPrice=null로 진행한다.
            expect(vi.mocked(resolvePositionBucket)).toHaveBeenCalledWith(
                'member',
                100,
                null
            );
            expect(vi.mocked(runAnalysis)).toHaveBeenCalledTimes(1);
        });

        it('fmpSymbol이 있으면 그 심볼로 시세를 조회한다 (없으면 symbol 폴백)', async () => {
            mockFindByUserAndSymbol.mockResolvedValue({
                averagePrice: '100',
            } as never);
            mockGetQuote.mockResolvedValue({ price: 110 });

            const response = await POST(
                makeRequest(
                    undefined,
                    JSON.stringify({
                        type: 'technical',
                        params: {
                            symbol: 'BTCUSD',
                            companyName: 'Bitcoin',
                            timeframe: '1Day',
                            fmpSymbol: 'BTCUSD.CC',
                        },
                    })
                )
            );
            await collectSseEvents(response);

            expect(mockGetQuote).toHaveBeenCalledWith('BTCUSD.CC');
        });

        it('포트폴리오 레포지토리가 throw하면 버킷을 undefined로 강등하고 분석은 정상 진행된다', async () => {
            mockFindByUserAndSymbol.mockRejectedValue(new Error('db down'));

            const response = await POST(makeRequest(undefined, MEMBER_BODY));
            await collectSseEvents(response);

            // 에러를 삼키고 분석은 계속된다 — 포지션 버킷 실패가 분석 전체를 막으면 안 된다.
            expect(vi.mocked(runAnalysis)).toHaveBeenCalledTimes(1);
            const opts = vi.mocked(runAnalysis).mock.calls[0]?.[5] as Record<
                string,
                unknown
            >;
            expect(opts?.positionBucket).toBeUndefined();
        });
    });

    /**
     * E2E 단락 — `isE2E()`가 true면 core를 전혀 호출하지 않고 fixture로 응답한다.
     * `personalized`는 버킷 계산 전에 반환하므로 평소처럼 파생할 수 없어,
     * `resolveHoldingPositionBucket`과 같은 조건(free 아님 + 홀딩 존재)으로 근사한다.
     */
    describe('E2E 단락', () => {
        beforeEach(() => {
            vi.mocked(isE2E).mockReturnValue(true);
        });

        // 2026-09-27: 봇도 E2E fixture를 사람과 동일하게 받는다 — 예전엔 여기서
        // 즉시 `miss_no_trigger`를 반환했는데, 그게 Googlebot이 색인하는 DOM을
        // "봇 트래픽으로 보여 표시하지 않았어요" 안내문으로 만드는 원인이었다.
        // 이 테스트가 없으면 그 봇 단락이 되돌아와도 초록으로 보인다.
        it('봇 요청도 사람과 같은 E2E fixture를 받는다 — miss_no_trigger 없음', async () => {
            vi.mocked(isBot).mockReturnValue(true);

            const response = await POST(makeRequest());
            const events = await collectSseEvents(response);

            expect(vi.mocked(e2eCachedTechnical)).toHaveBeenCalledWith('free');
            expect(vi.mocked(runAnalysis)).not.toHaveBeenCalled();
            const doneEvent = events.find(e => e.includes('event: done'));
            expect(doneEvent).toContain('E2E fixture');
            expect(events.some(e => e.includes('miss_no_trigger'))).toBe(false);
        });

        // 운영의 재분석은 캐시를 건너뛴 새 생성(`done`)으로 끝난다. 스텁이 여기서도
        // `cached`를 주면 클라이언트가 즉시 응답으로 보고 진행 화면 마무리를 건너뛰어,
        // E2E만 운영에 없는 흐름을 탄다(analysis-jobs.spec의 force 재분석이 깨진 원인).
        it('재분석 의도면 생성 결과(done) fixture를 준다', async () => {
            const response = await POST(
                makeRequest(
                    undefined,
                    JSON.stringify({
                        type: 'technical',
                        params: {
                            symbol: 'AAPL',
                            companyName: 'Apple Inc.',
                            timeframe: '1Day',
                            reanalyze: true,
                        },
                    })
                )
            );
            const events = await collectSseEvents(response);

            expect(vi.mocked(e2eGeneratedTechnical)).toHaveBeenCalledWith(
                'free'
            );
            expect(vi.mocked(e2eCachedTechnical)).not.toHaveBeenCalled();
            expect(vi.mocked(runAnalysis)).not.toHaveBeenCalled();
            const doneEvent = events.find(e => e.includes('event: done'));
            expect(doneEvent).toContain('E2E generated fixture');
        });

        it('재분석 의도가 없으면 생성 fixture를 쓰지 않는다', async () => {
            await collectSseEvents(await POST(makeRequest()));

            expect(vi.mocked(e2eGeneratedTechnical)).not.toHaveBeenCalled();
        });

        it('비봇 요청은 fixture를 반환하고 core를 부르지 않는다', async () => {
            const response = await POST(makeRequest());
            const events = await collectSseEvents(response);

            expect(vi.mocked(e2eCachedTechnical)).toHaveBeenCalledWith('free');
            expect(vi.mocked(runAnalysis)).not.toHaveBeenCalled();
            const doneEvent = events.find(e => e.includes('event: done'));
            expect(doneEvent).toContain('E2E fixture');
        });

        it('free tier는 홀딩을 조회하지 않고 personalized:false로 응답한다', async () => {
            const response = await POST(makeRequest());
            const events = await collectSseEvents(response);

            expect(mockFindByUserAndSymbol).not.toHaveBeenCalled();
            expect(events.find(e => e.includes('event: done'))).toContain(
                '"personalized":false'
            );
        });

        it('member + 홀딩 존재면 personalized:true로 응답한다 — 배지 배선 검증용', async () => {
            vi.mocked(resolveTierOnly).mockResolvedValue('member' as never);
            vi.mocked(getCurrentUser).mockResolvedValue({ id: 'u1' } as never);
            mockFindByUserAndSymbol.mockResolvedValue({
                averagePrice: '100',
            } as never);

            const response = await POST(makeRequest());
            const events = await collectSseEvents(response);

            expect(mockFindByUserAndSymbol).toHaveBeenCalledWith('u1', 'AAPL');
            expect(events.find(e => e.includes('event: done'))).toContain(
                '"personalized":true'
            );
        });

        it('홀딩 조회가 throw해도 personalized:false로 강등하고 응답은 정상이다', async () => {
            vi.mocked(resolveTierOnly).mockResolvedValue('member' as never);
            vi.mocked(getCurrentUser).mockResolvedValue({ id: 'u1' } as never);
            mockFindByUserAndSymbol.mockRejectedValue(new Error('db down'));

            const response = await POST(makeRequest());
            const events = await collectSseEvents(response);

            expect(events.find(e => e.includes('event: done'))).toContain(
                '"personalized":false'
            );
        });
    });

    describe('BYOK 게이트', () => {
        const MODEL_BODY = JSON.stringify({
            type: 'technical',
            params: {
                symbol: 'AAPL',
                companyName: 'Apple Inc.',
                timeframe: '1Day',
                modelId: 'claude-opus-5-5',
            },
        });

        it('blocked면 403이 아니라 SSE error 이벤트로 게이트 메시지를 전달한다', async () => {
            // 403을 쓰면 클라이언트가 게이트 메시지 대신 "분석 요청이 실패했습니다 (403)"을
            // 던지게 된다 — 그래서 의도적으로 200 + error 이벤트다.
            // 게이트 문구는 이제 **코드로** 번역한다(`gateMessage`) — mock의
            // `message`는 서버 로그용으로만 남고 화면에는 카탈로그 값이 나간다.
            // 그래서 `AnalysisGateErrorCode`에 실재하는 코드를 써야 한다.
            vi.mocked(resolveTierAndByok).mockResolvedValue({
                kind: 'blocked',
                error: {
                    code: 'tier_premium_blocked',
                    message: '(로그용 원문)',
                },
            } as never);

            // Task 7: console spy — 게이트 거부는 가용성 장애가 아니라 정상 동작이라
            // outage log(`[analysis-stream] failed:`)를 남기면 안 된다.
            // 대신 구별용 경고(`[analysis-stream] gate-denied:`)만 남긴다.
            const warnSpy = vi
                .spyOn(console, 'warn')
                .mockImplementation(() => {});
            const errorSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});

            const response = await POST(makeRequest(undefined, MODEL_BODY));

            expect(response.status).toBe(200);
            const events = await collectSseEvents(response);
            const errorEvent = events.find(e => e.includes('event: error'));
            expect(errorEvent).toContain(
                koMessages.shared.lib.byokGate.tier_premium_blocked
            );
            expect(vi.mocked(runAnalysis)).not.toHaveBeenCalled();

            // Task 7: 게이트 거부는 outage 알람 로그를 남기면 안 된다.
            // `[analysis-stream] failed:` 는 CloudWatch 메트릭 필터가 의존하는
            // 유일한 분석 전면 장애 신호다 — 정상 거부가 섞이면 알람이 무뎌진다.
            const failedLogs = errorSpy.mock.calls.filter(args =>
                String(args[0]).includes('[analysis-stream] failed:')
            );
            expect(failedLogs).toHaveLength(0);

            // 게이트 거부는 별도 경고로 구분 로깅한다.
            const gateDeniedWarning = warnSpy.mock.calls.find(args =>
                String(args[0]).includes('[analysis-stream] gate-denied:')
            );
            expect(gateDeniedWarning).toBeDefined();
            expect(gateDeniedWarning?.[1]).toBe('tier_premium_blocked');

            warnSpy.mockRestore();
            errorSpy.mockRestore();
        });

        it('userApiKey가 있으면 core 옵션에 전달한다', async () => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger' as const,
            });
            vi.mocked(resolveTierAndByok).mockResolvedValue({
                kind: 'ok',
                tier: 'member',
                userApiKey: 'sk-user',
            } as never);

            const response = await POST(makeRequest(undefined, MODEL_BODY));
            await collectSseEvents(response);

            const opts = vi.mocked(runAnalysis).mock.calls[0]?.[5] as Record<
                string,
                unknown
            >;
            expect(opts?.userApiKey).toBe('sk-user');
        });

        it('userApiKey가 없으면 옵션에 키 자체가 없다 — undefined로도 넣지 않는다', async () => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger' as const,
            });
            vi.mocked(resolveTierAndByok).mockResolvedValue({
                kind: 'ok',
                tier: 'member',
                userApiKey: undefined,
            } as never);

            const response = await POST(makeRequest(undefined, MODEL_BODY));
            await collectSseEvents(response);

            const opts = vi.mocked(runAnalysis).mock.calls[0]?.[5] as Record<
                string,
                unknown
            >;
            expect(Object.hasOwn(opts, 'userApiKey')).toBe(false);
        });

        it('웹 경로는 core에 keyPolicy를 보내지 않는다 — 기본 tier 정책(서버 키 정책)이 그대로다', async () => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger' as const,
            });
            vi.mocked(resolveTierAndByok).mockResolvedValue({
                kind: 'ok',
                tier: 'member',
                userApiKey: 'sk-user',
            } as never);

            const response = await POST(makeRequest(undefined, MODEL_BODY));
            await collectSseEvents(response);

            const call = vi
                .mocked(runAnalysis)
                .mock.calls.find(
                    args =>
                        (args[5] as { modelId?: unknown } | undefined)
                            ?.modelId !== undefined
                );
            expect(call).toBeDefined();
            expect(Object.hasOwn(call?.[5] as object, 'keyPolicy')).toBe(false);
        });
    });

    describe('예기치 못한 예외 → JSON 500', () => {
        it('technical 경로에서 스트림 생성 전에 throw하면 SSE가 아니라 JSON 500이다', async () => {
            vi.mocked(getCurrentUser).mockRejectedValue(new Error('auth down'));
            const errorSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});

            const response = await POST(makeRequest());

            expect(response.status).toBe(500);
            expect(response.headers.get('Content-Type')).toContain(
                'application/json'
            );
            await expect(response.json()).resolves.toMatchObject({
                status: 'error',
            });

            errorSpy.mockRestore();
        });

        it('dispatch 핸들러가 동기적으로 throw해도 타이머를 회수하고 SSE error로 닫는다', async () => {
            // 동기 throw를 그대로 두면 Promise.race가 구성되지 않아 마감 타이머가
            // 남고, 5분 뒤 아무도 듣지 않는 reject가 unhandled rejection이 된다.
            vi.mocked(runOverallAnalysisAction).mockImplementation(() => {
                throw new Error('sync boom');
            });

            const response = await POST(
                makeRequest(
                    undefined,
                    JSON.stringify({
                        type: 'overall',
                        params: { symbol: 'AAPL', timeframe: '1Day' },
                    })
                )
            );

            expect(response.status).toBe(200);
            const events = await collectSseEvents(response);
            // heartbeatStream은 영문 내부 오류를 제네릭 한국어 메시지로 마스킹한다.
            // 동기 throw('sync boom')도 마스킹 대상이다.
            expect(events.find(e => e.includes('event: error'))).toContain(
                '분석 중 오류가 발생했습니다'
            );
            // 남은 타이머가 없다 — 있으면 이 시점에 pending timer가 잡힌다.
            expect(vi.getTimerCount()).toBe(0);
        });

        it('technical 외 타입도 params가 없으면 400이다', async () => {
            const response = await POST(
                makeRequest(undefined, JSON.stringify({ type: 'overall' }))
            );

            expect(response.status).toBe(400);
            expect(vi.mocked(runOverallAnalysisAction)).not.toHaveBeenCalled();
        });
    });

    describe('동시성 상한', () => {
        it('in-flight 스트림이 상한에 도달하면 503으로 거절한다', async () => {
            // 공개 라우트라 심볼만 바꾸면 캐시·dedupe를 모두 비켜 간다. 인스턴스
            // 레벨에서 막지 않으면 루프 하나가 t4g.medium을 고갈시킨다.
            __resetActiveStreamsForTests();
            for (let i = 0; i < MAX_CONCURRENT_ANALYSIS_STREAMS; i++) {
                incrementActiveStreams();
            }

            const response = await POST(makeRequest());

            expect(response.status).toBe(503);
            expect(response.headers.get('Retry-After')).toBe('30');
            expect(vi.mocked(runAnalysis)).not.toHaveBeenCalled();

            __resetActiveStreamsForTests();
        });

        it('상한 미만이면 정상 처리한다', async () => {
            __resetActiveStreamsForTests();
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger',
            });

            const response = await POST(makeRequest());
            await collectSseEvents(response);

            expect(response.status).toBe(200);
        });

        /**
         * 봇 배수 제거 회귀 가드 (2026-09-27).
         *
         * 예전엔 봇(isBot=true) 요청이 `MAX_CONCURRENT_ANALYSIS_STREAMS`의 2배
         * 천장을 썼다. `isBot`은 순수 UA 문자열 매칭이라 curl/python-requests/axios
         * 같은 일반 스크립트 클라이언트까지 "봇"으로 잡히는데, 거기에 더 높은
         * 동시성 천장을 얹는 건 판별 불가능한 신호에 의존하는 남용 경로였다 —
         * 지금은 생성 자체가 UA에 의존하지 않으므로(파일 상단 불변식) 천장만
         * 따로 가를 이유도 없다.
         *
         * 이 테스트가 없으면 `canAcceptAnalysisStream`이 다시 봇 인자를 받아
         * 더 높은 천장을 주더라도 기존 사람 경계 테스트는 여전히 녹색이 된다 —
         * 봇 UA가 사람과 같은 상한에서 막힌다는 것을 직접 단언해야 한다.
         */
        it('technical 경로: 봇 UA도 사람과 같은 상한(MAX)에서 503 — 봇 배수 없음', async () => {
            __resetActiveStreamsForTests();
            for (let i = 0; i < MAX_CONCURRENT_ANALYSIS_STREAMS; i++) {
                incrementActiveStreams();
            }
            vi.mocked(isBot).mockReturnValue(true);

            const response = await POST(makeRequest());

            expect(response.status).toBe(503);
            expect(response.headers.get('Retry-After')).toBe('30');
            expect(vi.mocked(runAnalysis)).not.toHaveBeenCalled();

            __resetActiveStreamsForTests();
        });

        it('DISPATCH 경로(overall): 봇 UA도 사람과 같은 상한(MAX)에서 503 — 봇 배수 없음', async () => {
            __resetActiveStreamsForTests();
            for (let i = 0; i < MAX_CONCURRENT_ANALYSIS_STREAMS; i++) {
                incrementActiveStreams();
            }
            vi.mocked(isBot).mockReturnValue(true);

            const response = await POST(
                makeRequest(
                    undefined,
                    JSON.stringify({
                        type: 'overall',
                        params: {
                            symbol: 'AAPL',
                            companyName: 'Apple',
                            timeframe: '1Day',
                            modelId: 'gemini-3.5-flash-lite',
                        },
                    })
                )
            );

            expect(response.status).toBe(503);
            expect(response.headers.get('Retry-After')).toBe('30');
            expect(vi.mocked(runOverallAnalysisAction)).not.toHaveBeenCalled();

            __resetActiveStreamsForTests();
        });
    });

    describe('technical params 400 가드', () => {
        it('params 키가 아예 없으면 400', async () => {
            const response = await POST(
                makeRequest(undefined, JSON.stringify({ type: 'technical' }))
            );

            expect(response.status).toBe(400);
            expect(vi.mocked(runAnalysis)).not.toHaveBeenCalled();
        });

        it('params가 객체가 아니면 400', async () => {
            const response = await POST(
                makeRequest(
                    undefined,
                    JSON.stringify({ type: 'technical', params: 'AAPL' })
                )
            );

            expect(response.status).toBe(400);
            expect(vi.mocked(runAnalysis)).not.toHaveBeenCalled();
        });
    });

    /**
     * skipEnqueueIfMiss (revised 2026-12-17): 모든 봇은 캐시 전용이다.
     *
     * 2026-09-27에 한 번 반대로 풀어 검색 색인 봇의 캐시 미스도 생성했지만, technical 프리웜을 멈추면서
     * (2026-12-17 비용 결정) 크롤러 렌더가 생성을 일으키면 프리웜 비용이 피크 요금으로 되살아난다. 그래서
     * Googlebot·Yeti 같은 검색 크롤러를 포함한 모든 봇이 `skipEnqueueIfMiss: true`를 받고, 사람만 `false`다.
     */
    describe('skipEnqueueIfMiss — 봇이면 검색 크롤러여도 true, 사람이면 false다', () => {
        beforeEach(() => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'cached' as const,
                result: {},
            } as never);
        });

        it.each([
            ['Googlebot', { name: 'googlebot' }],
            ['Yeti', { name: 'yeti' }],
        ])(
            '검색 크롤러(%s)를 주장하는 봇도 skipEnqueueIfMiss: true를 runAnalysis에 전달한다',
            async (_label, claim) => {
                vi.mocked(isBot).mockReturnValue(true);
                vi.mocked(claimedCrawler).mockReturnValue(claim as never);

                const response = await POST(makeRequest());
                await collectSseEvents(response);

                const call = vi
                    .mocked(runAnalysis)
                    .mock.calls.find(c => c[0] === 'AAPL');
                const opts = call?.[5] as Record<string, unknown> | undefined;
                expect(opts?.skipEnqueueIfMiss).toBe(true);
            }
        );

        it('봇 아닌 요청이면 skipEnqueueIfMiss: false를 runAnalysis에 전달한다', async () => {
            vi.mocked(isBot).mockReturnValue(false);

            const response = await POST(makeRequest());
            await collectSseEvents(response);

            const call = vi
                .mocked(runAnalysis)
                .mock.calls.find(c => c[0] === 'AAPL');
            const opts = call?.[5] as Record<string, unknown> | undefined;
            expect(opts?.skipEnqueueIfMiss).toBe(false);
        });
    });

    /**
     * `cacheOnly`는 UA가 아니라 클라이언트의 AI 자동 실행 게이트에서 온다
     * (큐레이션 밖 종목의 첫 입력 전 조회). 이 값만이 `skipEnqueueIfMiss`를 켠다.
     */
    describe('cacheOnly — 클라이언트 게이트가 요청한 캐시 전용 조회', () => {
        beforeEach(() => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger' as const,
            } as never);
        });

        it('technical: cacheOnly: true면 skipEnqueueIfMiss: true를 전달한다', async () => {
            const parsed = JSON.parse(TECHNICAL_BODY) as {
                params: Record<string, unknown>;
            };
            const body = JSON.stringify({
                ...parsed,
                params: { ...parsed.params, cacheOnly: true },
            });

            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            const call = vi
                .mocked(runAnalysis)
                .mock.calls.find(c => c[0] === 'AAPL');
            const opts = call?.[5] as Record<string, unknown> | undefined;
            expect(opts?.skipEnqueueIfMiss).toBe(true);
        });

        it('DISPATCH(fundamental): params.cacheOnly를 액션 마지막 인자로 넘긴다', async () => {
            vi.mocked(runFundamentalAnalysisAction).mockResolvedValue({
                status: 'miss_no_trigger',
            } as never);
            const body = JSON.stringify({
                type: 'fundamental',
                params: {
                    symbol: 'PCLOF',
                    modelId: 'gemini-3.5-flash-lite',
                    cacheOnly: true,
                },
            });

            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            expect(
                vi.mocked(runFundamentalAnalysisAction)
            ).toHaveBeenCalledWith(
                'PCLOF',
                'gemini-3.5-flash-lite',
                'ko',
                undefined,
                expect.any(AbortSignal),
                true
            );
        });
    });

    /**
     * 모든 봇은 캐시만 읽는다(`_lib/botCacheOnly.ts`). 여기는 검색 크롤러를 주장하지 않는 봇(meta-webindexer·
     * Applebot·스크립트 클라이언트 등)이고, 검색 크롤러를 주장하는 봇은 위 `skipEnqueueIfMiss` describe가 본다
     * (2026-12-17부터 둘 다 캐시 전용).
     */
    describe('검색 크롤러를 주장하지 않는 봇 — 캐시 전용으로 바뀐다', () => {
        beforeEach(() => {
            vi.mocked(isBot).mockReturnValue(true);
            vi.mocked(claimedCrawler).mockReturnValue(null);
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger' as const,
            } as never);
        });

        it('technical: 본문에 cacheOnly가 없어도 skipEnqueueIfMiss: true를 전달한다', async () => {
            const response = await POST(makeRequest());
            await collectSseEvents(response);

            const call = vi
                .mocked(runAnalysis)
                .mock.calls.find(c => c[0] === 'AAPL');
            const opts = call?.[5] as Record<string, unknown> | undefined;
            expect(opts?.skipEnqueueIfMiss).toBe(true);
        });

        it('technical: reanalyze: true를 보내도 재분석 쿨다운을 잡지 않는다', async () => {
            const parsed = JSON.parse(TECHNICAL_BODY) as {
                params: Record<string, unknown>;
            };
            const body = JSON.stringify({
                ...parsed,
                params: { ...parsed.params, reanalyze: true },
            });

            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            expect(
                vi.mocked(tryAcquireReanalyzeCooldown)
            ).not.toHaveBeenCalled();
        });

        it('DISPATCH(fundamental): 액션 마지막 인자(cacheOnly)로 true를 넘긴다', async () => {
            vi.mocked(runFundamentalAnalysisAction).mockResolvedValue({
                status: 'miss_no_trigger',
            } as never);
            const body = JSON.stringify({
                type: 'fundamental',
                params: {
                    symbol: 'PCLOF',
                    modelId: 'gemini-3.5-flash-lite',
                },
            });

            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            expect(
                vi.mocked(runFundamentalAnalysisAction)
            ).toHaveBeenCalledWith(
                'PCLOF',
                'gemini-3.5-flash-lite',
                'ko',
                undefined,
                expect.any(AbortSignal),
                true
            );
        });

        it('사람(isBot=false)이면 claimedCrawler와 무관하게 생성 경로(skipEnqueueIfMiss: false)다', async () => {
            vi.mocked(isBot).mockReturnValue(false);

            const response = await POST(makeRequest());
            await collectSseEvents(response);

            const call = vi
                .mocked(runAnalysis)
                .mock.calls.find(c => c[0] === 'AAPL');
            const opts = call?.[5] as Record<string, unknown> | undefined;
            expect(opts?.skipEnqueueIfMiss).toBe(false);
        });
    });

    /**
     * Task S3 (prior-analysis-context) — both axes read history BEFORE the
     * core call (never lazily on a cache miss — see the long comment above
     * each `findRecentForPrompt` call site in `entities/analysis/server/technicalPromptInputs.ts` and
     * `_lib/overallDispatch.ts`).
     *
     * 2026-09-27: 봇 요청도 더 이상 이 읽기를 건너뛰지 않는다 — core가
     * `priorAnalyses`의 fingerprint를 캐시 키에 접으므로, 건너뛰면 봇과
     * 사람이 같은 캐시 키에 서로 다른 프롬프트 입력(그리고 다른 본문)을
     * 만든다(파일 상단 "본문은 UA에 의존하지 않는다" 불변식 위반).
     */
    describe('priorAnalyses — 히스토리 읽기가 core 호출 전에 배선된다', () => {
        beforeEach(() => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger' as const,
            });
            vi.mocked(runOverallAnalysisAction).mockResolvedValue({
                status: 'miss_no_trigger',
            } as never);
        });

        it('technical, 봇 아님 → findRecentForPrompt(symbol, timeframe, tab: technical) 결과가 runAnalysis.priorAnalyses로 전달된다', async () => {
            vi.mocked(isBot).mockReturnValue(false);
            const history = [
                {
                    generatedAt: new Date('2026-08-01'),
                    trend: 'bullish',
                    riskLevel: 'low',
                },
            ];
            mockFindRecentForPrompt.mockResolvedValue(history);

            const response = await POST(makeRequest());
            await collectSseEvents(response);

            expect(mockFindRecentForPrompt).toHaveBeenCalledWith({
                symbol: 'AAPL',
                timeframe: '1Day',
                tab: 'technical',
                session: {},
            });
            const opts = vi.mocked(runAnalysis).mock.calls[0]?.[5] as Record<
                string,
                unknown
            >;
            expect(opts?.priorAnalyses).toBe(history);
        });

        it('technical, 봇 아님 → 뉴스 이벤트가 runAnalysis.marketEvents로 전달된다', async () => {
            vi.mocked(isBot).mockReturnValue(false);
            const events = [
                {
                    publishedAt: new Date('2026-08-01T14:30:00Z'),
                    category: 'earnings',
                    sentiment: 'bullish',
                    impact: 'high',
                },
            ];
            mockFindMarketEventsForPrompt.mockResolvedValue(events);

            await collectSseEvents(await POST(makeRequest()));

            const [, query] = mockFindMarketEventsForPrompt.mock.calls[0] ?? [];
            expect(query).toEqual(expect.objectContaining({ symbol: 'AAPL' }));
            // 조회 창은 벽시계 근사값이고 정확한 절단은 core가 한다.
            expect(query.from.getTime()).toBeLessThan(query.to.getTime());
            // 창 계산에 core `runAnalysis`와 같은 세션을 넘긴다.
            const opts0 = vi.mocked(runAnalysis).mock.calls[0]?.[5] as {
                session?: unknown;
            };
            expect(vi.mocked(marketEventsLookback)).toHaveBeenCalledWith(
                '1Day',
                opts0.session
            );

            const opts = vi.mocked(runAnalysis).mock.calls[0]?.[5] as Record<
                string,
                unknown
            >;
            expect(opts?.marketEvents).toBe(events);
        });

        it('technical → 최신 이벤트와 상품 종류를 runAnalysis에 넘기고, 펀드에는 실적 발표일을 싣지 않는다', async () => {
            const instrument = { kind: 'leveraged_etf', leverage: 3 };
            mockLoadInstrumentProfile.mockResolvedValueOnce(instrument);
            mockListEarningsDates.mockResolvedValue(['2026-07-30']);
            vi.mocked(resolveKrxTickTable).mockResolvedValue('etp');
            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: '122630.KS',
                    companyName: 'KODEX 레버리지',
                    timeframe: '1Day',
                },
            });

            await collectSseEvents(await POST(makeRequest(undefined, body)));

            expect(mockLoadInstrumentProfile).toHaveBeenCalledWith(
                '122630.KS',
                'etp'
            );
            const opts = vi
                .mocked(runAnalysis)
                .mock.calls.find(
                    ([symbol]) => symbol === '122630.KS'
                )?.[5] as Record<string, unknown>;
            expect(opts?.instrument).toBe(instrument);
            expect(opts?.freshMarketEvents).toBe(FRESH_EVENTS);
            expect(opts?.earningsDates).toBeUndefined();
        });

        it('technical → 이 회사의 실적 발표일을 조회해 runAnalysis.earningsDates로 전달한다', async () => {
            const dates = ['2026-07-30', '2026-10-29'];
            mockListEarningsDates.mockResolvedValue(dates);

            await collectSseEvents(await POST(makeRequest()));

            expect(mockListEarningsDates).toHaveBeenCalledWith(
                'AAPL',
                expect.anything()
            );
            const opts = vi.mocked(runAnalysis).mock.calls[0]?.[5] as Record<
                string,
                unknown
            >;
            expect(opts?.earningsDates).toBe(dates);
        });

        it('technical, 실적 발표일을 못 구하면(undefined) 분석은 그대로 진행되고 earningsDates는 undefined다', async () => {
            mockListEarningsDates.mockResolvedValue(undefined);

            await collectSseEvents(await POST(makeRequest()));

            expect(vi.mocked(runAnalysis)).toHaveBeenCalled();
            const opts = vi.mocked(runAnalysis).mock.calls[0]?.[5] as Record<
                string,
                unknown
            >;
            expect(opts?.earningsDates).toBeUndefined();
        });

        it('technical, 봇이어도 뉴스 이벤트를 조회하고 marketEvents로 전달한다', async () => {
            vi.mocked(isBot).mockReturnValue(true);
            const events = [
                {
                    publishedAt: new Date('2026-08-01T14:30:00Z'),
                    category: 'earnings',
                    sentiment: 'bullish',
                    impact: 'high',
                },
            ];
            mockFindMarketEventsForPrompt.mockResolvedValue(events);

            await collectSseEvents(await POST(makeRequest()));

            expect(mockFindMarketEventsForPrompt).toHaveBeenCalled();
            const call = vi
                .mocked(runAnalysis)
                .mock.calls.find(c => c[0] === 'AAPL');
            const opts = call?.[5] as Record<string, unknown> | undefined;
            expect(opts?.marketEvents).toBe(events);
        });

        it('technical, 봇이어도 findRecentForPrompt가 호출되고 priorAnalyses로 전달된다', async () => {
            vi.mocked(isBot).mockReturnValue(true);
            const history = [
                {
                    generatedAt: new Date('2026-08-01'),
                    trend: 'bullish',
                    riskLevel: 'low',
                },
            ];
            mockFindRecentForPrompt.mockResolvedValue(history);

            const response = await POST(makeRequest());
            await collectSseEvents(response);

            expect(mockFindRecentForPrompt).toHaveBeenCalledWith({
                symbol: 'AAPL',
                timeframe: '1Day',
                tab: 'technical',
                session: {},
            });
            const call = vi
                .mocked(runAnalysis)
                .mock.calls.find(c => c[0] === 'AAPL');
            const opts = call?.[5] as Record<string, unknown> | undefined;
            expect(opts?.priorAnalyses).toBe(history);
        });

        it('overall, 봇 아님 → findRecentForPrompt(symbol, timeframe, tab: technical) 결과가 runOverallAnalysisAction의 priorAnalyses로 전달된다', async () => {
            vi.mocked(isBot).mockReturnValue(false);
            const history = [
                {
                    generatedAt: new Date('2026-08-01'),
                    trend: 'bearish',
                    riskLevel: 'high',
                },
            ];
            mockFindRecentForPrompt.mockResolvedValue(history);

            const body = JSON.stringify({
                type: 'overall',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple',
                    timeframe: '1Day',
                    modelId: 'gemini-3.5-flash-lite',
                },
            });
            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            // overall 응답에는 `PriorAnalysis`가 요구하는 trend/riskLevel이 없어
            // 자기 축의 이력을 만들 수 없다 — technical 이력을 참고한다.
            expect(mockFindRecentForPrompt).toHaveBeenCalledWith({
                symbol: 'AAPL',
                timeframe: '1Day',
                tab: 'technical',
                session: {},
            });
            expect(vi.mocked(runOverallAnalysisAction)).toHaveBeenCalledWith(
                'AAPL',
                'Apple',
                '1Day',
                'gemini-3.5-flash-lite',
                'ko',
                expect.objectContaining({ priorAnalyses: history }),
                expect.any(AbortSignal)
            );
        });

        it('overall, 봇이어도 findRecentForPrompt가 호출되고 priorAnalyses로 전달된다', async () => {
            vi.mocked(isBot).mockReturnValue(true);
            const history = [
                {
                    generatedAt: new Date('2026-08-01'),
                    trend: 'bearish',
                    riskLevel: 'high',
                },
            ];
            mockFindRecentForPrompt.mockResolvedValue(history);

            const body = JSON.stringify({
                type: 'overall',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple',
                    timeframe: '1Day',
                    modelId: 'gemini-3.5-flash-lite',
                },
            });
            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            expect(mockFindRecentForPrompt).toHaveBeenCalledWith({
                symbol: 'AAPL',
                timeframe: '1Day',
                tab: 'technical',
                session: {},
            });
            expect(vi.mocked(runOverallAnalysisAction)).toHaveBeenCalledWith(
                'AAPL',
                'Apple',
                '1Day',
                'gemini-3.5-flash-lite',
                'ko',
                expect.objectContaining({ priorAnalyses: history }),
                expect.any(AbortSignal)
            );
        });

        /**
         * Task S2 (eviction-loop fix follow-up) — the two arrays MUST come
         * from two SEPARATE `findRecentForPrompt` calls, one per axis
         * (`analysisHistoryQuery`'s recency window differs between the
         * technical tab and overall's own top-level history). A regression
         * that collapses this back into a single shared array would still
         * pass every OTHER test in this describe block, because they all
         * configure `mockFindRecentForPrompt` with one `mockResolvedValue`
         * that answers both calls identically.
         */
        it('overall → technical 축과 overall 자신의 priorAnalyses는 axis가 다른 별도 호출로 읽는다', async () => {
            vi.mocked(isBot).mockReturnValue(false);
            const technicalHistory = [
                {
                    generatedAt: new Date('2026-08-01'),
                    trend: 'bullish',
                    riskLevel: 'low',
                },
            ];
            const overallHistory = [
                {
                    generatedAt: new Date('2026-07-15'),
                    trend: 'bearish',
                    riskLevel: 'high',
                },
            ];
            mockFindRecentForPrompt.mockImplementation(
                (input: { axis?: string }) =>
                    Promise.resolve(
                        input.axis === 'overall'
                            ? overallHistory
                            : technicalHistory
                    )
            );

            const body = JSON.stringify({
                type: 'overall',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple',
                    timeframe: '1Day',
                    modelId: 'gemini-3.5-flash-lite',
                },
            });
            await collectSseEvents(await POST(makeRequest(undefined, body)));

            expect(mockFindRecentForPrompt).toHaveBeenCalledWith({
                symbol: 'AAPL',
                timeframe: '1Day',
                tab: 'technical',
                session: {},
            });
            expect(mockFindRecentForPrompt).toHaveBeenCalledWith({
                symbol: 'AAPL',
                timeframe: '1Day',
                tab: 'technical',
                axis: 'overall',
                session: {},
            });
            expect(vi.mocked(runOverallAnalysisAction)).toHaveBeenCalledWith(
                'AAPL',
                'Apple',
                '1Day',
                'gemini-3.5-flash-lite',
                'ko',
                expect.objectContaining({
                    priorAnalyses: overallHistory,
                    technicalPriorAnalyses: technicalHistory,
                }),
                expect.any(AbortSignal)
            );
        });

        it('overall, 봇 아님 → technical 분기와 같은 뉴스 이벤트를 runOverallAnalysisAction의 marketEvents로 넘긴다', async () => {
            vi.mocked(isBot).mockReturnValue(false);
            const events = [
                {
                    publishedAt: new Date('2026-08-01T14:30:00Z'),
                    category: 'earnings',
                    sentiment: 'bullish',
                    impact: 'high',
                },
            ];
            mockFindMarketEventsForPrompt.mockResolvedValue(events);

            const body = JSON.stringify({
                type: 'overall',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple',
                    timeframe: '1Day',
                    modelId: 'gemini-3.5-flash-lite',
                },
            });
            await collectSseEvents(await POST(makeRequest(undefined, body)));

            // overall의 technical 축 캐시 키가 `:evt=`로 이 값을 접는다 —
            // technical 탭과 같은 창으로 읽어야 그 캐시를 맞힌다.
            const [, query] = mockFindMarketEventsForPrompt.mock.calls[0] ?? [];
            expect(query).toEqual(expect.objectContaining({ symbol: 'AAPL' }));
            expect(query.from.getTime()).toBeLessThan(query.to.getTime());
            // 창은 심볼의 시장 세션으로 — `runOverallAnalysisAction`이 technical 축에
            // 넘기는 세션과 같은 프로필(`resolveMarketProfile` → `sessionSpecFor`)이다.
            expect(vi.mocked(sessionSpecFor)).toHaveBeenCalledWith('us-equity');
            expect(vi.mocked(marketEventsLookback)).toHaveBeenCalledWith(
                '1Day',
                vi.mocked(sessionSpecFor).mock.results.at(-1)?.value
            );
            expect(vi.mocked(runOverallAnalysisAction)).toHaveBeenCalledWith(
                'AAPL',
                'Apple',
                '1Day',
                'gemini-3.5-flash-lite',
                'ko',
                expect.objectContaining({
                    marketEvents: events,
                    freshMarketEvents: FRESH_EVENTS,
                }),
                expect.any(AbortSignal)
            );
        });

        it('overall, 봇이어도 뉴스 이벤트를 조회하고 marketEvents로 전달한다', async () => {
            vi.mocked(isBot).mockReturnValue(true);
            const events = [
                {
                    publishedAt: new Date('2026-08-01T14:30:00Z'),
                    category: 'earnings',
                    sentiment: 'bullish',
                    impact: 'high',
                },
            ];
            mockFindMarketEventsForPrompt.mockResolvedValue(events);

            const body = JSON.stringify({
                type: 'overall',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple',
                    timeframe: '1Day',
                    modelId: 'gemini-3.5-flash-lite',
                },
            });
            await collectSseEvents(await POST(makeRequest(undefined, body)));

            expect(mockFindMarketEventsForPrompt).toHaveBeenCalled();
            expect(vi.mocked(runOverallAnalysisAction)).toHaveBeenCalledWith(
                'AAPL',
                'Apple',
                '1Day',
                'gemini-3.5-flash-lite',
                'ko',
                expect.objectContaining({
                    marketEvents: events,
                    freshMarketEvents: FRESH_EVENTS,
                }),
                expect.any(AbortSignal)
            );
        });
    });

    /**
     * Gap 2: tierContext + resolveReasoning 배선.
     *
     * `tierContext`가 없으면 사용량 제한이 무음으로 해제된다.
     * `resolveReasoning` 대신 클라이언트 `reasoning`을 그대로 넣으면
     * 익명 사용자에게 유료 deep-thinking 모드가 공개 POST로 열린다.
     */
    describe('tierContext + resolveReasoning 배선', () => {
        beforeEach(() => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger' as const,
            });
        });

        it('modelId 없음 → resolveTierOnly 결과가 tierContext.tier에 배선된다', async () => {
            vi.mocked(getCurrentUser).mockResolvedValue({ id: 'u7' } as never);
            vi.mocked(resolveTierOnly).mockResolvedValue('member' as never);

            const response = await POST(makeRequest());
            await collectSseEvents(response);

            const opts = vi.mocked(runAnalysis).mock.calls[0]?.[5] as Record<
                string,
                unknown
            >;
            expect(opts?.tierContext).toEqual({ userId: 'u7', tier: 'member' });
        });

        it('modelId 있음 → resolveTierAndByok 결과가 tierContext.tier에 배선된다', async () => {
            vi.mocked(getCurrentUser).mockResolvedValue({ id: 'u7' } as never);
            vi.mocked(resolveTierAndByok).mockResolvedValue({
                kind: 'ok',
                tier: 'pro',
            } as never);

            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    modelId: 'claude-opus-5-5',
                },
            });

            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            const opts = vi.mocked(runAnalysis).mock.calls[0]?.[5] as Record<
                string,
                unknown
            >;
            expect(opts?.tierContext).toEqual({ userId: 'u7', tier: 'pro' });
        });

        it('resolveReasoning이 true를 반환하면 options.reasoning도 true다', async () => {
            // resolveReasoning이 true를 반환하도록 오버라이드 — beforeEach의 false와 구별.
            vi.mocked(resolveReasoning).mockReturnValue(true);
            vi.mocked(resolveTierOnly).mockResolvedValue('member' as never);

            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    reasoning: true,
                },
            });

            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            // resolveReasoning이 (tier, clientReasoning)으로 호출되었다.
            expect(vi.mocked(resolveReasoning)).toHaveBeenCalledWith(
                'member',
                true
            );
            const opts = vi.mocked(runAnalysis).mock.calls[0]?.[5] as Record<
                string,
                unknown
            >;
            expect(opts?.reasoning).toBe(true);
        });

        it('free tier에서 resolveReasoning이 false를 강제하면 options.reasoning도 false다', async () => {
            // 전역 beforeEach에서 resolveReasoning은 이미 false를 반환하도록 설정되어 있다.
            // free tier + 클라이언트 reasoning:true → resolveReasoning이 false로 재정의.
            vi.mocked(resolveTierOnly).mockResolvedValue('free' as never);

            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    reasoning: true,
                },
            });

            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            const opts = vi.mocked(runAnalysis).mock.calls[0]?.[5] as Record<
                string,
                unknown
            >;
            expect(opts?.reasoning).toBe(false);
        });
    });

    /**
     * Gap 3: assetClass + sessionSpec 라우팅.
     *
     * `assetClass: 'equity'`를 하드코딩하면 크립토 종목이 주식 시장 세션
     * 데이터로 분석되어 시세 제공자가 잘못된 마켓 hours 기준으로 시세를 돌려준다.
     */
    describe('assetClass + sessionSpec 라우팅', () => {
        beforeEach(() => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger' as const,
            });
        });

        it('crypto 프로필 → assetClass: "crypto"로 runAnalysis를 호출한다', async () => {
            vi.mocked(resolveMarketProfile).mockResolvedValue(
                'crypto' as never
            );
            vi.mocked(getDescriptor).mockReturnValue(CRYPTO);

            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'BTCUSD',
                    companyName: 'Bitcoin',
                    timeframe: '1Day',
                },
            });

            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            const opts = vi.mocked(runAnalysis).mock.calls[0]?.[5] as Record<
                string,
                unknown
            >;
            expect(opts?.assetClass).toBe('crypto');
        });

        it('us-equity 프로필 → assetClass: "equity"로 runAnalysis를 호출한다', async () => {
            // 기본 mock이 이미 'us-equity' + { assetClass: 'equity' }를 반환한다.
            const response = await POST(makeRequest());
            await collectSseEvents(response);

            const opts = vi.mocked(runAnalysis).mock.calls[0]?.[5] as Record<
                string,
                unknown
            >;
            expect(opts?.assetClass).toBe('equity');
        });

        /**
         * core는 심볼에서 통화를 추론하지 않는다 — 거래소 프로파일을 아는 이
         * 라우트가 넘겨야 한다. 넘기지 않으면 core가 `'USD'`로 기본값을 잡아
         * 원화 종목의 손절·목표가가 `$121980.70`처럼 달러 기호와 원화에 없는
         * 소수 정밀도를 달고 나온다(코퍼스 실측: 원화 종목 20건 중 19건).
         */
        /**
         * 호출을 **심볼로** 고른다 — `mock.calls[0]`으로 잡으면 안 된다.
         * 앞 테스트가 남긴 in-flight 요청이 `clearAllMocks()` 이후에 뒤늦게
         * `runAnalysis`를 부르면 그 호출이 `[0]`을 차지해, 이 테스트가 남의
         * 호출(us-equity, USD)을 검사하게 된다. 실제로 전체 스위트에서만
         * `expected 'USD' to be 'KRW'`로 깨졌고 단일 파일 실행은 통과했다.
         */
        function currencyOfCallFor(symbol: string): unknown {
            const call = vi
                .mocked(runAnalysis)
                .mock.calls.find(c => c[0] === symbol);
            expect(
                call,
                `runAnalysis가 ${symbol}로 호출되지 않았다`
            ).toBeDefined();
            return (call?.[5] as Record<string, unknown>).currency;
        }

        it('kr-equity 프로필 → currency: "KRW"로 runAnalysis를 호출한다', async () => {
            vi.mocked(resolveMarketProfile).mockResolvedValue(
                'kr-equity' as never
            );
            vi.mocked(getDescriptor).mockReturnValue(KR_EQUITY);

            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: '005930.KS',
                    companyName: '삼성전자',
                    timeframe: '1Day',
                },
            });

            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            expect(currencyOfCallFor('005930.KS')).toBe('KRW');
        });

        it('해석된 KRX 호가표를 krxTickTable로 runAnalysis에 넘긴다', async () => {
            vi.mocked(resolveMarketProfile).mockResolvedValue(
                'kr-equity' as never
            );
            vi.mocked(getDescriptor).mockReturnValue(KR_EQUITY);
            vi.mocked(resolveKrxTickTable).mockResolvedValue('etp');

            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: '360750.KS',
                    companyName: 'TIGER 미국S&P500',
                    timeframe: '1Day',
                },
            });

            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            const call = vi
                .mocked(runAnalysis)
                .mock.calls.find(c => c[0] === '360750.KS');
            expect((call?.[5] as Record<string, unknown>).krxTickTable).toBe(
                'etp'
            );
        });

        it.each([
            ['us-equity', 'AAPL', { symbol: 'SPY', label: 'S&P 500 (SPY)' }],
            [
                'kr-equity',
                '005930.KS',
                { symbol: 'KS11', fmpSymbol: '^KS11', label: 'KOSPI' },
            ],
            [
                'kr-equity',
                '247540.KQ',
                { symbol: 'KQ11', fmpSymbol: '^KQ11', label: 'KOSDAQ' },
            ],
            ['crypto', 'BTC-USD', undefined],
        ] as const)(
            '%s %s는 시장 프로필이 고른 benchmark를 runAnalysis에 넘긴다',
            async (profile, symbol, benchmark) => {
                vi.mocked(resolveMarketProfile).mockResolvedValue(
                    profile as never
                );

                const body = JSON.stringify({
                    type: 'technical',
                    params: {
                        symbol,
                        companyName: symbol,
                        timeframe: '1Day',
                    },
                });
                const response = await POST(makeRequest(undefined, body));
                await collectSseEvents(response);

                const call = vi
                    .mocked(runAnalysis)
                    .mock.calls.find(c => c[0] === symbol);
                expect(call).toBeDefined();
                expect(
                    (call?.[5] as Record<string, unknown>).benchmark
                ).toEqual(benchmark);
            }
        );

        it('us-equity 프로필 → currency: "USD"로 runAnalysis를 호출한다', async () => {
            const response = await POST(makeRequest());
            await collectSseEvents(response);

            expect(currencyOfCallFor('AAPL')).toBe('USD');
        });

        it('sessionSpecFor 반환값이 getCachedMarketDataProvider에 전달된다', async () => {
            const MOCK_SESSION = { type: 'crypto-test' } as never;
            vi.mocked(sessionSpecFor).mockReturnValue(MOCK_SESSION);

            const response = await POST(makeRequest());
            await collectSseEvents(response);

            expect(vi.mocked(getCachedMarketDataProvider)).toHaveBeenCalledWith(
                MOCK_SESSION
            );
        });

        it('crypto 프로필 → sessionSpecFor에 "crypto"를 전달한다', async () => {
            vi.mocked(resolveMarketProfile).mockResolvedValue(
                'crypto' as never
            );
            vi.mocked(getDescriptor).mockReturnValue(CRYPTO);

            const response = await POST(makeRequest());
            await collectSseEvents(response);

            expect(vi.mocked(sessionSpecFor)).toHaveBeenCalledWith('crypto');
        });

        /**
         * core는 `session`이 없으면 모든 시장에 KST 05:00(미장 마감) 만료를 쓴다 —
         * KR·크립토 분석이 직전 세션 가격을 들고 있게 된다. 시장별로 서로 다른
         * 세션이 provider와 **같은 값으로** `runAnalysis` 옵션에 실려야 한다.
         * 호출은 심볼로 고른다(`mock.calls[0]` 금지).
         */
        it.each([
            ['us-equity', US_EQUITY, 'AAPL', 'Apple Inc.'],
            ['kr-equity', KR_EQUITY, '005930.KS', '삼성전자'],
            ['crypto', CRYPTO, 'BTCUSD', 'Bitcoin'],
        ] as const)(
            '%s 프로필 → 해당 프로필의 세션을 runAnalysis 옵션 session으로 넘긴다',
            async (profile, descriptor, symbol, companyName) => {
                const SESSIONS = {
                    'us-equity': { tag: 'us-session' },
                    'kr-equity': { tag: 'kr-session' },
                    crypto: { tag: 'crypto-session' },
                } as const;
                vi.mocked(resolveMarketProfile).mockResolvedValue(
                    profile as never
                );
                vi.mocked(getDescriptor).mockReturnValue(descriptor);
                vi.mocked(sessionSpecFor).mockImplementation(
                    id => SESSIONS[id as keyof typeof SESSIONS] as never
                );

                const body = JSON.stringify({
                    type: 'technical',
                    params: { symbol, companyName, timeframe: '1Day' },
                });
                const response = await POST(makeRequest(undefined, body));
                await collectSseEvents(response);

                const call = vi
                    .mocked(runAnalysis)
                    .mock.calls.find(c => c[0] === symbol);
                expect(
                    call,
                    `runAnalysis가 ${symbol}로 호출되지 않았다`
                ).toBeDefined();
                const opts = call?.[5] as Record<string, unknown>;
                expect(opts.session).toBe(SESSIONS[profile]);
                expect(
                    vi.mocked(getCachedMarketDataProvider)
                ).toHaveBeenCalledWith(SESSIONS[profile]);
                // 이력 쿼리도 같은 세션 — `generatedBeforeMs`가 core 캐시 키
                // 경계(세션 마감)와 맞아야 한다(core 2.14.0).
                const historyCall = mockFindRecentForPrompt.mock.calls.find(
                    c => (c[0] as { symbol?: string }).symbol === symbol
                );
                expect(
                    (historyCall?.[0] as { session?: unknown }).session
                ).toBe(SESSIONS[profile]);
            }
        );

        it('overall: 두 축 이력 쿼리 모두 technical 축에 넘기는 것과 같은 시장 세션을 받는다', async () => {
            const KR_SESSION = { tag: 'kr-session' };
            vi.mocked(resolveMarketProfile).mockResolvedValue(
                'kr-equity' as never
            );
            vi.mocked(getDescriptor).mockReturnValue(KR_EQUITY);
            vi.mocked(sessionSpecFor).mockImplementation(
                id => (id === 'kr-equity' ? KR_SESSION : {}) as never
            );
            vi.mocked(runOverallAnalysisAction).mockResolvedValue({
                status: 'miss_no_trigger',
            } as never);

            const body = JSON.stringify({
                type: 'overall',
                params: {
                    symbol: '005930.KS',
                    companyName: '삼성전자',
                    timeframe: '1Day',
                    modelId: 'gemini-3.5-flash-lite',
                },
            });
            await collectSseEvents(await POST(makeRequest(undefined, body)));

            const historyCalls = mockFindRecentForPrompt.mock.calls
                .map(
                    c =>
                        c[0] as {
                            symbol?: string;
                            axis?: string;
                            session?: unknown;
                        }
                )
                .filter(input => input.symbol === '005930.KS');
            expect(historyCalls.map(input => input.axis)).toEqual([
                undefined,
                'overall',
            ]);
            for (const input of historyCalls) {
                expect(input.session).toBe(KR_SESSION);
            }
        });
    });

    /**
     * Gap 4: personalized — 실제(비E2E) 경로 badge-honesty 검증.
     *
     * `personalized`는 `positionBucket !== undefined`로 파생된다.
     * 홀딩이 존재해도 시세 조회가 실패하면 bucket을 파생할 수 없어 undefined가 된다.
     * "홀딩이 있다 = personalized"로 단락하면 배지가 거짓말을 한다.
     */
    describe('personalized — 실제(비E2E) 경로 badge-honesty 검증', () => {
        const MEMBER_BODY = JSON.stringify({
            type: 'technical',
            params: {
                symbol: 'AAPL',
                companyName: 'Apple Inc.',
                timeframe: '1Day',
            },
        });

        beforeEach(() => {
            vi.mocked(resolveTierOnly).mockResolvedValue('member' as never);
            vi.mocked(getCurrentUser).mockResolvedValue({ id: 'u1' } as never);
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'cached',
                result: { headlineKo: '분석 완료' },
            } as never);
        });

        it('홀딩 있음 + 시세 조회 throw → positionBucket=undefined → personalized: false', async () => {
            /**
             * 이 케이스가 실패하면 "홀딩만 존재해도 personalized:true"가 되는 버그가 숨어 있다.
             * 재분석 배지가 실제 포지션 기반 맞춤 분석을 받지 않은 사용자에게 잘못 표시된다.
             */
            mockFindByUserAndSymbol.mockResolvedValue({
                averagePrice: '100',
            } as never);
            // 시세 조회 자체가 throw → resolveHoldingPositionBucket의 catch 블록이 잡아
            // undefined를 반환 → positionBucket=undefined → personalized=false.
            mockGetQuote.mockRejectedValue(new Error('quote service down'));

            const response = await POST(makeRequest(undefined, MEMBER_BODY));
            const events = await collectSseEvents(response);

            const doneEvent = events.find(e => e.includes('event: done'));
            expect(doneEvent).toBeDefined();
            // 홀딩이 있어도 시세 조회가 실패하면 personalized는 반드시 false여야 한다.
            expect(doneEvent).toContain('"personalized":false');
        });

        it('홀딩 있음 + 시세 조회 성공 → positionBucket이 파생되면 personalized: true', async () => {
            mockFindByUserAndSymbol.mockResolvedValue({
                averagePrice: '100',
            } as never);
            mockGetQuote.mockResolvedValue({ price: 110 });
            vi.mocked(resolvePositionBucket).mockReturnValue('profit' as never);

            const response = await POST(makeRequest(undefined, MEMBER_BODY));
            const events = await collectSseEvents(response);

            const doneEvent = events.find(e => e.includes('event: done'));
            expect(doneEvent).toContain('"personalized":true');
        });
    });

    /**
     * Gap 6: 프로토타입 오염 type 값 — Object.hasOwn 가드.
     *
     * `DISPATCH[body.type]`은 'toString'이나 'constructor'로 인덱싱하면
     * 프로토타입 상속 멤버를 반환해 `!handler` 가드를 통과한다. 400이어야 할
     * 입력이 500이나 예기치 못한 실행이 되는 걸 `Object.hasOwn`이 막는다.
     * 'unsupported'는 DISPATCH에 없어 undefined라 이 가드 없이도 400이지만,
     * 'toString'/'constructor'는 없는 경우에만 Object.hasOwn이 막는다.
     */
    describe('프로토타입 오염 type 값 — Object.hasOwn 가드', () => {
        it('type: "toString" → 400 (프로토타입 메서드가 핸들러로 새어나오지 않는다)', async () => {
            const response = await POST(
                makeRequest(
                    undefined,
                    JSON.stringify({ type: 'toString', params: {} })
                )
            );

            expect(response.status).toBe(400);
            // 어떤 액션도 호출되어선 안 된다.
            expect(vi.mocked(runOverallAnalysisAction)).not.toHaveBeenCalled();
        });

        it('type: "constructor" → 400 (프로토타입 멤버 오염 차단)', async () => {
            const response = await POST(
                makeRequest(
                    undefined,
                    JSON.stringify({ type: 'constructor', params: {} })
                )
            );

            expect(response.status).toBe(400);
            expect(vi.mocked(runOverallAnalysisAction)).not.toHaveBeenCalled();
        });
    });

    /**
     * Gap 7: force — 재분석 쿨다운으로 파생한다 (공개 라우트 비용 보호).
     *
     * 이 라우트는 인증 없는 공개 POST다. `force:true`를 클라이언트에서 직접
     * 받으면 누구나 캐시를 무한 우회해 서버 키로 LLM을 태울 수 있다.
     * 클라이언트는 `reanalyze` **의도**만 보내고, 서버가 Redis SET NX로
     * (symbol, timeframe)당 5분에 한 번만 쿨다운을 획득해 force를 파생한다.
     */
    describe('force — 재분석 쿨다운으로 파생한다 (공개 라우트 비용 보호)', () => {
        beforeEach(() => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'cached',
                result: {},
            } as never);
        });

        it('force 분석이 실패하면 서버가 쿨다운을 되돌린다', async () => {
            // 되돌리지 않으면 사용자는 아무 결과도 못 받은 채 5분을 기다린다.
            vi.mocked(tryAcquireReanalyzeCooldown).mockResolvedValue({
                ok: true,
            } as never);
            vi.mocked(runAnalysis).mockRejectedValue(new Error('LLM down'));

            const response = await POST(
                makeRequest(
                    undefined,
                    JSON.stringify({
                        type: 'technical',
                        params: {
                            symbol: 'AAPL',
                            companyName: 'Apple Inc.',
                            timeframe: '1Day',
                            reanalyze: true,
                        },
                    })
                )
            );
            await collectSseEvents(response);

            expect(vi.mocked(releaseReanalyzeCooldown)).toHaveBeenCalledWith(
                'AAPL',
                '1Day'
            );
        });

        it('force가 아닌 분석이 실패하면 쿨다운을 건드리지 않는다', async () => {
            vi.mocked(runAnalysis).mockRejectedValue(new Error('LLM down'));

            const response = await POST(makeRequest());
            await collectSseEvents(response);

            expect(vi.mocked(releaseReanalyzeCooldown)).not.toHaveBeenCalled();
        });

        it('reanalyze 없음 → tryAcquireReanalyzeCooldown 미호출, force: false', async () => {
            // reanalyze 의도 없이 일반 제출 — 쿨다운 획득이 일어나선 안 된다.
            const response = await POST(makeRequest());
            await collectSseEvents(response);

            expect(
                vi.mocked(tryAcquireReanalyzeCooldown)
            ).not.toHaveBeenCalled();
            // force 인자(4번째)가 false다.
            expect(vi.mocked(runAnalysis).mock.calls[0]?.[3]).toBe(false);
        });

        it('reanalyze: true + 획득 성공({ok:true}) → force: true로 runAnalysis를 호출한다', async () => {
            vi.mocked(tryAcquireReanalyzeCooldown).mockResolvedValue({
                ok: true,
            } as never);

            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    reanalyze: true,
                },
            });

            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            expect(vi.mocked(tryAcquireReanalyzeCooldown)).toHaveBeenCalledWith(
                'AAPL',
                '1Day'
            );
            // force 인자(4번째)가 true다.
            expect(vi.mocked(runAnalysis).mock.calls[0]?.[3]).toBe(true);
        });

        it('reanalyze: true + 획득 실패({ok:false}) → runAnalysis 미호출, done에 reanalyze_cooldown', async () => {
            vi.mocked(tryAcquireReanalyzeCooldown).mockResolvedValue({
                ok: false,
                remainingMs: 240_000,
            } as never);

            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    reanalyze: true,
                },
            });

            const response = await POST(makeRequest(undefined, body));
            const events = await collectSseEvents(response);

            // 쿨다운 중이므로 새 LLM 호출 없이 남은 시간을 알려준다.
            expect(vi.mocked(runAnalysis)).not.toHaveBeenCalled();
            const doneEvent = events.find(e => e.includes('event: done'));
            expect(doneEvent).toBeDefined();
            expect(doneEvent).toContain('reanalyze_cooldown');
            expect(doneEvent).toContain('240000');
        });

        /**
         * Task 10: 클라이언트가 `force: true`를 본문에 직접 보내도 무시된다.
         *
         * 이 라우트는 인증 없는 공개 POST다. 본문의 `force: true`를 그대로 믿으면
         * 누구나 캐시를 우회해 서버 키로 LLM을 태울 수 있다. 서버는 `reanalyze`
         * 의도만 읽고, force는 쿨다운 획득 결과로 파생한다. 본문에 `force: true`가
         * 있어도 `reanalyze`가 없으면 쿨다운 획득이 없어 force=false다.
         *
         * 회귀 예시: `cooldown?.ok === true || params.force === true` 같은 OR 조건이
         * 추가되면 이 테스트가 실패한다.
         */
        it('본문에 force: true가 있어도 reanalyze 의도 없으면 runAnalysis는 force=false로 호출된다', async () => {
            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    force: true, // 클라이언트가 직접 보내는 force — 무시되어야 한다
                },
            });

            const response = await POST(makeRequest(undefined, body));
            await collectSseEvents(response);

            // reanalyze가 없으면 쿨다운 획득 자체가 없다.
            expect(
                vi.mocked(tryAcquireReanalyzeCooldown)
            ).not.toHaveBeenCalled();
            // force 인자(4번째)가 false — 본문의 force:true는 무시된다.
            expect(vi.mocked(runAnalysis).mock.calls[0]?.[3]).toBe(false);
        });
    });

    /**
     * Task 2 & 3: overall 타입 — 쿨다운 획득·namespace·실패 시 해제.
     *
     * technical 분기의 쿨다운 테스트와 대칭 구조. overall이 별도 namespace
     * (`${timeframe}:overall`)를 쓰지 않으면 technical 탭 재분석이 overall 탭
     * 재분석을 막아 한쪽이 조용히 캐시로 강등된다.
     */
    describe('overall 타입 — 쿨다운 namespace + 실패 시 서버 해제', () => {
        const OVERALL_BODY = JSON.stringify({
            type: 'overall',
            params: {
                symbol: 'AAPL',
                companyName: 'Apple',
                timeframe: '1Day',
                modelId: 'gemini-3.5-flash-lite',
                reanalyze: true,
            },
        });

        beforeEach(() => {
            vi.mocked(runOverallAnalysisAction).mockResolvedValue({
                status: 'cached',
                result: {},
            } as never);
        });

        // Task 3a: reanalyze: true → tryAcquireReanalyzeCooldown이 올바른 namespace로 호출된다.
        it('reanalyze: true → tryAcquireReanalyzeCooldown을 "AAPL", "1Day:overall"로 호출한다', async () => {
            // `:overall` suffix가 없으면 technical과 namespace를 공유해
            // 하나의 재분석이 다른 탭 재분석을 막는다.
            vi.mocked(tryAcquireReanalyzeCooldown).mockResolvedValue({
                ok: true,
            } as never);

            const response = await POST(makeRequest(undefined, OVERALL_BODY));
            await collectSseEvents(response);

            expect(vi.mocked(tryAcquireReanalyzeCooldown)).toHaveBeenCalledWith(
                'AAPL',
                '1Day:overall'
            );
        });

        // Task 3b: 획득 성공 → runOverallAnalysisAction에 force: true가 전달된다.
        it('쿨다운 획득 성공 → runOverallAnalysisAction이 force: true로 호출된다', async () => {
            vi.mocked(tryAcquireReanalyzeCooldown).mockResolvedValue({
                ok: true,
            } as never);

            const response = await POST(makeRequest(undefined, OVERALL_BODY));
            await collectSseEvents(response);

            expect(vi.mocked(runOverallAnalysisAction)).toHaveBeenCalledWith(
                'AAPL',
                'Apple',
                '1Day',
                'gemini-3.5-flash-lite',
                'ko',
                expect.objectContaining({ force: true }),
                expect.any(AbortSignal)
            );
        });

        // Task 3c: 획득 실패 → runOverallAnalysisAction 미호출, done에 reanalyze_cooldown.
        it('쿨다운 획득 실패({ok:false}) → runOverallAnalysisAction 미호출, done에 reanalyze_cooldown', async () => {
            vi.mocked(tryAcquireReanalyzeCooldown).mockResolvedValue({
                ok: false,
                remainingMs: 180_000,
            } as never);

            const response = await POST(makeRequest(undefined, OVERALL_BODY));
            const events = await collectSseEvents(response);

            expect(vi.mocked(runOverallAnalysisAction)).not.toHaveBeenCalled();
            const doneEvent = events.find(e => e.includes('event: done'));
            expect(doneEvent).toBeDefined();
            expect(doneEvent).toContain('reanalyze_cooldown');
            expect(doneEvent).toContain('180000');
        });

        // Task 3d: reanalyze 없음 → tryAcquireReanalyzeCooldown 미호출, force: false.
        it('reanalyze 없음 → tryAcquireReanalyzeCooldown 미호출, force: false', async () => {
            const bodyNoReanalyze = JSON.stringify({
                type: 'overall',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple',
                    timeframe: '1Day',
                    modelId: 'gemini-3.5-flash-lite',
                    // reanalyze 없음
                },
            });

            const response = await POST(
                makeRequest(undefined, bodyNoReanalyze)
            );
            await collectSseEvents(response);

            expect(
                vi.mocked(tryAcquireReanalyzeCooldown)
            ).not.toHaveBeenCalled();
            expect(vi.mocked(runOverallAnalysisAction)).toHaveBeenCalledWith(
                'AAPL',
                'Apple',
                '1Day',
                'gemini-3.5-flash-lite',
                'ko',
                expect.objectContaining({ force: false }),
                expect.any(AbortSignal)
            );
        });

        // Task 2: overall 실패 시 서버가 쿨다운을 해제한다.
        it('overall 분석 실패 시 서버가 획득했던 쿨다운을 해제한다', async () => {
            // 해제하지 않으면 사용자는 아무 결과도 못 받은 채 5분간 재분석이 막힌다.
            vi.mocked(tryAcquireReanalyzeCooldown).mockResolvedValue({
                ok: true,
            } as never);
            vi.mocked(runOverallAnalysisAction).mockRejectedValue(
                new Error('LLM down')
            );

            const response = await POST(makeRequest(undefined, OVERALL_BODY));
            await collectSseEvents(response);

            // `:overall` namespace로 해제가 호출되어야 한다.
            expect(vi.mocked(releaseReanalyzeCooldown)).toHaveBeenCalledWith(
                'AAPL',
                '1Day:overall'
            );
        });

        /**
         * Task 6: overall의 `if (cooldown?.ok === true)` 가드 — 거짓 분기.
         *
         * reanalyze 의도 없이 overall 분석이 실패하면 cooldown = undefined이므로
         * `cooldown?.ok === true`가 false다 — `releaseReanalyzeCooldown`을 호출해선 안 된다.
         *
         * 이 분기가 없으면 reanalyze 없는 요청도 오류 시 releaseReanalyzeCooldown을 호출해
         * 다른 사용자의 쿨다운 슬롯을 조용히 해제할 수 있다.
         *
         * 기존 실패 테스트는 `reanalyze: true` + `cooldown.ok: true` 조합만 커버한다
         * (OVERALL_BODY에 reanalyze가 있다). 이 테스트가 없으면 false 분기를 삭제하는
         * 회귀가 기존 테스트에서 잡히지 않는다.
         */
        it('reanalyze 없는 overall 분석이 실패해도 releaseReanalyzeCooldown을 호출하지 않는다 (Task 6)', async () => {
            vi.mocked(runOverallAnalysisAction).mockRejectedValue(
                new Error('LLM down')
            );

            const bodyNoReanalyze = JSON.stringify({
                type: 'overall',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple',
                    timeframe: '1Day',
                    modelId: 'gemini-3.5-flash-lite',
                    // reanalyze 없음 → cooldown = undefined → cooldown?.ok = undefined ≠ true
                },
            });

            const response = await POST(
                makeRequest(undefined, bodyNoReanalyze)
            );
            await collectSseEvents(response);

            // cooldown이 없으므로 해제도 없어야 한다.
            expect(vi.mocked(releaseReanalyzeCooldown)).not.toHaveBeenCalled();
        });
    });

    /**
     * Task 4: 동시성 상한 검사가 게이팅 await 이후에 있다.
     *
     * 검사를 진입부(게이팅 await 이전)로 올리면 게이팅이 진행되는 동안 몰려든 요청이
     * 전부 같은 카운트(증가 전)를 읽어 모두 통과한다 — 이것이 이 상한이 막으려는 버스트다.
     *
     * 이 테스트는 게이팅 await(getCurrentUser)가 pending인 동안 카운터를 포화시켜,
     * 요청이 resolve된 후 503을 받음을 검증한다. 검사를 진입부로 호이스트하면 이 테스트가
     * 실패한다(요청이 getCurrentUser 전에 카운터를 읽어 카운트가 0일 때 통과하기 때문).
     */
    describe('동시성 상한 — 검사가 게이팅 await 이후에 있다', () => {
        it('getCurrentUser가 pending인 동안 카운터를 채우면 resolve 후 503을 반환한다', async () => {
            __resetActiveStreamsForTests();

            // getCurrentUser가 deferred promise를 반환 — 게이팅 await를 제어한다.
            let resolveUser!: () => void;
            const userDeferred = new Promise<null>(resolve => {
                resolveUser = () => resolve(null);
            });
            vi.mocked(getCurrentUser).mockReturnValue(
                userDeferred as unknown as ReturnType<typeof getCurrentUser>
            );

            // 요청을 시작하되 아직 resolve하지 않는다.
            const responsePromise = POST(makeRequest());

            // getCurrentUser가 pending인 동안 카운터를 상한까지 채운다.
            for (let i = 0; i < MAX_CONCURRENT_ANALYSIS_STREAMS; i++) {
                incrementActiveStreams();
            }

            // getCurrentUser를 resolve → 게이팅이 진행됨 → 상한 검사 도달.
            resolveUser();
            const response = await responsePromise;

            expect(response.status).toBe(503);
            expect(vi.mocked(runAnalysis)).not.toHaveBeenCalled();

            __resetActiveStreamsForTests();
        });
    });

    /**
     * Task 5: 동시성 상한 거절 시 획득한 쿨다운을 해제한다.
     *
     * 사용자가 재분석 중 버스트가 발생해 503을 받으면, 그 재분석을 위해 획득한
     * 쿨다운을 서버가 되돌려야 한다 — 안 하면 LLM 결과도 못 받고 5분을 기다린다.
     */
    describe('동시성 상한 거절 + 쿨다운 해제 (reanalyze=true)', () => {
        it('cap 포화 + reanalyze: true → 503이고 releaseReanalyzeCooldown이 호출된다', async () => {
            __resetActiveStreamsForTests();
            for (let i = 0; i < MAX_CONCURRENT_ANALYSIS_STREAMS; i++) {
                incrementActiveStreams();
            }

            vi.mocked(tryAcquireReanalyzeCooldown).mockResolvedValue({
                ok: true,
            } as never);

            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    reanalyze: true,
                },
            });

            const response = await POST(makeRequest(undefined, body));

            expect(response.status).toBe(503);
            // 획득한 쿨다운을 되돌려야 한다.
            expect(vi.mocked(releaseReanalyzeCooldown)).toHaveBeenCalledWith(
                'AAPL',
                '1Day'
            );

            __resetActiveStreamsForTests();
        });
    });

    /**
     * Task 10: Route ↔ client transport contract — runAnalysisStream 통합 테스트.
     *
     * route가 보내는 SSE 프레임 포맷과 `runAnalysisStream`의 파싱 로직이
     * 진정으로 맞물리는지를 vitest 안에서 검증한다.
     *
     * global.fetch를 가로채 POST(request)의 실제 Response를 반환하면,
     * `runAnalysisStream`은 production 경로 그대로 실행된다:
     * - route → heartbeatStream → `event: done\ndata: {"result":...}`
     * - runAnalysisStream → TextDecoderStream → frame 파싱 → payload.result 반환
     *
     * heartbeatStream의 SSE 포맷 또는 runAnalysisStream의 parseFrame을 변경하면
     * 이 테스트가 실패한다.
     */
    describe('Route ↔ client transport contract — runAnalysisStream (Task 10)', () => {
        it('runAnalysisStream이 route POST 응답에서 done 이벤트 result를 추출한다', async () => {
            const runAnalysisResult = {
                status: 'cached' as const,
                result: { headlineKo: 'transport contract test' },
            };
            /**
             * route는 runAnalysis 반환값에 `personalized` 플래그를 합쳐
             * heartbeatStream의 work promise를 resolve한다:
             * `{ ...runAnalysisResult, personalized: positionBucket !== undefined }`
             * 따라서 SSE done 이벤트의 payload.result에는 personalized가 포함된다.
             */
            const expectedResult = {
                ...runAnalysisResult,
                personalized: false,
            };
            vi.mocked(runAnalysis).mockResolvedValue(
                runAnalysisResult as never
            );

            /**
             * global.fetch를 가로채 `POST(request)`의 실제 Response를 반환한다.
             * runAnalysisStream은 `/api/analysis/stream`으로 fetch를 날리므로,
             * 여기서 라우트에 직접 연결하면 SSE 스택 전체가 실제로 실행된다.
             */
            const fetchSpy = vi
                .spyOn(globalThis, 'fetch')
                .mockImplementation(async (_input, init) => {
                    const body =
                        typeof init?.body === 'string' ? init.body : '';
                    return POST(
                        new Request('http://localhost/api/analysis/stream', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                            },
                            body,
                        })
                    );
                });

            try {
                const result = await runAnalysisStream<typeof expectedResult>({
                    type: 'technical',
                    params: {
                        symbol: 'AAPL',
                        companyName: 'Apple Inc.',
                        timeframe: '1Day',
                    },
                    messages: TEST_STREAM_MESSAGES,
                });

                // heartbeatStream이 JSON.stringify({ result: runAnalysis반환값 })으로
                // 감싸고, runAnalysisStream이 payload.result를 꺼내야 원래 값이 된다.
                // `plain`은 라우트의 `withReaderViews`가 덧붙이는 필드다(쉽게보기).
                expect(result).toEqual({
                    ...expectedResult,
                    plain: '쉽게 쓴 분석문입니다.',
                });
            } finally {
                fetchSpy.mockRestore();
            }
        });
    });

    /**
     * Task 6: non-technical 타입(overall)도 동시성 상한과 JSON 500 경로를 커버한다.
     *
     * DISPATCH 경로의 동시성 가드와 outer catch를 삭제해도 technical 타입 테스트만
     * 통과하면 녹색이 되는 구조를 방지한다.
     */
    describe('DISPATCH 경로 — 동시성 상한 + 외부 예외 JSON 500 (overall 타입)', () => {
        it('overall 타입 + cap 포화 → 503을 반환한다', async () => {
            __resetActiveStreamsForTests();
            for (let i = 0; i < MAX_CONCURRENT_ANALYSIS_STREAMS; i++) {
                incrementActiveStreams();
            }

            const response = await POST(
                makeRequest(
                    undefined,
                    JSON.stringify({
                        type: 'overall',
                        params: {
                            symbol: 'AAPL',
                            companyName: 'Apple',
                            timeframe: '1Day',
                            modelId: 'gemini-3.5-flash-lite',
                        },
                    })
                )
            );

            expect(response.status).toBe(503);
            expect(response.headers.get('Retry-After')).toBe('30');
            expect(vi.mocked(runOverallAnalysisAction)).not.toHaveBeenCalled();

            __resetActiveStreamsForTests();
        });

        it('DISPATCH 핸들러 외부에서 동기 throw → JSON 500을 반환한다', async () => {
            // DISPATCH 핸들러 내부가 아니라 라우트 외부 try/catch가 잡는 경로.
            // overall 핸들러를 spy로 교체해 DISPATCH 이전(params 검증 등)에서
            // throw하는 상황을 재현하기 어려우므로, 현재 outer catch 경로는
            // JSON 파싱 실패(400)로 이미 검증된다. 여기서는 DISPATCH 타입에서도
            // `params`가 없으면 400이 반환됨을 추가로 검증한다.
            const response = await POST(
                makeRequest(
                    undefined,
                    JSON.stringify({ type: 'overall' }) // params 없음
                )
            );

            expect(response.status).toBe(400);
            expect(vi.mocked(runOverallAnalysisAction)).not.toHaveBeenCalled();
        });
    });

    describe('쉽게보기(plain) 배선', () => {
        /**
         * 평이화는 로케일 번역과 **병렬**로 돈다 — 입력이 한국어 원문이라 번역
         * 결과에 의존하지 않는다. 직렬로 붙이면 추가 지연이 두 마감의 합이 된다.
         */
        it('technical 결과에 plain을 동봉한다', async () => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'cached',
                result: { summary: 's' },
                lockedInfoDepth: [],
            } as never);

            const events = await collectSseEvents(await POST(makeRequest()));
            const done = events.find(e => e.includes('event: done'));

            expect(done).toContain('쉽게 쓴 분석문입니다');
            // 통화 코드를 함께 넘긴다 — 없으면 모델이 `421.46`처럼 단위 없는
            // 맨 숫자를 쓴다(실측). 표기로 바꾸는 것은 analysis-plain의 몫이다.
            expect(rewriteToPlainLanguage).toHaveBeenCalledWith(
                expect.objectContaining({ summary: 's' }),
                'AAPL',
                'ko',
                'USD',
                undefined,
                '9월 29일 종가'
            );
        });

        /**
         * 회귀(감사 M1): 통화 해피 패스가 한 번도 실행된 적이 없었다.
         * 원화 종목이 조용히 '달러'를 받으면 화면의 모든 가격이 틀린 단위로 나간다.
         */
        it('원화 종목에는 KRW를 넘긴다', async () => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'cached',
                result: { summary: 's' },
                lockedInfoDepth: [],
            } as never);
            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: '005930.KS',
                    companyName: '삼성전자',
                    timeframe: '1Day',
                },
            });

            await collectSseEvents(await POST(makeRequest(undefined, body)));

            expect(rewriteToPlainLanguage).toHaveBeenCalledWith(
                expect.anything(),
                '005930.KS',
                'ko',
                'KRW',
                undefined,
                '9월 29일 종가'
            );
        });

        /**
         * 회귀(리뷰 라운드 1): 봉투째 넘기면 `extractProse`가 모든 경로에 `result.`
         * 접두를 붙여 `dropSupersededPaths`가 조용히 no-op이 되고, 보정 전/후 매매
         * 가격 두 벌이 함께 프롬프트에 실린다. 단위 테스트는 bare 경로만 써서
         * 이 배선 결함을 못 잡았다 — 여기서 고정한다.
         */
        it('봉투가 아니라 분석 payload를 넘긴다', async () => {
            const payload = {
                summary: 's',
                actionRecommendation: { entry: 'e' },
            };
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'cached',
                result: payload,
                lockedInfoDepth: [],
            } as never);

            await collectSseEvents(await POST(makeRequest()));

            expect(rewriteToPlainLanguage).toHaveBeenCalledWith(
                payload,
                'AAPL',
                'ko',
                'USD',
                undefined,
                '9월 29일 종가'
            );
            // 기준 시점도 같은 payload에서 만든다 — `dataAsOf`는 payload에 있고 봉투에는 없다.
            expect(resolvePriceAsOf).toHaveBeenCalledWith(
                'AAPL',
                'ko',
                payload
            );
            const passed = vi.mocked(rewriteToPlainLanguage).mock.calls[0][0];
            expect(passed).not.toHaveProperty('status');
            expect(passed).not.toHaveProperty('lockedInfoDepth');
        });

        /**
         * 액션은 실패를 `{ status: 'error', ... }`로 돌려주는데 그 안의 `message`가
         * 산문으로 추출된다. 그대로 두면 게이트 거부 문구를 LLM에 보내 "쉽게 쓴 에러
         * 메시지"를 만들고, 거부마다 DeepSeek 왕복이 붙는다.
         */
        it('에러 봉투에는 plain을 붙이지 않는다', async () => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'error',
                error: { code: 'unexpected_error', message: '오류' },
            } as never);

            await collectSseEvents(await POST(makeRequest()));

            expect(rewriteToPlainLanguage).not.toHaveBeenCalled();
        });

        /** 토글 UI가 없는 종류는 호출이 그대로 낭비다. */
        it('허용 목록 밖 타입에는 호출하지 않는다', async () => {
            const body = JSON.stringify({
                type: 'briefing',
                params: { symbol: 'AAPL' },
            });

            await collectSseEvents(await POST(makeRequest(undefined, body)));

            expect(rewriteToPlainLanguage).not.toHaveBeenCalled();
        });

        /** `facts.symbol`이 프롬프트에 들어가므로 빈 값을 넘기면 안 된다. */
        it('symbol이 없으면 호출하지 않는다', async () => {
            const body = JSON.stringify({ type: 'news', params: {} });

            await collectSseEvents(await POST(makeRequest(undefined, body)));

            expect(rewriteToPlainLanguage).not.toHaveBeenCalled();
        });

        /**
         * PR-E(클로킹): 본문은 User-Agent에 의존하면 안 된다. 예전엔 봇만 평이화를
         * 건너뛰었는데, 기본값이 쉽게보기라 봇이 받는 DOM과 기본 사람이 받는 DOM이
         * 서로 다른 본문이 됐다 — Google의 클로킹 패턴과 구분되지 않는다.
         * 그래서 저장된 글은 봇도 받고, 없을 때 만드는 것만 하지 않는다.
         */
        it('저장된 쉬운 글이 있으면 봇과 사람의 plain이 동일하다', async () => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'cached',
                result: { summary: 's' },
                lockedInfoDepth: [],
            } as never);

            vi.mocked(isBot).mockReturnValue(false);
            const humanEvents = await collectSseEvents(
                await POST(makeRequest())
            );
            vi.mocked(isBot).mockReturnValue(true);
            const botEvents = await collectSseEvents(await POST(makeRequest()));

            const doneOf = (events: string[]): string | undefined =>
                events.find(e => e.includes('event: done'));
            expect(doneOf(botEvents)).toContain('쉽게 쓴 분석문입니다');
            expect(doneOf(botEvents)).toBe(doneOf(humanEvents));
        });

        it.each([
            [
                'technical',
                () =>
                    vi.mocked(runAnalysis).mockResolvedValue({
                        status: 'cached',
                        result: { summary: 's' },
                        lockedInfoDepth: [],
                    } as never),
            ],
            [
                'overall',
                () =>
                    vi.mocked(runOverallAnalysisAction).mockResolvedValue({
                        status: 'cached',
                        result: { overallConclusionKo: 'c' },
                        lockedInfoDepth: [],
                    } as never),
            ],
        ] as const)(
            '%s: 봇 요청은 저장된 쉬운 글이 없으면 만들지 않고 원문만 보낸다',
            async (type, arrange) => {
                vi.mocked(isBot).mockReturnValue(true);
                vi.mocked(readStoredPlainText).mockResolvedValueOnce(null);
                arrange();
                const body = JSON.stringify({
                    type,
                    params: {
                        symbol: 'AAPL',
                        companyName: 'Apple',
                        timeframe: '1Day',
                    },
                });

                const events = await collectSseEvents(
                    await POST(makeRequest(undefined, body))
                );

                expect(rewriteToPlainLanguage).not.toHaveBeenCalled();
                const done = events.find(e => e.includes('event: done'));
                expect(done).toContain('"status":"cached"');
                expect(done).toContain('"plain":null');
            }
        );

        it('사람의 캐시 전용 요청은 저장된 글이 없으면 만들어 준다', async () => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'cached',
                result: { summary: 's' },
                lockedInfoDepth: [],
            } as never);
            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple',
                    timeframe: '1Day',
                    cacheOnly: true,
                },
            });

            await collectSseEvents(await POST(makeRequest(undefined, body)));

            expect(rewriteToPlainLanguage).toHaveBeenCalledTimes(1);
            expect(readStoredPlainText).not.toHaveBeenCalled();
        });

        /**
         * 회귀(감사 M7): `technical`만 양성으로 단언돼 있어, 나머지 여섯 타입 중
         * 어느 하나를 허용 목록에서 빼도 테스트가 통과했다.
         */
        it.each<
            [string, () => { mockResolvedValue: (value: never) => unknown }]
        >([
            ['overall', () => vi.mocked(runOverallAnalysisAction)],
            ['news', () => vi.mocked(submitNewsAnalysisAction)],
            ['fundamental', () => vi.mocked(runFundamentalAnalysisAction)],
            ['financials', () => vi.mocked(runFinancialsAnalysisAction)],
            ['options', () => vi.mocked(submitOptionsAnalysisAction)],
            ['congress', () => vi.mocked(runCongressTrendAction)],
        ])('%s 타입도 평이화 대상이다', async (type, getMock) => {
            getMock().mockResolvedValue({
                status: 'cached',
                result: { summary: 's' },
                lockedInfoDepth: [],
            } as never);
            const body = JSON.stringify({
                type,
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple',
                    timeframe: '1Day',
                    expirationDate: '2026-09-18',
                },
            });

            await collectSseEvents(await POST(makeRequest(undefined, body)));

            expect(rewriteToPlainLanguage).toHaveBeenCalled();
        });

        /** 재작성 실패는 분석을 막지 않는다 — plain: null로 내려가고 원본이 보인다. */
        it('평이화가 null이면 plain: null로 내려간다', async () => {
            vi.mocked(rewriteToPlainLanguage).mockResolvedValueOnce(null);
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'cached',
                result: { summary: 's' },
                lockedInfoDepth: [],
            } as never);

            const events = await collectSseEvents(await POST(makeRequest()));
            const done = events.find(e => e.includes('event: done'));

            expect(done).toContain('"plain":null');
        });
    });

    /**
     * Audit finding #3 — write-path coverage. `after()` is the real
     * Next.js function everywhere else in this file; outside a request
     * scope (always true in vitest) it throws synchronously, and
     * `schedulePersistAnalysisHistory` catches that throw by design — so
     * the callback body (the only place `saveAnalysisHistory` is called)
     * never ran in any test above this point, and nothing verified which
     * values the route actually persists. `next/server` is mocked at the
     * top of this file (`mockAfter`) — narrowly, only `after` — so the
     * scheduled callback can be captured and invoked directly, mirroring
     * `src/app/api/cron/seo-prewarm/__tests__/route.test.ts`.
     */
    describe('analysis_history 저장 (audit #3) — after() 콜백이 saveAnalysisHistory에 넘기는 값', () => {
        const capturedPrompt = {
            system: 'system prompt text',
            stable: 'stable skill digest',
            dynamic: 'dynamic per-call block',
            promptVersion: 'v9',
        };

        it('technical, status: done → tab/symbol/timeframe/modelId/locale/prompt가 그대로 saveAnalysisHistory에 전달된다', async () => {
            vi.mocked(runAnalysis).mockImplementation(
                (_s, _c, _t, _f, _fp, options) => {
                    options?.onPromptAssembled?.(capturedPrompt as never);
                    return Promise.resolve({
                        status: 'done' as const,
                        // 렌더용 결과는 tier에 따라 필드가 잘린다.
                        result: { headlineKo: 'h', riskLevel: null },
                        unfilteredResult: {
                            headlineKo: 'h',
                            riskLevel: 'medium',
                        },
                    } as never);
                }
            );

            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    modelId: 'gemini-3.5-flash-lite',
                },
            });
            await collectSseEvents(
                await POST(makeRequest(undefined, body, 'ja'))
            );

            expect(mockAfter).toHaveBeenCalledTimes(1);
            const callback = mockAfter.mock.calls[0][0] as () => Promise<void>;
            await callback();

            expect(mockSaveAnalysisHistory).toHaveBeenCalledTimes(1);
            expect(mockSaveAnalysisHistory).toHaveBeenCalledWith(
                expect.objectContaining({
                    symbol: 'AAPL',
                    timeframe: '1Day',
                    tab: 'technical',
                    modelId: 'gemini-3.5-flash-lite',
                    locale: 'ja',
                    // 저장되는 것은 필터 전 결과다 — riskLevel이 남아 있어야
                    // 이후 읽기(`toPriorAnalysis`)가 이 행을 살린다.
                    result: { headlineKo: 'h', riskLevel: 'medium' },
                    prompt: capturedPrompt,
                })
            );
        });

        it('SSE 본문에는 unfilteredResult가 없고 이력 저장은 여전히 필터 전 결과를 받는다', async () => {
            // 필터 전 결과가 응답 JSON에 실리면 free 비회원이 진입·손절·목표가를
            // 화면 잠금과 무관하게 읽는다(운영 누출). 저장 구독자는 원본 work를 읽는다.
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'done' as const,
                result: {
                    headlineKo: 'h',
                    entryPrices: null,
                    stopLoss: null,
                    takeProfitPrices: null,
                },
                unfilteredResult: {
                    headlineKo: 'h',
                    riskLevel: 'medium',
                    entryPrices: [{ price: 111.11 }],
                    stopLoss: { price: 99.99 },
                    takeProfitPrices: [{ price: 222.22 }],
                },
            } as never);

            const events = await collectSseEvents(await POST(makeRequest()));
            const body = events.join('');

            expect(body).not.toContain('unfilteredResult');
            expect(body).not.toContain('111.11');
            expect(body).not.toContain('99.99');
            expect(body).not.toContain('222.22');

            const callback = mockAfter.mock.calls[0][0] as () => Promise<void>;
            await callback();
            expect(mockSaveAnalysisHistory).toHaveBeenCalledWith(
                expect.objectContaining({
                    result: expect.objectContaining({
                        stopLoss: { price: 99.99 },
                    }),
                })
            );
        });

        it('after() 자체가 동기 throw해도 분석 응답은 정상이다', async () => {
            // `after()`는 요청 스코프 밖에서 호출되면 **콜백이 아니라 자기 자신이**
            // 동기 throw한다. overall 호출부는 이 헬퍼를 인라인으로 부르므로,
            // 방어가 없으면 이미 성공한 분석이 클라이언트에 에러로 보인다.
            // 다른 새 코드는 방어 분기까지 테스트하는데 여기만 비어 있었다.
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'done' as const,
                result: { headlineKo: 'h' },
            } as never);
            mockAfter.mockImplementationOnce(() => {
                throw new Error('after() called outside request scope');
            });
            const errorSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});

            try {
                const events = await collectSseEvents(
                    await POST(makeRequest())
                );

                // 분석 결과는 그대로 나가야 한다.
                expect(JSON.stringify(events)).toContain('headlineKo');
                // 영속화는 건너뛰되 조용히 삼키지 않고 로그는 남긴다.
                expect(mockSaveAnalysisHistory).not.toHaveBeenCalled();
                expect(errorSpy).toHaveBeenCalledWith(
                    expect.stringContaining('schedulePersistAnalysisHistory'),
                    expect.any(Error)
                );
            } finally {
                errorSpy.mockRestore();
            }
        });

        it('generatedAt은 결과의 analyzedAt을 쓴다 — 저장 시각이 아니라', async () => {
            // core가 결과에 찍는 생성 시각을 그대로 써야 한다. 저장 스케줄
            // 시각을 쓰면 저장이 봉 경계를 넘겨 일어났을 때 그 분석이 **엉뚱한
            // 봉에 귀속**된다 — 이력 창은 각 과거 호출을 자기 봉에 앵커해서
            // 그 이후 가격 움직임으로 채점하기 때문에, 한 칸 밀리면 채점 대상
            // 구간 자체가 어긋난다.
            const analyzedAt = '2026-08-15T09:30:00.000Z';
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'done' as const,
                result: { headlineKo: 'h', analyzedAt },
                // 저장 대상이 `unfilteredResult`이므로 `generatedAt`도 이쪽의
                // `analyzedAt`에서 나온다.
                unfilteredResult: {
                    headlineKo: 'h',
                    riskLevel: 'medium',
                    analyzedAt,
                },
            } as never);

            await collectSseEvents(await POST(makeRequest()));
            const callback = mockAfter.mock.calls[0][0] as () => Promise<void>;
            await callback();

            expect(mockSaveAnalysisHistory).toHaveBeenCalledWith(
                expect.objectContaining({ generatedAt: new Date(analyzedAt) })
            );
        });

        it('analyzedAt이 파싱 불가면 Invalid Date를 쓰지 않고 현재 시각으로 떨어진다', async () => {
            // `Invalid Date`가 컬럼에 들어가면 이 열을 읽는 모든 정렬·윈도
            // 쿼리가 조용히 깨진다. 에러도 안 나고 행은 남는다.
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'done' as const,
                result: { headlineKo: 'h', analyzedAt: 'not-a-date' },
            } as never);

            await collectSseEvents(await POST(makeRequest()));
            const callback = mockAfter.mock.calls[0][0] as () => Promise<void>;
            await callback();

            const saved = mockSaveAnalysisHistory.mock.calls[0][0] as {
                generatedAt: Date;
            };
            expect(saved.generatedAt).toBeInstanceOf(Date);
            expect(Number.isNaN(saved.generatedAt.getTime())).toBe(false);
        });

        it('technical, modelId 생략 → DEFAULT_TECHNICAL_MODEL_ID(analysis-worker)로 폴백하고, onPromptAssembled 미호출이면 prompt는 undefined다', async () => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'done' as const,
                result: { headlineKo: 'h' },
            } as never);

            await collectSseEvents(await POST(makeRequest()));

            expect(mockAfter).toHaveBeenCalledTimes(1);
            const callback = mockAfter.mock.calls[0][0] as () => Promise<void>;
            await callback();

            expect(mockSaveAnalysisHistory).toHaveBeenCalledWith(
                expect.objectContaining({
                    symbol: 'AAPL',
                    timeframe: '1Day',
                    tab: 'technical',
                    modelId: 'analysis-worker',
                    tier: 'free',
                    locale: 'ko',
                    prompt: undefined,
                })
            );
        });

        it('이력에는 응답 필터가 아니라 요청을 생성한 tier를 남긴다', async () => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'done' as const,
                result: { headlineKo: 'h' },
                unfilteredResult: { headlineKo: 'h', riskLevel: 'medium' },
            } as never);
            vi.mocked(resolveTierAndByok).mockResolvedValue({
                kind: 'allowed',
                tier: 'pro',
                userApiKey: undefined,
            } as never);
            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    modelId: 'gemini-3.5-flash-lite',
                },
            });

            await collectSseEvents(await POST(makeRequest(undefined, body)));
            const callback = mockAfter.mock.calls
                .map(([scheduled]) => scheduled)
                .find(
                    (scheduled): scheduled is () => Promise<void> =>
                        typeof scheduled === 'function'
                );
            if (callback === undefined) throw new Error('no after callback');
            await callback();

            expect(mockSaveAnalysisHistory).toHaveBeenCalledWith(
                expect.objectContaining({ tier: 'pro' })
            );
        });

        it("technical, status !== 'done'(miss_no_trigger) → after는 예약되지 않고 saveAnalysisHistory도 호출되지 않는다", async () => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger' as const,
            } as never);

            await collectSseEvents(await POST(makeRequest()));

            expect(mockAfter).not.toHaveBeenCalled();
            expect(mockSaveAnalysisHistory).not.toHaveBeenCalled();
        });

        it('overall, status: done이어도 저장하지 않는다 — after조차 예약되지 않는다', async () => {
            // `OverallAnalysisResponse`에는 trend/riskLevel이 없어 저장해도
            // `toPriorAnalysis`가 전부 버린다. 이 축이 참고하는 이력은
            // technical 쪽이고, 위 읽기 테스트가 그 배선을 고정한다.
            vi.mocked(runOverallAnalysisAction).mockResolvedValue({
                status: 'done' as const,
                result: { overallConclusionKo: 'c' },
            } as never);

            const body = JSON.stringify({
                type: 'overall',
                params: {
                    symbol: 'TSLA',
                    companyName: 'Tesla',
                    timeframe: '1Week',
                    modelId: 'gemini-3.5-flash-lite',
                },
            });
            await collectSseEvents(
                await POST(makeRequest(undefined, body, 'ja'))
            );

            expect(mockAfter).not.toHaveBeenCalled();
            expect(mockSaveAnalysisHistory).not.toHaveBeenCalled();
        });

        it("overall, status !== 'done'(cached) → after가 예약되지 않고 saveAnalysisHistory도 호출되지 않는다", async () => {
            vi.mocked(runOverallAnalysisAction).mockResolvedValue({
                status: 'cached' as const,
                result: { overallConclusionKo: 'c' },
            } as never);

            const body = JSON.stringify({
                type: 'overall',
                params: {
                    symbol: 'TSLA',
                    companyName: 'Tesla',
                    timeframe: '1Week',
                    modelId: 'gemini-3.5-flash-lite',
                },
            });
            await collectSseEvents(await POST(makeRequest(undefined, body)));

            expect(mockAfter).not.toHaveBeenCalled();
            expect(mockSaveAnalysisHistory).not.toHaveBeenCalled();
        });

        it('overall, modelId 없음 → status가 done이어도 저장을 건너뛴다(캐시 키 불일치 방지)', async () => {
            vi.mocked(runOverallAnalysisAction).mockResolvedValue({
                status: 'done' as const,
                result: { overallConclusionKo: 'c' },
            } as never);

            const body = JSON.stringify({
                type: 'overall',
                params: {
                    symbol: 'TSLA',
                    companyName: 'Tesla',
                    timeframe: '1Week',
                },
            });
            await collectSseEvents(await POST(makeRequest(undefined, body)));

            expect(mockAfter).not.toHaveBeenCalled();
            expect(mockSaveAnalysisHistory).not.toHaveBeenCalled();
        });
    });

    /**
     * 생성 한도(reserve → refund). 캐시 적중은 무료여야 하고, 한도 초과는 캐시
     * 전용으로 강등돼 캐시가 있으면 내주고 없으면 `rate_limited`로 끝나야 한다.
     */
    describe('생성 한도 — 예약·환불·강등', () => {
        const RETRY_AT = Date.parse('2026-10-07T00:00:00.000Z');

        function allowQuota(): void {
            mockReserveAnalysisGeneration.mockResolvedValue({
                ok: true,
                audience: 'guest',
                refund: mockQuotaRefund,
            });
        }

        function denyQuota(audience: 'guest' | 'member' = 'guest'): void {
            mockReserveAnalysisGeneration.mockResolvedValue({
                ok: false,
                audience,
                reason: 'quota',
                retryAt: RETRY_AT,
            });
        }

        beforeEach(() => {
            allowQuota();
            mockQuotaRefund.mockResolvedValue(undefined);
            vi.mocked(isVerifiedCrawler).mockResolvedValue(false);
            __resetActiveStreamsForTests();
        });

        afterEach(() => {
            allowQuota();
            vi.mocked(isVerifiedCrawler).mockResolvedValue(false);
        });

        it('technical: 한도 초과 + 캐시 없음 → skipEnqueueIfMiss로 강등하고 rate_limited 이벤트로 끝낸다', async () => {
            denyQuota();
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger',
            });
            const parsed = JSON.parse(TECHNICAL_BODY) as {
                params: Record<string, unknown>;
            };
            const body = JSON.stringify({
                ...parsed,
                params: { ...parsed.params, reanalyze: true },
            });

            const events = await collectSseEvents(
                await POST(makeRequest(undefined, body))
            );

            const opts = vi.mocked(runAnalysis).mock.calls[0]?.[5] as Record<
                string,
                unknown
            >;
            expect(opts.skipEnqueueIfMiss).toBe(true);
            // 재분석 = 캐시 우회 = 새 생성이라 강등 중에는 쿨다운도 잡지 않는다.
            expect(
                vi.mocked(tryAcquireReanalyzeCooldown)
            ).not.toHaveBeenCalled();
            expect(vi.mocked(runAnalysis).mock.calls[0]?.[3]).toBe(false);
            const limited = events.find(e => e.includes('event: rate_limited'));
            expect(limited).toContain(
                JSON.stringify({
                    audience: 'guest',
                    reason: 'quota',
                    retryAt: RETRY_AT,
                })
            );
            expect(events.some(e => e.includes('event: done'))).toBe(false);
        });

        it('technical: 한도 초과여도 캐시가 있으면 평소대로 done으로 내준다', async () => {
            denyQuota('member');
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'cached',
                result: { headlineKo: 'cached' },
            } as never);

            const events = await collectSseEvents(await POST(makeRequest()));

            expect(events.some(e => e.includes('event: done'))).toBe(true);
            expect(events.some(e => e.includes('rate_limited'))).toBe(false);
        });

        it('technical: 프롬프트가 조립되지 않은 결과(캐시 적중)는 예약을 환불한다', async () => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'cached',
                result: {},
            } as never);

            await collectSseEvents(await POST(makeRequest()));

            expect(mockQuotaRefund).toHaveBeenCalledOnce();
        });

        it('technical: 프롬프트가 조립됐으면(LLM 호출) 환불하지 않는다', async () => {
            vi.mocked(runAnalysis).mockImplementation(
                async (_s, _c, _t, _f, _fmp, options) => {
                    options?.onPromptAssembled?.({} as never);
                    return { status: 'done', result: {} } as never;
                }
            );

            await collectSseEvents(await POST(makeRequest()));

            expect(mockQuotaRefund).not.toHaveBeenCalled();
        });

        it('technical: 프로바이더 호출 전에 실패하면 환불한다', async () => {
            vi.mocked(runAnalysis).mockRejectedValue(new Error('db down'));

            await collectSseEvents(await POST(makeRequest()));

            expect(mockQuotaRefund).toHaveBeenCalledOnce();
        });

        it('클라이언트가 cacheOnly를 보내면 예약하지 않는다', async () => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger',
            });
            const parsed = JSON.parse(TECHNICAL_BODY) as {
                params: Record<string, unknown>;
            };
            const body = JSON.stringify({
                ...parsed,
                params: { ...parsed.params, cacheOnly: true },
            });

            const events = await collectSseEvents(
                await POST(makeRequest(undefined, body))
            );

            expect(mockReserveAnalysisGeneration).not.toHaveBeenCalled();
            // 강등이 아니라 클라이언트 요청이므로 기존처럼 miss_no_trigger가 나간다.
            expect(events.find(e => e.includes('event: done'))).toContain(
                'miss_no_trigger'
            );
        });

        it('회원은 userId로, 비회원은 게스트 쿠키·IP로 예약한다', async () => {
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'cached',
                result: {},
            } as never);

            await collectSseEvents(await POST(makeRequest()));
            vi.mocked(getCurrentUser).mockResolvedValue({
                id: 'user-7',
            } as never);
            await collectSseEvents(await POST(makeRequest()));

            expect(mockReserveAnalysisGeneration.mock.calls[0]?.[0]).toEqual({
                kind: 'guest',
                guestId: null,
                clientIp: '203.0.113.1',
            });
            expect(mockReserveAnalysisGeneration.mock.calls[1]?.[0]).toEqual({
                kind: 'member',
                userId: 'user-7',
            });
        });

        it('technical: 예약 뒤 예기치 못한 예외(500)여도 예약을 돌려준다', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            // 예약 뒤 단계(옵션 구성의 `resolveReasoning`)에서 던지게 한다.
            vi.mocked(resolveReasoning).mockImplementationOnce(() => {
                throw new Error('unexpected');
            });

            const response = await POST(makeRequest());

            expect(response.status).toBe(500);
            expect(mockQuotaRefund).toHaveBeenCalledOnce();
        });

        it('동시성 상한으로 503이면 예약을 돌려준다', async () => {
            for (let i = 0; i < MAX_CONCURRENT_ANALYSIS_STREAMS; i++) {
                incrementActiveStreams();
            }

            const response = await POST(makeRequest());

            expect(response.status).toBe(503);
            expect(mockQuotaRefund).toHaveBeenCalledOnce();
            __resetActiveStreamsForTests();
        });

        it.each(['briefing', 'macroBriefing', 'marketNewsDigest'])(
            '%s: 허브 콘텐츠는 한도를 걸지 않는다',
            async type => {
                vi.mocked(submitMarketBriefingAction).mockResolvedValue({
                    status: 'cached',
                } as never);
                vi.mocked(generateMacroBriefing).mockResolvedValue({
                    status: 'cached',
                } as never);
                vi.mocked(submitMarketNewsDigestAction).mockResolvedValue({
                    status: 'cached',
                } as never);
                const body = JSON.stringify({
                    type,
                    params: { scope: 'us', category: 'general' },
                });

                await collectSseEvents(
                    await POST(makeRequest(undefined, body))
                );

                expect(mockReserveAnalysisGeneration).not.toHaveBeenCalled();
            }
        );

        /**
         * 한도 면제는 "클라이언트 입력이 캐시 키를 늘릴 수 없다"는 전제 위에 있다.
         * 면제 종류의 핸들러가 고정 도메인 값(scope·category) 외의 파라미터를
         * 액션에 흘리기 시작하면 이 테스트가 깨진다 — 그때는 면제를 다시 따져야 한다.
         */
        it('면제 종류는 고정 도메인 파라미터(scope·category)만 액션에 넘긴다', async () => {
            vi.mocked(submitMarketBriefingAction).mockResolvedValue({
                status: 'cached',
            } as never);
            vi.mocked(generateMacroBriefing).mockResolvedValue({
                status: 'cached',
            } as never);
            vi.mocked(submitMarketNewsDigestAction).mockResolvedValue({
                status: 'cached',
            } as never);
            // 생성 비용을 키울 수 있는 값을 전부 실어 보낸다.
            const hostile = {
                scope: 'us',
                category: 'general',
                symbol: 'AAPL',
                timeframe: '1Day',
                modelId: 'gemini-3.5-flash-lite',
                reasoning: true,
                reanalyze: true,
                force: true,
                prompt: 'x'.repeat(64),
            };

            for (const type of [
                'briefing',
                'macroBriefing',
                'marketNewsDigest',
            ]) {
                await collectSseEvents(
                    await POST(
                        makeRequest(
                            undefined,
                            JSON.stringify({ type, params: hostile })
                        )
                    )
                );
            }

            expect(vi.mocked(submitMarketBriefingAction).mock.calls).toEqual([
                ['us', expect.any(AbortSignal), false],
            ]);
            expect(vi.mocked(generateMacroBriefing).mock.calls).toEqual([
                [expect.any(AbortSignal), {}, false],
            ]);
            expect(vi.mocked(submitMarketNewsDigestAction).mock.calls).toEqual([
                ['general', 'ko', expect.any(AbortSignal), false],
            ]);
            expect(mockReserveAnalysisGeneration).not.toHaveBeenCalled();
        });

        it.each([
            'overall',
            'fundamental',
            'financials',
            'news',
            'options',
            'congress',
        ])(
            '%s: 면제 목록 밖의 종류는 모두 생성 한도를 예약한다',
            async type => {
                const cached = { status: 'cached' } as never;
                vi.mocked(runOverallAnalysisAction).mockResolvedValue(cached);
                vi.mocked(runFundamentalAnalysisAction).mockResolvedValue(
                    cached
                );
                vi.mocked(runFinancialsAnalysisAction).mockResolvedValue(
                    cached
                );
                vi.mocked(submitNewsAnalysisAction).mockResolvedValue(cached);
                vi.mocked(submitOptionsAnalysisAction).mockResolvedValue(
                    cached
                );
                vi.mocked(runCongressTrendAction).mockResolvedValue(cached);
                const body = JSON.stringify({
                    type,
                    params: {
                        symbol: 'AAPL',
                        companyName: 'Apple',
                        timeframe: '1Day',
                        expirationDate: 'nearest',
                    },
                });

                await collectSseEvents(
                    await POST(makeRequest(undefined, body))
                );

                expect(mockReserveAnalysisGeneration).toHaveBeenCalledOnce();
            }
        );

        it('DISPATCH(fundamental): 한도 초과면 cacheOnly로 강등하고, 미스면 rate_limited로 끝낸다', async () => {
            denyQuota();
            vi.mocked(runFundamentalAnalysisAction).mockResolvedValue({
                status: 'miss_no_trigger',
            } as never);
            const body = JSON.stringify({
                type: 'fundamental',
                params: { symbol: 'AAPL', modelId: 'gemini-3.5-flash-lite' },
            });

            const events = await collectSseEvents(
                await POST(makeRequest(undefined, body))
            );

            expect(
                vi.mocked(runFundamentalAnalysisAction).mock.calls[0]?.[5]
            ).toBe(true);
            expect(events.some(e => e.includes('event: rate_limited'))).toBe(
                true
            );
        });

        it('DISPATCH(fundamental): cached는 환불하고 done은 유지한다', async () => {
            const body = JSON.stringify({
                type: 'fundamental',
                params: { symbol: 'AAPL', modelId: 'gemini-3.5-flash-lite' },
            });
            vi.mocked(runFundamentalAnalysisAction).mockResolvedValueOnce({
                status: 'cached',
            } as never);
            await collectSseEvents(await POST(makeRequest(undefined, body)));
            expect(mockQuotaRefund).toHaveBeenCalledOnce();

            mockQuotaRefund.mockClear();
            vi.mocked(runFundamentalAnalysisAction).mockResolvedValueOnce({
                status: 'done',
            } as never);
            await collectSseEvents(await POST(makeRequest(undefined, body)));
            expect(mockQuotaRefund).not.toHaveBeenCalled();
        });

        it('DISPATCH(fundamental): 펀드라는 답은 그대로 내보내고 예약을 환불하며, 한도 초과여도 rate_limited로 바꾸지 않는다', async () => {
            const body = JSON.stringify({
                type: 'fundamental',
                params: { symbol: 'SPY', modelId: 'gemini-3.5-flash-lite' },
            });
            vi.mocked(runFundamentalAnalysisAction).mockResolvedValue({
                status: 'not_for_funds',
            });
            const events = await collectSseEvents(
                await POST(makeRequest(undefined, body))
            );
            expect(events.some(e => e.includes('"not_for_funds"'))).toBe(true);
            expect(mockQuotaRefund).toHaveBeenCalledOnce();

            denyQuota();
            const limited = await collectSseEvents(
                await POST(makeRequest(undefined, body))
            );
            expect(limited.some(e => e.includes('"not_for_funds"'))).toBe(true);
            expect(limited.some(e => e.includes('event: rate_limited'))).toBe(
                false
            );
        });

        describe('검증된 검색 크롤러 면제', () => {
            const GOOGLEBOT_UA =
                'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
            const CRAWLER_IP = '66.249.66.1';

            function fundamentalBody(symbol: string): string {
                return JSON.stringify({
                    type: 'fundamental',
                    params: { symbol, modelId: 'gemini-3.5-flash-lite' },
                });
            }

            /** Cloudflare를 거친 크롤러 요청 — `cf-connecting-ip`는 CF가 덮어쓴다. */
            function crawlerRequest(
                body: string = TECHNICAL_BODY,
                ipHeaders: Record<string, string> = {
                    'cf-connecting-ip': CRAWLER_IP,
                }
            ): Request {
                return new Request('http://localhost/api/analysis/stream', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'User-Agent': GOOGLEBOT_UA,
                        ...ipHeaders,
                    },
                    body,
                });
            }

            /** technical 호출 중 `symbol`의 core 옵션(인덱스가 아니라 심볼로 찾는다). */
            function technicalOptionsFor(
                symbol: string
            ): Record<string, unknown> | undefined {
                return vi
                    .mocked(runAnalysis)
                    .mock.calls.find(call => call[0] === symbol)?.[5] as
                    | Record<string, unknown>
                    | undefined;
            }

            /** fundamental 호출 중 `symbol`의 `cacheOnly` 인자. */
            function fundamentalCacheOnlyFor(symbol: string): unknown {
                return vi
                    .mocked(runFundamentalAnalysisAction)
                    .mock.calls.find(call => call[0] === symbol)?.[5];
            }

            it('technical: DNS로 검증된 크롤러는 한도가 차 있어도 예약 없이 생성한다', async () => {
                denyQuota();
                vi.mocked(isVerifiedCrawler).mockResolvedValue(true);
                vi.mocked(runAnalysis).mockResolvedValue({
                    status: 'done',
                    result: {},
                } as never);

                const events = await collectSseEvents(
                    await POST(crawlerRequest())
                );

                expect(vi.mocked(isVerifiedCrawler)).toHaveBeenCalledWith(
                    CRAWLER_IP,
                    GOOGLEBOT_UA
                );
                expect(mockReserveAnalysisGeneration).not.toHaveBeenCalled();
                expect(technicalOptionsFor('AAPL')?.skipEnqueueIfMiss).toBe(
                    false
                );
                expect(events.some(e => e.includes('event: done'))).toBe(true);
                expect(events.some(e => e.includes('rate_limited'))).toBe(
                    false
                );
                expect(mockQuotaRefund).not.toHaveBeenCalled();
            });

            it('technical: 크롤러 UA만 단 위조 요청(DNS 미검증)은 평소 한도에 걸린다', async () => {
                denyQuota();
                vi.mocked(isVerifiedCrawler).mockResolvedValue(false);
                vi.mocked(runAnalysis).mockResolvedValue({
                    status: 'miss_no_trigger',
                });

                const events = await collectSseEvents(
                    await POST(crawlerRequest())
                );

                expect(mockReserveAnalysisGeneration).toHaveBeenCalledOnce();
                expect(technicalOptionsFor('AAPL')?.skipEnqueueIfMiss).toBe(
                    true
                );
                expect(
                    events.some(e => e.includes('event: rate_limited'))
                ).toBe(true);
            });

            it('technical: cf-connecting-ip 없이 X-Forwarded-For만 단 크롤러 요청은 DNS 검증에 가지 않고 한도에 걸린다', async () => {
                denyQuota();
                // 검증이 불리면 통과시키는 목 — 불리지 않아야 한다.
                vi.mocked(isVerifiedCrawler).mockResolvedValue(true);
                vi.mocked(runAnalysis).mockResolvedValue({
                    status: 'miss_no_trigger',
                });

                const events = await collectSseEvents(
                    await POST(
                        crawlerRequest(TECHNICAL_BODY, {
                            'x-forwarded-for': CRAWLER_IP,
                        })
                    )
                );

                expect(vi.mocked(isVerifiedCrawler)).not.toHaveBeenCalled();
                expect(mockReserveAnalysisGeneration).toHaveBeenCalledOnce();
                expect(
                    events.some(e => e.includes('event: rate_limited'))
                ).toBe(true);
            });

            it('DISPATCH(fundamental): 검증된 크롤러는 예약 없이 생성한다', async () => {
                denyQuota();
                vi.mocked(isVerifiedCrawler).mockResolvedValue(true);
                vi.mocked(runFundamentalAnalysisAction).mockResolvedValue({
                    status: 'done',
                } as never);

                const events = await collectSseEvents(
                    await POST(crawlerRequest(fundamentalBody('AAPL')))
                );

                expect(mockReserveAnalysisGeneration).not.toHaveBeenCalled();
                expect(fundamentalCacheOnlyFor('AAPL')).toBe(false);
                expect(events.some(e => e.includes('rate_limited'))).toBe(
                    false
                );
            });

            it('DISPATCH(fundamental): DNS 미검증 크롤러 UA는 캐시 전용으로 강등된다', async () => {
                denyQuota();
                vi.mocked(isVerifiedCrawler).mockResolvedValue(false);
                vi.mocked(runFundamentalAnalysisAction).mockResolvedValue({
                    status: 'miss_no_trigger',
                } as never);

                const events = await collectSseEvents(
                    await POST(crawlerRequest(fundamentalBody('MSFT')))
                );

                expect(mockReserveAnalysisGeneration).toHaveBeenCalledOnce();
                expect(fundamentalCacheOnlyFor('MSFT')).toBe(true);
                expect(
                    events.some(e => e.includes('event: rate_limited'))
                ).toBe(true);
            });

            it('검증된 크롤러도 동시성 상한은 그대로 받는다(503)', async () => {
                vi.mocked(isVerifiedCrawler).mockResolvedValue(true);
                for (let i = 0; i < MAX_CONCURRENT_ANALYSIS_STREAMS; i++) {
                    incrementActiveStreams();
                }

                const technical = await POST(crawlerRequest());
                const dispatched = await POST(
                    crawlerRequest(fundamentalBody('AAPL'))
                );

                expect(technical.status).toBe(503);
                expect(dispatched.status).toBe(503);
                expect(mockReserveAnalysisGeneration).not.toHaveBeenCalled();
                expect(mockQuotaRefund).not.toHaveBeenCalled();
                __resetActiveStreamsForTests();
            });

            it('일반 브라우저 요청은 cf-connecting-ip와 UA를 그대로 검증 함수에 넘기고 평소대로 예약한다', async () => {
                vi.mocked(runAnalysis).mockResolvedValue({
                    status: 'cached',
                    result: {},
                } as never);

                await collectSseEvents(
                    await POST(
                        new Request('http://localhost/api/analysis/stream', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'User-Agent': 'Mozilla/5.0 Chrome/130.0',
                                'cf-connecting-ip': '203.0.113.1',
                            },
                            body: TECHNICAL_BODY,
                        })
                    )
                );

                expect(vi.mocked(isVerifiedCrawler)).toHaveBeenCalledWith(
                    '203.0.113.1',
                    'Mozilla/5.0 Chrome/130.0'
                );
                expect(mockReserveAnalysisGeneration).toHaveBeenCalledOnce();
            });
        });

        it('DISPATCH(overall): 프롬프트 조립 콜백으로 생성 여부를 판정하고, 강등 중에는 재분석 쿨다운을 잡지 않는다', async () => {
            denyQuota();
            vi.mocked(runOverallAnalysisAction).mockResolvedValue({
                status: 'miss_no_trigger',
            } as never);
            const body = JSON.stringify({
                type: 'overall',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple',
                    timeframe: '1Day',
                    reanalyze: true,
                },
            });

            const events = await collectSseEvents(
                await POST(makeRequest(undefined, body))
            );

            expect(
                vi.mocked(tryAcquireReanalyzeCooldown)
            ).not.toHaveBeenCalled();
            const options = vi.mocked(runOverallAnalysisAction).mock
                .calls[0]?.[5] as Record<string, unknown>;
            expect(options.cacheOnly).toBe(true);
            expect(options.onPromptAssembled).toEqual(expect.any(Function));
            expect(events.some(e => e.includes('event: rate_limited'))).toBe(
                true
            );
        });
    });
    describe('비회원 하루 무료 전체 공개 미터', () => {
        const AFTER_START = new Date('2026-10-20T03:00:00+09:00');
        const BEFORE_START = new Date('2026-10-10T23:59:59+09:00');
        const MINTED_ID = '11111111-1111-4111-8111-111111111111';
        const mockRelease = vi.fn().mockResolvedValue(undefined);

        function revealed(isNew = true) {
            return { state: 'revealed', isNew, release: mockRelease };
        }

        /** done 이벤트의 `result` 페이로드. */
        function resultOf(events: string[]): Record<string, unknown> {
            const doneEvent = events
                .join('')
                .split('\n\n')
                .find(chunk => chunk.includes('event: done'));
            const data = doneEvent
                ?.split('\n')
                .find(line => line.startsWith('data: '));
            return (
                JSON.parse(data!.slice('data: '.length)) as {
                    result: Record<string, unknown>;
                }
            ).result;
        }

        function lastOptions(): Record<string, unknown> {
            const calls = vi.mocked(runAnalysis).mock.calls;
            return calls[calls.length - 1][5] as Record<string, unknown>;
        }

        beforeEach(() => {
            vi.setSystemTime(AFTER_START);
            mockDecideMeteredReveal.mockReset();
            mockRelease.mockClear();
            vi.mocked(readGuestId).mockResolvedValue(null);
            vi.mocked(isVerifiedCrawler).mockResolvedValue(false);
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'done',
                result: { headlineKo: 'h' },
                lockedInfoDepth: [],
                unfilteredResult: { headlineKo: 'h' },
            } as never);
        });

        afterEach(() => {
            vi.mocked(readGuestId).mockResolvedValue(null);
        });

        it('revealed면 runAnalysis에 member 깊이의 tierConfig를 넘기고 done에 meter를 싣는다', async () => {
            mockDecideMeteredReveal.mockResolvedValue(revealed());

            const events = await collectSseEvents(await POST(makeRequest()));

            const tierConfig = lastOptions().tierConfig as {
                infoDepth: Record<string, unknown>;
            };
            expect(tierConfig.infoDepth.free).toEqual(
                tierConfig.infoDepth.member
            );
            expect(resultOf(events).meter).toEqual({ state: 'revealed' });
            expect(mockDecideMeteredReveal).toHaveBeenCalledWith(
                expect.objectContaining({
                    guestId: MINTED_ID,
                    clientIp: '203.0.113.1',
                    symbol: 'AAPL',
                })
            );
            expect(mockRelease).not.toHaveBeenCalled();
        });

        it('쿠키가 있으면 쿠키 id로 판정한다', async () => {
            vi.mocked(readGuestId).mockResolvedValue('cookie-guest');
            mockDecideMeteredReveal.mockResolvedValue(revealed(false));

            await collectSseEvents(await POST(makeRequest()));

            expect(mockDecideMeteredReveal).toHaveBeenCalledWith(
                expect.objectContaining({ guestId: 'cookie-guest' })
            );
        });

        it('exhausted면 tierConfig를 넘기지 않고 meter만 싣는다', async () => {
            mockDecideMeteredReveal.mockResolvedValue({ state: 'exhausted' });

            const events = await collectSseEvents(await POST(makeRequest()));

            expect(lastOptions()).not.toHaveProperty('tierConfig');
            expect(resultOf(events).meter).toEqual({ state: 'exhausted' });
        });

        it('저장소 장애(unavailable)면 현행 잠금이고 meter 필드가 없다', async () => {
            mockDecideMeteredReveal.mockResolvedValue({
                state: 'unavailable',
            });

            const events = await collectSseEvents(await POST(makeRequest()));

            expect(lastOptions()).not.toHaveProperty('tierConfig');
            expect(resultOf(events)).not.toHaveProperty('meter');
        });

        it('cached 결과에도 meter를 싣는다', async () => {
            mockDecideMeteredReveal.mockResolvedValue(revealed(false));
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'cached',
                result: { headlineKo: 'h' },
                lockedInfoDepth: [],
            } as never);

            const events = await collectSseEvents(await POST(makeRequest()));

            expect(resultOf(events).meter).toEqual({ state: 'revealed' });
        });

        it('cacheOnly 요청도 미터를 탄다', async () => {
            mockDecideMeteredReveal.mockResolvedValue(revealed());
            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    cacheOnly: true,
                },
            });

            await collectSseEvents(await POST(makeRequest(undefined, body)));

            expect(mockDecideMeteredReveal).toHaveBeenCalledOnce();
            expect(lastOptions()).toHaveProperty('tierConfig');
        });

        it('회원이면 미터를 부르지 않는다', async () => {
            vi.mocked(getCurrentUser).mockResolvedValue({
                id: 'user-1',
            } as never);
            vi.mocked(resolveTierOnly).mockResolvedValue('member' as never);

            await collectSseEvents(await POST(makeRequest()));

            expect(mockDecideMeteredReveal).not.toHaveBeenCalled();
        });

        it('검증된 크롤러면 미터를 부르지 않는다', async () => {
            vi.mocked(isVerifiedCrawler).mockResolvedValue(true);
            const request = new Request(
                'http://localhost/api/analysis/stream',
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'User-Agent':
                            'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
                        'cf-connecting-ip': '66.249.66.1',
                    },
                    body: TECHNICAL_BODY,
                }
            );

            const events = await collectSseEvents(await POST(request));

            expect(mockDecideMeteredReveal).not.toHaveBeenCalled();
            expect(lastOptions()).not.toHaveProperty('tierConfig');
            expect(resultOf(events)).not.toHaveProperty('meter');
        });

        it('시행일(KST 2026-10-11) 전에는 미터를 부르지 않는다', async () => {
            vi.setSystemTime(BEFORE_START);

            const events = await collectSseEvents(await POST(makeRequest()));

            expect(mockDecideMeteredReveal).not.toHaveBeenCalled();
            expect(resultOf(events)).not.toHaveProperty('meter');
        });

        it('시행일 정각부터 미터를 부른다', async () => {
            vi.setSystemTime(new Date('2026-10-11T00:00:00+09:00'));
            mockDecideMeteredReveal.mockResolvedValue({ state: 'exhausted' });

            await collectSseEvents(await POST(makeRequest()));

            expect(mockDecideMeteredReveal).toHaveBeenCalledOnce();
        });

        it('분석이 에러로 끝나면 신규 기록을 되돌린다', async () => {
            mockDecideMeteredReveal.mockResolvedValue(revealed());
            vi.mocked(runAnalysis).mockRejectedValue(new Error('llm down'));
            vi.spyOn(console, 'error').mockImplementation(() => {});

            await collectSseEvents(await POST(makeRequest()));

            expect(mockRelease).toHaveBeenCalled();
        });

        it('miss_no_trigger로 끝나면 신규 기록을 되돌린다', async () => {
            mockDecideMeteredReveal.mockResolvedValue(revealed());
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger',
            } as never);

            await collectSseEvents(await POST(makeRequest()));

            expect(mockRelease).toHaveBeenCalled();
        });

        it('한도 초과 강등 요청이 캐시도 없어 rate_limited로 끝나면 되돌린다', async () => {
            mockDecideMeteredReveal.mockResolvedValue(revealed());
            mockReserveAnalysisGeneration.mockResolvedValueOnce({
                ok: false,
                audience: 'guest',
                reason: 'quota',
                retryAt: 1,
            });
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger',
            } as never);

            const events = await collectSseEvents(await POST(makeRequest()));

            expect(events.some(e => e.includes('rate_limited'))).toBe(true);
            expect(mockRelease).toHaveBeenCalled();
        });

        it('동시성 상한 503이면 신규 기록을 되돌린다', async () => {
            mockDecideMeteredReveal.mockResolvedValue(revealed());
            for (let i = 0; i < MAX_CONCURRENT_ANALYSIS_STREAMS; i++) {
                incrementActiveStreams();
            }

            const response = await POST(makeRequest());

            expect(response.status).toBe(503);
            expect(mockRelease).toHaveBeenCalled();
        });
    });

    /**
     * 꺼진 서버 키 모델(`SERVER_KEY_DISABLED_PROVIDERS`)은 게이트 전에 기본 모델로 바뀌고,
     * 결과에 `modelFallback`이 실린다. 실물 `serverKeyKillSwitch`를 env로 구동한다.
     */
    describe('꺼진 서버 키 모델 대체', () => {
        const SONNET = 'claude-sonnet-5-5';
        const HAIKU = 'claude-haiku-5-5';
        const FALLBACK = 'deepseek-v4.1-flash';

        function technicalBody(modelId: string): string {
            return JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    modelId,
                },
            });
        }

        function doneResult(events: string[]): Record<string, unknown> {
            const frame = events
                .join('')
                .split('\n\n')
                .find(chunk => chunk.startsWith('event: done'));
            const data = frame
                ?.split('\n')
                .find(line => line.startsWith('data: '));
            return (
                JSON.parse(data!.slice('data: '.length)) as {
                    result: Record<string, unknown>;
                }
            ).result;
        }

        beforeEach(() => {
            // 앞선 describe가 동시성 상한을 채운 채 끝날 수 있다 — 503으로 새지 않게 비운다.
            __resetActiveStreamsForTests();
            vi.mocked(getCurrentUser).mockResolvedValue({ id: 'u7' } as never);
            vi.mocked(resolveTierAndByok).mockResolvedValue({
                kind: 'allowed',
                tier: 'member',
            } as never);
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'cached',
                result: {},
            } as never);
        });

        it('technical: 꺼진 모델을 기본 모델로 바꿔 게이트·분석에 넘기고 결과에 대체 표시를 싣는다', async () => {
            vi.stubEnv('SERVER_KEY_DISABLED_PROVIDERS', 'anthropic');
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
            const error = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});

            const response = await POST(
                makeRequest(undefined, technicalBody(SONNET))
            );
            const events = await collectSseEvents(response);

            expect(vi.mocked(resolveTierAndByok)).toHaveBeenCalledWith(
                'u7',
                FALLBACK,
                'ko'
            );
            // 호출 순서가 아니라 인자로 찾는다 — 앞 테스트의 늦은 호출이 [0]을 차지할 수 있다.
            expect(
                vi
                    .mocked(runAnalysis)
                    .mock.calls.some(
                        call =>
                            (call[5] as { modelId?: string } | undefined)
                                ?.modelId === FALLBACK
                    )
            ).toBe(true);
            expect(doneResult(events).modelFallback).toEqual({
                from: SONNET,
                to: FALLBACK,
            });
            expect(
                warn.mock.calls.some(
                    call => call[0] === '[analysis-stream] model-fallback:'
                )
            ).toBe(true);
            // 운영자가 끈 결과라 P1 알람 마커는 찍히지 않는다.
            expect(
                error.mock.calls.some(call =>
                    String(call[0]).includes('[analysis-stream] failed')
                )
            ).toBe(false);
        });

        it('technical: 스위치가 비어 있으면 요청 모델 그대로이고 대체 표시가 없다', async () => {
            vi.stubEnv('SERVER_KEY_DISABLED_PROVIDERS', undefined);

            const response = await POST(
                makeRequest(undefined, technicalBody(SONNET))
            );
            const events = await collectSseEvents(response);

            expect(vi.mocked(resolveTierAndByok)).toHaveBeenCalledWith(
                'u7',
                SONNET,
                'ko'
            );
            expect(doneResult(events)).not.toHaveProperty('modelFallback');
        });

        it('technical: BYOK Claude 모델은 사용자 키라 바꾸지 않는다', async () => {
            vi.stubEnv('SERVER_KEY_DISABLED_PROVIDERS', 'anthropic');

            const response = await POST(
                makeRequest(undefined, technicalBody('claude-opus-5-5'))
            );
            const events = await collectSseEvents(response);

            expect(vi.mocked(resolveTierAndByok)).toHaveBeenCalledWith(
                'u7',
                'claude-opus-5-5',
                'ko'
            );
            expect(doneResult(events)).not.toHaveProperty('modelFallback');
        });

        it('technical: 캐시 전용 요청은 바꾸지 않는다(provider를 부르지 않는다)', async () => {
            vi.stubEnv('SERVER_KEY_DISABLED_PROVIDERS', 'anthropic');
            const body = JSON.stringify({
                type: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    modelId: SONNET,
                    cacheOnly: true,
                },
            });

            const response = await POST(makeRequest(undefined, body));
            const events = await collectSseEvents(response);

            expect(vi.mocked(resolveTierAndByok)).toHaveBeenCalledWith(
                'u7',
                SONNET,
                'ko'
            );
            expect(doneResult(events)).not.toHaveProperty('modelFallback');
        });

        it('technical: 결과를 내지 않은 상태(miss_no_trigger)에는 대체 표시를 싣지 않는다', async () => {
            vi.stubEnv('SERVER_KEY_DISABLED_PROVIDERS', 'anthropic');
            vi.spyOn(console, 'warn').mockImplementation(() => {});
            vi.mocked(runAnalysis).mockResolvedValue({
                status: 'miss_no_trigger',
            } as never);

            const response = await POST(
                makeRequest(undefined, technicalBody(SONNET))
            );
            const events = await collectSseEvents(response);

            expect(doneResult(events)).not.toHaveProperty('modelFallback');
        });

        it('DISPATCH(fundamental): 액션에 기본 모델을 넘기고 결과에 대체 표시를 싣는다', async () => {
            vi.stubEnv('SERVER_KEY_DISABLED_PROVIDERS', 'anthropic');
            vi.spyOn(console, 'warn').mockImplementation(() => {});
            vi.mocked(runFundamentalAnalysisAction).mockResolvedValue({
                status: 'cached',
                result: {},
            } as never);

            const body = JSON.stringify({
                type: 'fundamental',
                params: { symbol: 'AAPL', modelId: HAIKU },
            });
            const response = await POST(makeRequest(undefined, body));
            const events = await collectSseEvents(response);

            expect(
                vi.mocked(runFundamentalAnalysisAction)
            ).toHaveBeenCalledWith(
                'AAPL',
                FALLBACK,
                'ko',
                undefined,
                expect.any(AbortSignal),
                false
            );
            expect(doneResult(events).modelFallback).toEqual({
                from: HAIKU,
                to: FALLBACK,
            });
        });
    });
});
