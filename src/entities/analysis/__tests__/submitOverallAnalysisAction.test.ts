// vi.mock은 vitest가 import 위로 hoist하지만, 가독성을 위해 소스 코드에서도 모든 import보다 위에 둔다.
vi.mock('next/headers', () => ({
    headers: vi.fn(() => Promise.resolve(new Headers())),
}));

// action이 core로 forwarding하는 인자 shape, OI-stale 게이팅, financials scorecard
// 주입을 검증한다. requireActual로 타입 surface를 합치고 핵심 3개 export를 override한다.
vi.mock('@y0ngha/siglens-core', async () => {
    const actual = await vi.importActual<typeof import('@y0ngha/siglens-core')>(
        '@y0ngha/siglens-core'
    );
    return {
        ...actual,
        runOverallAnalysis: vi.fn(),
        isEtRegularSessionOpen: vi.fn(),
        computeFinancialsScorecard: vi.fn(),
    };
});

vi.mock('@/shared/api/fmp/fundamentalClient', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/api/fmp/fundamentalClient')
    >()),
    FmpFundamentalClient: vi.fn().mockImplementation(function () {
        return {};
    }),
}));

vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn().mockReturnValue({ db: {} }),
}));

vi.mock('@/entities/news-article/api', async () => {
    const actual = await vi.importActual('@/entities/news-article/api');
    return {
        ...actual,
        DrizzleNewsRepository: vi.fn().mockImplementation(function () {
            return {
                listBySymbol: vi.fn(),
            };
        }),
    };
});

vi.mock('@/entities/earnings-report/api', () => {
    const listEarningsDatesMock = vi.fn(
        async (..._args: unknown[]): Promise<readonly string[] | undefined> =>
            undefined
    );
    return {
        getNextEarningsReport: vi.fn(),
        listEarningsDates: listEarningsDatesMock,
        listEarningsDatesAfterRefresh: vi.fn(
            (refresh: Promise<unknown>, ...rest: [string, unknown]) =>
                refresh.then(
                    () => listEarningsDatesMock(...rest),
                    () => undefined
                )
        ),
        resolveEarningsDates: vi.fn(async () => undefined),
    };
});

// 매크로 캘린더 헬퍼 — 호출처가 결과를 그대로 `macroCalendar`로 넘기는지 확인한다.
vi.mock('@/entities/economy/api/loadNewsMacroCalendar', () => ({
    loadNewsMacroCalendar: vi.fn(async () => [
        {
            date: '2026-09-30 18:00:00',
            event: 'Fed Interest Rate Decision',
            impact: 'High',
            actual: null,
            estimate: null,
            previous: null,
            unit: '%',
        },
    ]),
}));

vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: vi.fn(),
}));

vi.mock('@/shared/lib/byokGate', () => ({
    resolveTierAndByok: vi.fn(),
    resolveReasoning: vi.fn(
        (tier: string, clientReasoning?: boolean) =>
            tier !== 'free' && clientReasoning === true
    ),
    buildGateError: vi.fn((code: string) => ({
        code,
        message: `mock-${code}`,
    })),
}));

vi.mock('@/entities/options-chain/server/optionsDataCache', () => ({
    fetchOptionsSnapshot: vi.fn(),
}));

vi.mock('@/shared/lib/options/openInterestStale', () => ({
    isOpenInterestSnapshotStale: vi.fn(),
}));

vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: vi.fn(() => mockProvider),
}));

vi.mock(
    '@/entities/financials-statements/server/getFinancialsSnapshot',
    () => ({
        getFinancialsSnapshot: vi.fn(),
    })
);

const { mockResolveHoldingPositionBucket } = vi.hoisted(() => ({
    mockResolveHoldingPositionBucket: vi.fn(),
}));
vi.mock('@/entities/portfolio/server/resolveHoldingPositionBucket', () => ({
    resolveHoldingPositionBucket: mockResolveHoldingPositionBucket,
}));

// 종목 호가표 조회는 yahoo를 탄다 — 테스트는 네트워크 없이 주식 표로 고정한다.
vi.mock('@/entities/ticker/server/resolveKrxTickTable', () => ({
    resolveKrxTickTable: vi.fn().mockResolvedValue('share'),
}));
vi.mock('@/entities/ticker/server/getAssetInfo', () => ({
    getAssetInfo: vi.fn(async () => null),
}));
vi.mock('@/entities/ticker/lib/resolveMarketProfile', () => ({
    resolveMarketProfile: vi.fn().mockResolvedValue('us-equity'),
}));

// 실제 매핑을 그대로 쓴다 — KR 세션이 US와 구별돼야 `session` 전달을 시장별로 단언할 수 있다.
vi.mock('@/shared/api/market/sessionSpecFor', async importOriginal => {
    const actual =
        await importOriginal<
            typeof import('@/shared/api/market/sessionSpecFor')
        >();
    return {
        ...actual,
        sessionSpecFor: vi.fn(actual.sessionSpecFor),
    };
});

import {
    isEtRegularSessionOpen,
    runOverallAnalysis,
    computeFinancialsScorecard,
    CRYPTO_SESSION,
    US_EQUITY_SESSION,
    type ModelId,
    type OptionsSnapshot,
    type RunOverallAnalysisResult,
    type EnrichedNewsItem,
    type EarningsCalendarItem,
    type FinancialsSnapshot,
    type FinancialsScorecard,
} from '@y0ngha/siglens-core';
import { headers } from 'next/headers';
import type { MockedFunction, MockedClass, Mock } from 'vitest';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { getNextEarningsReport } from '@/entities/earnings-report/api';
import { getFinancialsSnapshot } from '@/entities/financials-statements/server/getFinancialsSnapshot';
import { DrizzleNewsRepository } from '@/entities/news-article/api';
import { MAX_AGGREGATE_NEWS_ITEMS } from '@/entities/news-article/lib/newsAnalysisSelection';
import { fetchOptionsSnapshot } from '@/entities/options-chain/server/optionsDataCache';
import { resolveMarketProfile } from '@/entities/ticker/lib/resolveMarketProfile';
import { getCachedMarketDataProvider } from '@/shared/api/market/getCachedMarketDataProvider';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';
import { benchmarkFor } from '@/shared/config/marketProfile/benchmark';
import { resolveTierAndByok } from '@/shared/lib/byokGate';
import { isOpenInterestSnapshotStale } from '@/shared/lib/options/openInterestStale';
import type { AnalysisGateError } from '@/shared/lib/types';
import { runOverallAnalysisAction } from '../actions/runOverallAnalysisAction';

const mockProvider = {} as import('@y0ngha/siglens-core').MarketDataProvider;

const mockHeaders = headers as MockedFunction<typeof headers>;
const MockNewsRepository = DrizzleNewsRepository as MockedClass<
    typeof DrizzleNewsRepository
>;
const mockGetNextEarningsReport = getNextEarningsReport as MockedFunction<
    typeof getNextEarningsReport
>;

const mockRunOverallAnalysis = runOverallAnalysis as MockedFunction<
    typeof runOverallAnalysis
>;
const mockGetCurrentUser = getCurrentUser as MockedFunction<
    typeof getCurrentUser
>;
const mockResolveTierAndByok = resolveTierAndByok as MockedFunction<
    typeof resolveTierAndByok
>;
const mockFetchSnapshot = fetchOptionsSnapshot as MockedFunction<
    typeof fetchOptionsSnapshot
>;
const mockIsRegularSession = isEtRegularSessionOpen as MockedFunction<
    typeof isEtRegularSessionOpen
>;
const mockIsOiStale = isOpenInterestSnapshotStale as MockedFunction<
    typeof isOpenInterestSnapshotStale
>;
const mockGetFinancialsSnapshot = getFinancialsSnapshot as MockedFunction<
    typeof getFinancialsSnapshot
>;
const mockComputeFinancialsScorecard =
    computeFinancialsScorecard as MockedFunction<
        typeof computeFinancialsScorecard
    >;
const mockGetCachedMarketDataProvider =
    getCachedMarketDataProvider as MockedFunction<
        typeof getCachedMarketDataProvider
    >;
const mockResolveMarketProfile = resolveMarketProfile as MockedFunction<
    typeof resolveMarketProfile
>;

function makeSnapshot(): OptionsSnapshot {
    return {
        symbol: 'AAPL',
        underlyingPrice: 150,
        capturedAt: '2026-05-22T13:30:00Z',
        chains: [],
    };
}

const ANALYZED_ROW = {
    id: 'abc123',
    symbol: 'AAPL',
    source: 'Reuters',
    url: 'https://reuters.com/aapl',
    publishedAt: '2025-07-01T10:00:00.000Z',
    titleEn: 'Apple earnings beat',
    bodyEn: 'Apple reported...',
    titleKo: '애플 실적 예상치 상회',
    bodyKo: '애플이 보고했다...',
    summaryKo: '긍정적 실적 발표',
    sentiment: 'bullish',
    priceImpact: 'positive',
    category: 'earnings',
    analyzedAt: new Date('2025-07-01T11:00:00.000Z'),
};

const UNANALYZED_ROW = {
    ...ANALYZED_ROW,
    id: 'def456',
    titleKo: null,
    bodyKo: null,
    summaryKo: null,
    priceImpact: null,
    sentiment: null,
    category: null,
    analyzedAt: null,
};

const NEXT_EARNINGS: EarningsCalendarItem = {
    symbol: 'AAPL',
    earningsDate: '2025-08-01',
    epsActual: null,
    epsEstimated: 1.4,
    revenueActual: null,
    revenueEstimated: 88_000_000_000,
    lastUpdated: '2025-07-15',
};

const SUBMITTED_RESULT: RunOverallAnalysisResult = {
    status: 'done',
    result: { summary: 'ok' } as never,
};

const MODEL_ID = 'gemini-3.5-flash-lite' as ModelId;
const PREMIUM_MODEL = 'claude-opus-5-5' as ModelId;

const gateError: AnalysisGateError = {
    code: 'tier_premium_blocked',
    message: 'mock-tier_premium_blocked',
};

describe('runOverallAnalysisAction 함수는', () => {
    let mockListBySymbol: Mock;

    beforeEach(() => {
        mockRunOverallAnalysis.mockReset();
        mockGetCurrentUser.mockReset();
        mockResolveTierAndByok.mockReset();
        MockNewsRepository.mockClear();
        mockGetNextEarningsReport.mockReset();
        mockFetchSnapshot.mockReset();
        mockIsRegularSession.mockReset();
        mockIsOiStale.mockReset();
        mockGetFinancialsSnapshot.mockReset();
        mockComputeFinancialsScorecard.mockReset();

        mockListBySymbol = vi.fn().mockResolvedValue([]);
        mockGetNextEarningsReport.mockResolvedValue(null);

        MockNewsRepository.mockImplementation(function () {
            return { listBySymbol: mockListBySymbol } as never;
        });

        mockGetCurrentUser.mockResolvedValue(null);
        mockResolveTierAndByok.mockResolvedValue({
            kind: 'allowed',
            tier: 'free' as never,
        });
        // 기본값: 옵션 스냅샷 없음 + 정규장 외 + stale false 처리.
        // 옵션 axis 통합 전 기존 케이스가 영향받지 않도록 안전한 디폴트.
        mockFetchSnapshot.mockResolvedValue(null);
        mockIsRegularSession.mockReturnValue(false);
        mockIsOiStale.mockReturnValue(false);
        mockRunOverallAnalysis.mockResolvedValue(SUBMITTED_RESULT);
        // 기본값: financials 스냅샷 없음 + scorecard undefined (기존 테스트 영향 방지)
        mockGetFinancialsSnapshot.mockResolvedValue({} as FinancialsSnapshot);
        mockComputeFinancialsScorecard.mockReturnValue(
            undefined as unknown as FinancialsScorecard
        );
    });

    it('symbol, timeframe, modelId를 runOverallAnalysis에 전달한다', async () => {
        mockRunOverallAnalysis.mockResolvedValueOnce(SUBMITTED_RESULT);

        await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko'
        );

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({
                symbol: 'AAPL',
                timeframe: '1Day',
                modelId: MODEL_ID,
                marketDataProvider: mockProvider,
            })
        );
    });

    it('titleKo가 null인 미분석 뉴스를 필터링하고 enrichedNews만 전달한다', async () => {
        mockListBySymbol.mockResolvedValue([ANALYZED_ROW, UNANALYZED_ROW]);
        mockRunOverallAnalysis.mockResolvedValueOnce(SUBMITTED_RESULT);

        await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko'
        );

        const callArg = mockRunOverallAnalysis.mock.calls[0]?.[0];
        expect(callArg?.newsItems).toHaveLength(1);
        const item = callArg?.newsItems?.[0] as EnrichedNewsItem;
        expect(item.card.titleKo).toBe('애플 실적 예상치 상회');
    });

    it('news input은 buildAnalysisNewsItems pipeline을 거쳐 MAX_AGGREGATE_NEWS_ITEMS로 cap된다', async () => {
        // pipeline 자체 검증은 buildAnalysisNewsItems.test.ts에서 망라.
        // 여기는 통합 — overall action이 그 함수를 통과시키는지만 확인.
        const rows = Array.from(
            { length: MAX_AGGREGATE_NEWS_ITEMS + 5 },
            (_, i) => ({
                ...ANALYZED_ROW,
                id: `id-${i}`,
            })
        );
        mockListBySymbol.mockResolvedValue(rows);
        mockRunOverallAnalysis.mockResolvedValueOnce(SUBMITTED_RESULT);

        await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko'
        );

        const callArg = mockRunOverallAnalysis.mock.calls[0]?.[0];
        expect(callArg?.newsItems).toHaveLength(MAX_AGGREGATE_NEWS_ITEMS);
    });

    it('다음 실적 발표가 있으면 upcomingCalendar에 포함한다', async () => {
        mockGetNextEarningsReport.mockResolvedValue(NEXT_EARNINGS);
        mockRunOverallAnalysis.mockResolvedValueOnce(SUBMITTED_RESULT);

        await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko'
        );

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ upcomingCalendar: [NEXT_EARNINGS] })
        );
    });

    it('다음 실적 발표가 없으면 upcomingCalendar는 빈 배열이다', async () => {
        mockRunOverallAnalysis.mockResolvedValueOnce(SUBMITTED_RESULT);

        await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko'
        );

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ upcomingCalendar: [] })
        );
    });

    it('매크로 캘린더 헬퍼 결과를 macroCalendar로 전달한다', async () => {
        mockRunOverallAnalysis.mockResolvedValueOnce(SUBMITTED_RESULT);

        await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko'
        );

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({
                macroCalendar: [
                    expect.objectContaining({
                        event: 'Fed Interest Rate Decision',
                    }),
                ],
            })
        );
    });

    it('underlying 함수의 결과를 그대로 반환한다', async () => {
        mockRunOverallAnalysis.mockResolvedValueOnce(SUBMITTED_RESULT);

        const result = await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko'
        );

        expect(result).toBe(SUBMITTED_RESULT);
    });

    it('returns ai_server_unstable when the AI provider fails (retry exhausted)', async () => {
        mockRunOverallAnalysis.mockRejectedValueOnce(
            new Error('AI_SERVER_UNSTABLE')
        );

        const result = await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko'
        );

        expect(result).toMatchObject({
            status: 'error',
            error: expect.objectContaining({ code: 'ai_server_unstable' }),
        });
    });

    it('내부에서 예외가 발생하면 status: error를 반환한다', async () => {
        mockRunOverallAnalysis.mockRejectedValueOnce(new Error('unexpected'));

        const result = await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko'
        );

        expect(result).toMatchObject({
            status: 'error',
            error: expect.objectContaining({ code: 'unexpected_error' }),
        });
    });

    it('returns blocked result when gate.kind === "blocked"', async () => {
        mockGetCurrentUser.mockResolvedValue({ id: 'u1' } as never);
        mockResolveTierAndByok.mockResolvedValue({
            kind: 'blocked',
            error: gateError,
        });

        const result = await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            PREMIUM_MODEL,
            'ko'
        );

        expect(result).toEqual({ status: 'error', error: gateError });
        expect(mockRunOverallAnalysis).not.toHaveBeenCalled();
    });

    it('forwards tier as top-level and technical axis tierContext when gate allowed', async () => {
        mockGetCurrentUser.mockResolvedValue({ id: 'u1' } as never);
        mockResolveTierAndByok.mockResolvedValue({
            kind: 'allowed',
            tier: 'member' as never,
        });

        await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko'
        );

        const callArg = mockRunOverallAnalysis.mock.calls[0]?.[0];
        expect(callArg).toMatchObject({
            tier: 'member',
            technical: { tierContext: { tier: 'member' } },
        });
    });

    it('technicalPriorAnalyses·marketEvents를 technical 축에 넘겨 technical 탭과 캐시 키를 맞춘다', async () => {
        mockGetCurrentUser.mockResolvedValue({ id: 'u1' } as never);
        mockResolveTierAndByok.mockResolvedValue({
            kind: 'allowed',
            tier: 'member' as never,
        });
        // 두 필드는 서로 다른 recency 윈도우로 읽은 별개의 배열이다(S2) —
        // 일부러 다른 값을 써서 혼선(과거의 단일 `priorAnalyses` 공유 버그)이
        // 재발하면 이 테스트가 잡아낸다.
        const technicalPriorAnalyses = [
            { generatedAt: new Date('2026-08-01'), trend: 'bearish' },
        ] as never;
        const priorAnalyses = [
            { generatedAt: new Date('2026-07-01'), trend: 'bullish' },
        ] as never;
        const marketEvents = [
            {
                publishedAt: new Date('2026-08-01T14:30:00Z'),
                category: 'earnings',
                sentiment: 'bullish',
                impact: 'high',
            },
        ] as never;

        await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko',
            { priorAnalyses, technicalPriorAnalyses, marketEvents }
        );

        const callArg = mockRunOverallAnalysis.mock.calls[0]?.[0];
        expect(callArg?.technical).toEqual({
            tierContext: { userId: 'u1', tier: 'member' },
            priorAnalyses: technicalPriorAnalyses,
            marketEvents,
            session: US_EQUITY_SESSION,
            benchmark: benchmarkFor('us-equity', 'AAPL'),
        });
        // 최상위 priorAnalyses(overall 프롬프트용)는 technical 축과 다른 값을
        // 그대로 유지한다 — 둘이 같은 배열로 뭉개지면 안 된다.
        expect(callArg?.priorAnalyses).toBe(priorAnalyses);
    });

    it('보유 종목이 있는 회원의 포지션 버킷을 technical 축에 넘겨 technical 탭 `:pos=` 키를 맞춘다', async () => {
        mockGetCurrentUser.mockResolvedValue({ id: 'u-bucket' } as never);
        mockResolveTierAndByok.mockResolvedValue({
            kind: 'allowed',
            tier: 'member' as never,
        });
        mockResolveHoldingPositionBucket.mockResolvedValueOnce('profit');

        await runOverallAnalysisAction(
            'BUCKET',
            'Bucket Inc.',
            '1Day',
            MODEL_ID,
            'ko',
            {}
        );

        expect(mockResolveHoldingPositionBucket).toHaveBeenCalledWith(
            expect.objectContaining({
                userId: 'u-bucket',
                tier: 'member',
                symbol: 'BUCKET',
            })
        );
        const call = mockRunOverallAnalysis.mock.calls.find(
            c => c[0]?.symbol === 'BUCKET'
        );
        expect(call?.[0]?.technical).toMatchObject({
            positionBucket: 'profit',
        });
    });

    it('두 값이 없으면 technical 축에 키 자체를 싣지 않는다', async () => {
        mockGetCurrentUser.mockResolvedValue(null as never);
        mockResolveTierAndByok.mockResolvedValue({
            kind: 'allowed',
            tier: 'free' as never,
        });

        await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko'
        );

        const technical = mockRunOverallAnalysis.mock.calls[0]?.[0].technical;
        expect(technical).not.toHaveProperty('priorAnalyses');
        expect(technical).not.toHaveProperty('marketEvents');
    });

    it('forwards userApiKey as top-level when present in gate result', async () => {
        mockGetCurrentUser.mockResolvedValue({ id: 'u1' } as never);
        mockResolveTierAndByok.mockResolvedValue({
            kind: 'allowed',
            tier: 'free' as never,
            userApiKey: 'usr-key',
        });

        await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            PREMIUM_MODEL,
            'ko'
        );

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ userApiKey: 'usr-key' })
        );
    });

    it('omits userApiKey when not in gate result', async () => {
        mockGetCurrentUser.mockResolvedValue({ id: 'u1' } as never);
        mockResolveTierAndByok.mockResolvedValue({
            kind: 'allowed',
            tier: 'pro' as never,
            // no userApiKey
        });

        await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            PREMIUM_MODEL,
            'ko'
        );

        const callArg = mockRunOverallAnalysis.mock.calls[0]?.[0];
        expect(callArg).toBeDefined();
        expect(callArg).not.toHaveProperty('userApiKey');
    });

    it('passes null userId when getCurrentUser returns null', async () => {
        mockGetCurrentUser.mockResolvedValue(null);
        mockResolveTierAndByok.mockResolvedValue({
            kind: 'allowed',
            tier: 'free' as never,
        });

        await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko'
        );

        expect(mockResolveTierAndByok).toHaveBeenCalledWith(
            null,
            MODEL_ID,
            'ko'
        );
    });

    it('technical axis tierContext.userId matches the resolved userId', async () => {
        mockGetCurrentUser.mockResolvedValue({ id: 'user-abc' } as never);
        mockResolveTierAndByok.mockResolvedValue({
            kind: 'allowed',
            tier: 'pro' as never,
        });

        await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko'
        );

        const callArg = mockRunOverallAnalysis.mock.calls[0]?.[0];
        expect(callArg?.technical).toMatchObject({
            tierContext: { userId: 'user-abc', tier: 'pro' },
        });
    });

    /**
     * 2026-09-27: `skipEnqueueIfMiss`는 더 이상 요청 UA로 갈리지 않는다 — 봇의
     * 캐시 미스도 사람과 같은 본문을 생성해야 한다(route.ts 상단 불변식).
     * 봇 UA를 넣어도 `false`가 나와야 한다는 게 바로 그 회귀 가드다: `isBot(...)`
     * 기반 분기가 되돌아오면 이 테스트가 `true`를 보고 실패한다.
     */
    it('passes skipEnqueueIfMiss: false to siglens-core even when request UA is a bot', async () => {
        // 액션은 더 이상 headers()를 읽지 않는다. 이 봇 UA는 죽은 설정이 아니라
        // 회귀 가드다: isBot(headers) 기반 분기가 되돌아오면 여기서 true가 나와 실패한다.
        mockHeaders.mockResolvedValueOnce(
            new Headers({
                'user-agent':
                    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
            })
        );

        await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko'
        );

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ skipEnqueueIfMiss: false })
        );
    });

    it('passes skipEnqueueIfMiss: false to siglens-core when request UA is not a bot', async () => {
        await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko'
        );

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ skipEnqueueIfMiss: false })
        );
    });

    it('passes skipEnqueueIfMiss: true when the route downgrades to cacheOnly (generation quota)', async () => {
        await runOverallAnalysisAction(
            'AAPL',
            'Apple Inc.',
            '1Day',
            MODEL_ID,
            'ko',
            { cacheOnly: true }
        );

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ skipEnqueueIfMiss: true })
        );
    });

    describe('options axis integration', () => {
        it('passes optionsSnapshot + optionsOiStale to core', async () => {
            mockFetchSnapshot.mockResolvedValueOnce(makeSnapshot());
            mockIsRegularSession.mockReturnValueOnce(false);
            mockIsOiStale.mockReturnValueOnce(true);

            await runOverallAnalysisAction(
                'AAPL',
                'Apple Inc.',
                '1Day',
                MODEL_ID,
                'ko'
            );

            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({
                    optionsSnapshot: expect.any(Object),
                    optionsOiStale: true,
                })
            );
        });

        it('passes optionsSnapshot=undefined for NoChains symbols', async () => {
            mockFetchSnapshot.mockResolvedValueOnce(null);

            await runOverallAnalysisAction(
                'SPXUSD',
                'S&P',
                '1Day',
                MODEL_ID,
                'ko'
            );

            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ optionsSnapshot: undefined })
            );
        });

        it('forwards force=true through to core', async () => {
            await runOverallAnalysisAction(
                'AAPL',
                'Apple Inc.',
                '1Day',
                MODEL_ID,
                'ko',
                { force: true }
            );

            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ force: true })
            );
        });

        it('does not force when called without options arg', async () => {
            await runOverallAnalysisAction(
                'AAPL',
                'Apple Inc.',
                '1Day',
                MODEL_ID,
                'ko'
            );

            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.not.objectContaining({ force: true })
            );
        });

        it('passes optionsOiStale=false during regular session even if snapshot stale', async () => {
            mockFetchSnapshot.mockResolvedValueOnce(makeSnapshot());
            mockIsRegularSession.mockReturnValueOnce(true);
            mockIsOiStale.mockReturnValueOnce(true);

            await runOverallAnalysisAction(
                'AAPL',
                'Apple Inc.',
                '1Day',
                MODEL_ID,
                'ko'
            );

            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ optionsOiStale: false })
            );
        });

        it('falls back to optionsSnapshot=undefined when fetchOptionsSnapshot rejects', async () => {
            // graceful degradation: 옵션 데이터 fetch가 실패해도 다른 3축으로
            // 종합 분석을 계속 진행해야 한다 (spec §2 row 1 NoChains와 동일 경로).
            mockFetchSnapshot.mockRejectedValueOnce(new Error('timeout'));

            const result = await runOverallAnalysisAction(
                'AAPL',
                'Apple Inc.',
                '1Day',
                MODEL_ID,
                'ko'
            );

            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({
                    optionsSnapshot: undefined,
                    optionsOiStale: false,
                })
            );
            // 정상 흐름 유지 — error로 빠지지 않는다.
            expect(result).toBe(SUBMITTED_RESULT);
        });

        /**
         * 2026-09-27: 봇 UA여도 options snapshot fetch를 건너뛰지 않는다 — 건너뛰면
         * 봇의 캐시 미스가 사람보다 빈약한 입력으로 생성되어, 같은 캐시 키에
         * 서로 다른 본문이 생긴다(route.ts 상단 불변식). 이 테스트가 없으면
         * bot 트래픽 skip 분기가 되돌아와도 `mockFetchSnapshot`이
         * 호출되지 않는 걸 놓친다.
         */
        it('봇 UA여도 options snapshot fetch를 건너뛰지 않는다', async () => {
            // 액션은 더 이상 headers()를 읽지 않는다. 이 봇 UA는 죽은 설정이 아니라
            // 회귀 가드다: isBot(headers) 기반 분기가 되돌아오면 여기서 true가 나와 실패한다.
            mockHeaders.mockResolvedValueOnce(
                new Headers({
                    'user-agent':
                        'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
                })
            );
            const snapshot = makeSnapshot();
            mockFetchSnapshot.mockResolvedValueOnce(snapshot);

            await runOverallAnalysisAction(
                'AAPL',
                'Apple Inc.',
                '1Day',
                MODEL_ID,
                'ko'
            );

            expect(mockFetchSnapshot).toHaveBeenCalledWith('AAPL');
            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ optionsSnapshot: snapshot })
            );
        });
    });

    describe('financials axis integration', () => {
        function makeFinancialsSnapshot(): FinancialsSnapshot {
            return {
                income: [],
                balance: [],
                cashFlow: [],
                incomeGrowth: [],
                financialGrowth: [],
                cashFlowGrowth: [],
            } as unknown as FinancialsSnapshot;
        }

        function makeFinancialsScorecard(): FinancialsScorecard {
            return {
                composite: { grade: 'B' },
            } as unknown as FinancialsScorecard;
        }

        it('financials scorecard를 계산해 core에 전달한다', async () => {
            const snapshot = makeFinancialsSnapshot();
            const scorecard = makeFinancialsScorecard();
            mockGetFinancialsSnapshot.mockResolvedValueOnce(snapshot);
            mockComputeFinancialsScorecard.mockReturnValueOnce(scorecard);

            await runOverallAnalysisAction(
                'AAPL',
                'Apple Inc.',
                '1Day',
                MODEL_ID,
                'ko'
            );

            expect(mockGetFinancialsSnapshot).toHaveBeenCalledWith('AAPL');
            expect(mockComputeFinancialsScorecard).toHaveBeenCalledWith(
                snapshot
            );
            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ financialsScorecard: scorecard })
            );
        });

        /**
         * 2026-09-27: 봇 UA여도 financials fetch를 건너뛰지 않는다 — 건너뛰면
         * 봇의 캐시 미스가 사람보다 빈약한 입력으로 생성되어, 같은 캐시 키에
         * 서로 다른 본문이 생긴다(route.ts 상단 불변식). 이 테스트가 없으면
         * bot 트래픽 skip 분기가 되돌아와도 `mockGetFinancialsSnapshot`이
         * 호출되지 않는 걸 놓친다.
         */
        it('봇 UA여도 financials fetch를 건너뛰지 않는다', async () => {
            // 액션은 더 이상 headers()를 읽지 않는다. 이 봇 UA는 죽은 설정이 아니라
            // 회귀 가드다: isBot(headers) 기반 분기가 되돌아오면 여기서 true가 나와 실패한다.
            mockHeaders.mockResolvedValueOnce(
                new Headers({
                    'user-agent':
                        'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
                })
            );
            const snapshot = makeFinancialsSnapshot();
            const scorecard = makeFinancialsScorecard();
            mockGetFinancialsSnapshot.mockResolvedValueOnce(snapshot);
            mockComputeFinancialsScorecard.mockReturnValueOnce(scorecard);

            await runOverallAnalysisAction(
                'AAPL',
                'Apple Inc.',
                '1Day',
                MODEL_ID,
                'ko'
            );

            expect(mockGetFinancialsSnapshot).toHaveBeenCalledWith('AAPL');
            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ financialsScorecard: scorecard })
            );
        });

        it('financials fetch 실패 시 scorecard=undefined로 overall을 계속 진행한다', async () => {
            mockGetFinancialsSnapshot.mockRejectedValueOnce(
                new Error('financials fetch failed')
            );

            const result = await runOverallAnalysisAction(
                'AAPL',
                'Apple Inc.',
                '1Day',
                MODEL_ID,
                'ko'
            );

            // graceful degradation — error 상태로 빠지지 않는다
            expect(result).toBe(SUBMITTED_RESULT);
            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ financialsScorecard: undefined })
            );
        });
    });

    describe('reasoning forwarding', () => {
        it('forwards reasoning: true for member tier when client requests it', async () => {
            mockGetCurrentUser.mockResolvedValue({ id: 'u1' } as never);
            mockResolveTierAndByok.mockResolvedValue({
                kind: 'allowed',
                tier: 'member' as never,
            });

            await runOverallAnalysisAction(
                'AAPL',
                'Apple Inc.',
                '1Day',
                MODEL_ID,
                'ko',
                { reasoning: true }
            );

            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ reasoning: true })
            );
        });

        it('forces reasoning: false for free tier even when client requests true', async () => {
            await runOverallAnalysisAction(
                'AAPL',
                'Apple Inc.',
                '1Day',
                MODEL_ID,
                'ko',
                { reasoning: true }
            );

            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ reasoning: false })
            );
        });

        it('defaults reasoning to false when options are omitted', async () => {
            mockGetCurrentUser.mockResolvedValue({ id: 'u1' } as never);
            mockResolveTierAndByok.mockResolvedValue({
                kind: 'allowed',
                tier: 'member' as never,
            });

            await runOverallAnalysisAction(
                'AAPL',
                'Apple Inc.',
                '1Day',
                MODEL_ID,
                'ko'
            );

            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ reasoning: false })
            );
        });
    });

    describe('crypto symbol — session spec routing', () => {
        it('resolveMarketProfile가 "crypto"이면 getCachedMarketDataProvider를 CRYPTO_SESSION으로 호출한다', async () => {
            mockResolveMarketProfile.mockResolvedValueOnce('crypto');
            mockRunOverallAnalysis.mockResolvedValueOnce(SUBMITTED_RESULT);

            await runOverallAnalysisAction(
                'BTCUSD',
                'Bitcoin',
                '1Day',
                MODEL_ID,
                'ko'
            );

            expect(mockGetCachedMarketDataProvider).toHaveBeenCalledWith(
                CRYPTO_SESSION
            );
        });

        it('resolveMarketProfile가 "us-equity"이면 getCachedMarketDataProvider를 US_EQUITY_SESSION으로 호출한다', async () => {
            mockResolveMarketProfile.mockResolvedValueOnce('us-equity');
            mockRunOverallAnalysis.mockResolvedValueOnce(SUBMITTED_RESULT);

            await runOverallAnalysisAction(
                'AAPL',
                'Apple Inc.',
                '1Day',
                MODEL_ID,
                'ko'
            );

            expect(mockGetCachedMarketDataProvider).toHaveBeenCalledWith(
                US_EQUITY_SESSION
            );
        });
    });

    describe('technical 축 session — 시장별 세션을 core에 넘긴다', () => {
        // core는 session이 없으면 모든 시장에 KST 05:00 만료를 쓴다.
        it.each([
            ['us-equity', 'AAPL', US_EQUITY_SESSION],
            ['kr-equity', '005930.KS', KR_EQUITY_SESSION],
            ['crypto', 'BTCUSD', CRYPTO_SESSION],
        ] as const)(
            '%s → technical.session이 해당 시장 세션이고 provider에 준 것과 같다',
            async (profile, symbol, expectedSession) => {
                mockResolveMarketProfile.mockResolvedValueOnce(profile);
                mockRunOverallAnalysis.mockResolvedValueOnce(SUBMITTED_RESULT);

                await runOverallAnalysisAction(
                    symbol,
                    'Name',
                    '1Day',
                    MODEL_ID,
                    'ko'
                );

                const call = mockRunOverallAnalysis.mock.calls.find(
                    c => c[0].symbol === symbol
                );
                expect(call).toBeDefined();
                expect(call![0].technical?.session).toBe(expectedSession);
                expect(mockGetCachedMarketDataProvider).toHaveBeenCalledWith(
                    expectedSession
                );
            }
        );
    });

    describe('assetClass forwarding', () => {
        it('resolveMarketProfile가 "crypto"이면 runOverallAnalysis를 assetClass: "crypto"로 호출한다', async () => {
            mockResolveMarketProfile.mockResolvedValueOnce('crypto');
            mockRunOverallAnalysis.mockResolvedValueOnce(SUBMITTED_RESULT);

            await runOverallAnalysisAction(
                'BTCUSD',
                'Bitcoin',
                '1Day',
                MODEL_ID,
                'ko'
            );

            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ assetClass: 'crypto' })
            );
        });

        it('resolveMarketProfile가 "us-equity"이면 runOverallAnalysis를 assetClass: "equity"로 호출한다', async () => {
            mockResolveMarketProfile.mockResolvedValueOnce('us-equity');
            mockRunOverallAnalysis.mockResolvedValueOnce(SUBMITTED_RESULT);

            await runOverallAnalysisAction(
                'AAPL',
                'Apple Inc.',
                '1Day',
                MODEL_ID,
                'ko'
            );

            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ assetClass: 'equity' })
            );
        });
    });

    describe('currency forwarding', () => {
        it('resolveMarketProfile가 "us-equity"이면 runOverallAnalysis를 currency: "USD"로 호출한다', async () => {
            mockResolveMarketProfile.mockResolvedValueOnce('us-equity');
            mockRunOverallAnalysis.mockResolvedValueOnce(SUBMITTED_RESULT);

            await runOverallAnalysisAction(
                'AAPL',
                'Apple Inc.',
                '1Day',
                MODEL_ID,
                'ko'
            );

            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ currency: 'USD' })
            );
        });

        it('resolveMarketProfile가 "kr-equity"이면 runOverallAnalysis를 currency: "KRW"로 호출한다', async () => {
            mockResolveMarketProfile.mockResolvedValueOnce('kr-equity');
            mockRunOverallAnalysis.mockResolvedValueOnce(SUBMITTED_RESULT);

            await runOverallAnalysisAction(
                '005930.KS',
                '삼성전자',
                '1Day',
                MODEL_ID,
                'ko'
            );

            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ currency: 'KRW' })
            );
        });
    });
});
