const {
    MOCK_CRYPTO_SESSION,
    MOCK_EQUITY_SESSION,
    MOCK_KR_SESSION,
    mockFindRecentForPrompt,
    mockSaveAnalysisHistory,
} = vi.hoisted(() => ({
    MOCK_CRYPTO_SESSION: { type: 'crypto' } as never,
    MOCK_EQUITY_SESSION: { type: 'equity' } as never,
    MOCK_KR_SESSION: { type: 'kr-equity' } as never,
    // Task S3/S2 (prior-analysis-context wiring) —
    // hoisted so individual tests can assert what prewarmTechnical/
    // prewarmOverall read from and write to analysis_history.
    mockFindRecentForPrompt: vi.fn(),
    mockSaveAnalysisHistory: vi.fn(),
}));
// vi.mock은 vitest가 import 위로 hoist하지만, 가독성을
// 위해 소스 코드에서도 모든 import보다 위에 둔다 (runOverallAnalysisAction.test.ts와 동일 패턴).
vi.mock('@y0ngha/siglens-core', async () => {
    const actual = await vi.importActual<typeof import('@y0ngha/siglens-core')>(
        '@y0ngha/siglens-core'
    );
    return {
        ...actual,
        runAnalysis: vi.fn(),
        runFundamentalAnalysis: vi.fn(),
        runFinancialsAnalysis: vi.fn(),
        runCongressTrend: vi.fn(),
        runOverallAnalysis: vi.fn(),
        isEtRegularSessionOpen: vi.fn(),
        computeFinancialsScorecard: vi.fn(),
    };
});

const { mockMarketContext } = vi.hoisted(() => ({
    mockMarketContext: vi.fn(
        async (..._args: unknown[]) => undefined as unknown
    ),
}));
vi.mock(
    '@/entities/market-expectations/api/resolveAnalysisMarketContext',
    () => ({ resolveAnalysisMarketContext: mockMarketContext })
);

vi.mock('@/shared/api/market/sessionSpecFor', () => ({
    sessionSpecFor: vi.fn(
        (profile: string) =>
            ({
                crypto: MOCK_CRYPTO_SESSION,
                'kr-equity': MOCK_KR_SESSION,
            })[profile] ?? MOCK_EQUITY_SESSION
    ),
}));

vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: vi.fn(() => mockProvider),
}));

vi.mock('@/entities/ticker/lib/resolveMarketProfile', () => ({
    resolveMarketProfile: vi.fn().mockResolvedValue('us-equity'),
}));

vi.mock('@/entities/ticker/server/resolveKrxTickTable', () => ({
    resolveKrxTickTable: vi.fn().mockResolvedValue('share'),
}));

vi.mock('@/entities/ticker/server/getAssetInfo', () => ({
    getAssetInfo: vi.fn().mockResolvedValue(null),
}));

vi.mock('@/shared/api/fmp/getFundamentalDataProvider', () => ({
    getFundamentalDataProvider: vi.fn(() => mockFundamentalProvider),
}));

// 한국 종목은 PER·PBR을 DART 기준으로 바꿔 끼운 provider를 core에 넘긴다 — 감싸는 호출 자체를 관찰한다.
const { withKrValuation } = vi.hoisted(() => ({
    withKrValuation: vi.fn((provider: unknown) => provider),
}));
vi.mock('@/entities/kr-valuation/server/withKrValuation', () => ({
    withKrValuation,
}));

vi.mock('@/shared/api/fmp/getFinancialStatementsProvider', () => ({
    getFinancialStatementsProvider: vi.fn(() => mockFinancialsProvider),
}));

vi.mock('@/shared/api/fmp/getCongressTradesProvider', () => ({
    getCongressTradesProvider: vi.fn(() => mockCongressProvider),
}));

vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn().mockReturnValue({ db: {} }),
}));

const { mockOverallFlows } = vi.hoisted(() => ({
    mockOverallFlows: vi.fn(async () => undefined as unknown),
}));
vi.mock(
    '@/entities/investor-flows/server/getOverallInvestorFlowsScorecard',
    () => ({ getOverallInvestorFlowsScorecard: mockOverallFlows })
);
vi.mock(
    '@/entities/financials-statements/server/getFinancialsSnapshot',
    () => ({
        getFinancialsSnapshot: vi.fn(),
    })
);

vi.mock('@/entities/news-article/api', () => ({
    DrizzleNewsRepository: vi.fn().mockImplementation(function () {
        return { listBySymbol: vi.fn() };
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
vi.mock('@/entities/news-article/lib/newsLookback', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/entities/news-article/lib/newsLookback')
    >()),
    NEWS_ANALYSIS_LOOKBACK_MS: 30 * MS_PER_DAY,
}));
vi.mock(
    '@/entities/news-article/lib/buildAnalysisNewsItems',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/news-article/lib/buildAnalysisNewsItems')
        >()),
        buildAnalysisNewsItems: vi.fn(() => []),
    })
);

const { mockLoadInstrument, mockEvents } = vi.hoisted(() => ({
    mockLoadInstrument: vi.fn(async (): Promise<unknown> => undefined),
    mockEvents: vi.fn(async (): Promise<unknown> => ({
        marketEvents: [],
        freshMarketEvents: [],
    })),
}));
const { mockIsFundSymbol } = vi.hoisted(() => ({ mockIsFundSymbol: vi.fn() }));
vi.mock('@/entities/ticker/server/loadInstrumentProfile', () => ({
    loadInstrumentProfile: mockLoadInstrument,
    isFundSymbol: mockIsFundSymbol,
}));
vi.mock('@/entities/news-article/marketEventsRepository', () => ({
    findPromptMarketEvents: mockEvents,
}));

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

vi.mock('@/entities/options-chain/server/optionsDataCache', () => ({
    fetchOptionsSnapshot: vi.fn(),
}));

vi.mock('@/shared/lib/options/openInterestStale', () => ({
    isOpenInterestSnapshotStale: vi.fn(),
}));

vi.mock('@/entities/analysis/analysisHistoryRepository', async () => {
    // `resolveGeneratedAt` is a pure function shared with the SSE route —
    // keep the REAL implementation so `generatedAt`-derivation assertions
    // below exercise actual parsing behavior, not a stub (mirrors
    // `app/api/analysis/stream/__tests__/route.test.ts`'s identical mock).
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

import {
    runAnalysis,
    runFundamentalAnalysis,
    runFinancialsAnalysis,
    runCongressTrend,
    runOverallAnalysis,
    isEtRegularSessionOpen,
    computeFinancialsScorecard,
    DEEPSEEK_V4_1_FLASH_MODEL,
    type RunAnalysisResult,
    type RunFundamentalAnalysisResult,
    type RunFinancialsAnalysisResult,
    type RunCongressTrendResult,
    type RunOverallAnalysisResult,
    type OptionsSnapshot,
    type FinancialsSnapshot,
    type FinancialsScorecard,
} from '@y0ngha/siglens-core';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { MockedClass, Mock } from 'vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
    getNextEarningsReport,
    listEarningsDates,
    resolveEarningsDates,
} from '@/entities/earnings-report/api';
import { getFinancialsSnapshot } from '@/entities/financials-statements/server/getFinancialsSnapshot';
import { DrizzleNewsRepository } from '@/entities/news-article/api';
import { marketEventsLookback } from '@/entities/news-article/lib/marketEventsLookback';
import { fetchOptionsSnapshot } from '@/entities/options-chain/server/optionsDataCache';
import { resolveMarketProfile } from '@/entities/ticker/lib/resolveMarketProfile';
import { getAssetInfo } from '@/entities/ticker/server/getAssetInfo';
import { resolveKrxTickTable } from '@/entities/ticker/server/resolveKrxTickTable';
import { getCongressTradesProvider } from '@/shared/api/fmp/getCongressTradesProvider';
import { getFinancialStatementsProvider } from '@/shared/api/fmp/getFinancialStatementsProvider';
import { getFundamentalDataProvider } from '@/shared/api/fmp/getFundamentalDataProvider';
import { getCachedMarketDataProvider } from '@/shared/api/market/getCachedMarketDataProvider';
import { benchmarkFor } from '@/shared/config/marketProfile/benchmark';
import { MS_PER_DAY } from '@/shared/config/time';
import { isOpenInterestSnapshotStale } from '@/shared/lib/options/openInterestStale';
import {
    prewarmTechnical,
    prewarmFundamental,
    prewarmFinancials,
    prewarmCongress,
    prewarmOverall,
} from '../api';

const mockProvider = {
    getQuote: vi.fn(),
} as unknown as import('@y0ngha/siglens-core').MarketDataProvider;

const mockFundamentalProvider =
    {} as import('@/shared/api/fmp/fundamentalProvider.types').FundamentalProviderWithRawPeers;
const mockFinancialsProvider =
    {} as import('@y0ngha/siglens-core').FinancialStatementsProvider;
const mockCongressProvider =
    {} as import('@y0ngha/siglens-core').CongressTradesProvider;

const mockRunAnalysis = vi.mocked(runAnalysis);
const mockRunFundamentalAnalysis = vi.mocked(runFundamentalAnalysis);
const mockRunFinancialsAnalysis = vi.mocked(runFinancialsAnalysis);
const mockRunCongressTrend = vi.mocked(runCongressTrend);
const mockRunOverallAnalysis = vi.mocked(runOverallAnalysis);
const mockIsRegularSession = vi.mocked(isEtRegularSessionOpen);
const mockComputeFinancialsScorecard = vi.mocked(computeFinancialsScorecard);
const mockGetCachedMarketDataProvider = vi.mocked(getCachedMarketDataProvider);
const mockResolveMarketProfile = vi.mocked(resolveMarketProfile);
const mockResolveKrxTickTable = vi.mocked(resolveKrxTickTable);
const mockGetAssetInfo = vi.mocked(getAssetInfo);
const mockGetFundamentalDataProvider = vi.mocked(getFundamentalDataProvider);
const mockGetFinancialStatementsProvider = vi.mocked(
    getFinancialStatementsProvider
);
const mockGetCongressTradesProvider = vi.mocked(getCongressTradesProvider);
const mockGetFinancialsSnapshot = vi.mocked(getFinancialsSnapshot);
const MockNewsRepository = DrizzleNewsRepository as MockedClass<
    typeof DrizzleNewsRepository
>;
const mockGetNextEarningsReport = vi.mocked(getNextEarningsReport);
const mockFetchOptionsSnapshot = vi.mocked(fetchOptionsSnapshot);
const mockIsOiStale = vi.mocked(isOpenInterestSnapshotStale);

const SEAM_SOURCE = readFileSync(
    fileURLToPath(new URL('../api.ts', import.meta.url)),
    'utf8'
);

function makeSnapshot(): OptionsSnapshot {
    return {
        symbol: 'AAPL',
        underlyingPrice: 150,
        capturedAt: '2026-05-22T13:30:00Z',
        chains: [],
    };
}

describe('prewarmTechnical', () => {
    const cachedResult: RunAnalysisResult = {
        status: 'cached',
        result: { summary: 'cached' } as never,
        lockedInfoDepth: [],
    };

    beforeEach(() => {
        vi.clearAllMocks();
        mockRunAnalysis.mockResolvedValue(cachedResult);
        mockResolveMarketProfile.mockResolvedValue('us-equity');
        mockGetCachedMarketDataProvider.mockReturnValue(mockProvider);
        // Task S3 (prior-analysis-context) — default: empty history, no-op
        // persistence. Individual tests below override these.
        mockFindRecentForPrompt.mockResolvedValue([]);
        mockSaveAnalysisHistory.mockResolvedValue(undefined);
        mockMarketContext.mockResolvedValue(undefined);
    });

    describe('시장 기대 맥락(marketContext)', () => {
        it('맥락이 없으면 옵션을 싣지 않는다', async () => {
            await prewarmTechnical('AAPL', 'Apple Inc.', undefined, false);

            expect(mockRunAnalysis).toHaveBeenCalledWith(
                'AAPL',
                'Apple Inc.',
                '1Day',
                false,
                undefined,
                expect.not.objectContaining({
                    marketContext: expect.anything(),
                })
            );
        });

        it('방문자 경로와 같은 입력으로 읽은 맥락을 그대로 넘긴다', async () => {
            const context = {
                events: [
                    {
                        label: 'FOMC 금리 결정',
                        at: '2026-12-11T19:00:00.000Z',
                        outcomes: [{ name: '동결', prob: 0.9 }],
                        sourceKind: 'futures',
                    },
                ],
            };
            mockMarketContext.mockResolvedValue(context);

            await prewarmTechnical('AAPL', 'Apple Inc.', undefined, false);

            expect(mockMarketContext).toHaveBeenCalledWith({
                assetClass: 'equity',
                symbol: 'AAPL',
            });
            expect(mockRunAnalysis).toHaveBeenCalledWith(
                'AAPL',
                'Apple Inc.',
                '1Day',
                false,
                undefined,
                expect.objectContaining({ marketContext: context })
            );
        });
    });

    it('calls runAnalysis with the anonymous-free branch shape (modelId default, skipEnqueueIfMiss:false, tier:free, reasoning:false, no bucket)', async () => {
        await prewarmTechnical('AAPL', 'Apple Inc.', undefined, false);

        expect(mockRunAnalysis).toHaveBeenCalledWith(
            'AAPL',
            'Apple Inc.',
            '1Day',
            false,
            undefined,
            {
                modelId: DEEPSEEK_V4_1_FLASH_MODEL,
                skipEnqueueIfMiss: false,
                marketDataProvider: mockProvider,
                session: MOCK_EQUITY_SESSION,
                assetClass: 'equity',
                currency: 'USD',
                krxTickTable: 'share',
                // 방문자 경로와 같은 비교 지수(core 캐시 키 `:bm=`).
                benchmark: { symbol: 'SPY', label: 'S&P 500 (SPY)' },
                tierContext: { userId: null, tier: 'free' },
                reasoning: false,
                // 프리웜은 사용자가 모델을 고르지 않아 core 1.7.0 폴백을 켠다.
                providerFallback: true,
                positionBucket: undefined,
                // Task S3 (prior-analysis-context) — the SSE
                // route's non-bot branch always supplies both; prewarm must
                // match so it computes the SAME core cache key (see the
                // `priorAnalyses`/`onPromptAssembled` describe block below).
                priorAnalyses: [],
                marketEvents: [],
                freshMarketEvents: [],
                onPromptAssembled: expect.any(Function),
            }
        );
    });

    it('passes the shared instrument profile and both event sets to runAnalysis, without earnings dates for a fund', async () => {
        const instrument = { kind: 'leveraged_etf', leverage: 3 };
        const events = {
            marketEvents: ['keyed'],
            freshMarketEvents: ['fresh'],
        };
        mockLoadInstrument.mockResolvedValueOnce(instrument);
        mockEvents.mockResolvedValueOnce(events);
        vi.mocked(resolveEarningsDates).mockResolvedValueOnce(['2026-07-30']);
        mockResolveKrxTickTable.mockResolvedValueOnce('etp');

        await prewarmTechnical('122630.KS', 'KODEX 레버리지', undefined, false);

        expect(mockLoadInstrument).toHaveBeenCalledWith('122630.KS', 'etp');
        const options = mockRunAnalysis.mock.calls.find(
            ([symbol]) => symbol === '122630.KS'
        )?.[5];
        expect(options).toMatchObject({ ...events, instrument });
        expect(options?.earningsDates).toBeUndefined();
    });

    it('passes the company earnings dates to runAnalysis as earningsDates', async () => {
        const dates = ['2026-07-30', '2026-10-29'];
        vi.mocked(resolveEarningsDates).mockResolvedValueOnce(dates);

        await prewarmTechnical('AAPL', 'Apple Inc.', undefined, false);

        expect(resolveEarningsDates).toHaveBeenCalledWith(
            'AAPL',
            expect.anything()
        );
        const options = mockRunAnalysis.mock.calls.at(-1)![5] as {
            earningsDates?: readonly string[];
        };
        expect(options.earningsDates).toBe(dates);
    });

    it('threads force=true as the 4th positional arg', async () => {
        await prewarmTechnical('AAPL', 'Apple Inc.', undefined, true);

        const lastCall = mockRunAnalysis.mock.calls.at(-1);
        expect(lastCall).toBeDefined();
        expect(lastCall![3]).toBe(true);
    });

    it('forwards the resolved KRX tick table to core', async () => {
        mockResolveKrxTickTable.mockResolvedValueOnce('etp');

        await prewarmTechnical(
            '360750.KS',
            'TIGER 미국S&P500',
            undefined,
            false
        );

        const options = mockRunAnalysis.mock.calls.find(
            c => c[0] === '360750.KS'
        )?.[5];
        expect(options).toEqual(
            expect.objectContaining({ krxTickTable: 'etp' })
        );
    });

    it('forwards fmpSymbol through to submitAnalysis', async () => {
        await prewarmTechnical('BTCUSD', 'Bitcoin', '^BTCUSD', false);

        expect(mockRunAnalysis).toHaveBeenCalledWith(
            'BTCUSD',
            'Bitcoin',
            '1Day',
            false,
            '^BTCUSD',
            expect.objectContaining({ marketDataProvider: mockProvider })
        );
    });

    /**
     * core는 `session`이 없으면 모든 시장에 KST 05:00 만료를 쓴다. provider와 같은
     * 세션이 시장별로 옵션에 실려야 한다. 호출은 심볼로 고른다(`calls[0]` 금지).
     */
    it.each([
        ['us-equity', 'AAPL', MOCK_EQUITY_SESSION],
        ['kr-equity', '005930.KS', MOCK_KR_SESSION],
        ['crypto', 'BTCUSD', MOCK_CRYPTO_SESSION],
    ] as const)(
        '%s → 해당 시장의 session을 runAnalysis 옵션으로 넘긴다',
        async (profile, symbol, expectedSession) => {
            mockResolveMarketProfile.mockResolvedValue(profile);

            await prewarmTechnical(symbol, 'Name', undefined, false);

            const call = mockRunAnalysis.mock.calls.find(c => c[0] === symbol);
            expect(call).toBeDefined();
            expect((call![5] as { session?: unknown }).session).toBe(
                expectedSession
            );
            expect(mockGetCachedMarketDataProvider).toHaveBeenCalledWith(
                expectedSession
            );
            // 이벤트 창도 같은 세션으로 — 1Day 창이 core 만료 경계(세션 마감 + 30분)와
            // 맞아야 프리웜이 쓴 키를 방문자 경로가 그대로 맞힌다.
            expect(vi.mocked(marketEventsLookback)).toHaveBeenCalledWith(
                '1Day',
                expectedSession
            );
            // 이력 쿼리도 같은 세션 — `generatedBeforeMs`가 core 캐시 키 경계와 맞는다.
            const historyCall = mockFindRecentForPrompt.mock.calls.find(
                c => (c[0] as { symbol?: string }).symbol === symbol
            );
            expect((historyCall?.[0] as { session?: unknown }).session).toBe(
                expectedSession
            );
        }
    );

    describe('analysis_history 배선 (Task S3, PR #784 리뷰 지적)', () => {
        it('history를 symbol/timeframe/tab:technical로 읽어 priorAnalyses로 그대로 넘긴다', async () => {
            const history = [
                {
                    generatedAt: new Date('2026-08-01'),
                    trend: 'bullish',
                    riskLevel: 'medium',
                },
            ];
            mockFindRecentForPrompt.mockResolvedValueOnce(history as never);

            await prewarmTechnical('AAPL', 'Apple Inc.', undefined, false);

            expect(mockFindRecentForPrompt).toHaveBeenCalledWith({
                symbol: 'AAPL',
                timeframe: '1Day',
                tab: 'technical',
                session: MOCK_EQUITY_SESSION,
            });
            expect(mockRunAnalysis).toHaveBeenCalledWith(
                'AAPL',
                'Apple Inc.',
                '1Day',
                false,
                undefined,
                expect.objectContaining({ priorAnalyses: history })
            );
        });

        it("status: 'done' → captured prompt과 함께 saveAnalysisHistory에 저장한다", async () => {
            const capturedPrompt = {
                system: 'system prompt text',
                stable: 'stable skill digest',
                dynamic: 'dynamic per-call block',
                promptVersion: 'v9',
            };
            mockRunAnalysis.mockImplementationOnce(
                (_s, _c, _t, _f, _fp, options) => {
                    options?.onPromptAssembled?.(capturedPrompt as never);
                    return Promise.resolve({
                        status: 'done' as const,
                        // pre-warm은 free tier라 렌더용 `result`에서는 필드가
                        // 잘려 나간다. 이력에 실려야 하는 건 아래쪽이다.
                        result: { headlineKo: 'h', riskLevel: null },
                        unfilteredResult: {
                            headlineKo: 'h',
                            riskLevel: 'medium',
                        },
                        lockedInfoDepth: [],
                    } as never);
                }
            );

            await prewarmTechnical('AAPL', 'Apple Inc.', undefined, false);

            expect(mockSaveAnalysisHistory).toHaveBeenCalledTimes(1);
            expect(mockSaveAnalysisHistory).toHaveBeenCalledWith(
                expect.objectContaining({
                    symbol: 'AAPL',
                    timeframe: '1Day',
                    tab: 'technical',
                    modelId: DEEPSEEK_V4_1_FLASH_MODEL,
                    // 프리웜은 항상 free tier로 생성한다.
                    tier: 'free',
                    personalized: false,
                    locale: 'ko',
                    // 필터된 `result`가 아니라 `unfilteredResult`가 저장돼야
                    // 한다 — riskLevel이 살아 있는 쪽.
                    result: { headlineKo: 'h', riskLevel: 'medium' },
                    prompt: capturedPrompt,
                })
            );
        });

        it("status: 'cached' → saveAnalysisHistory를 호출하지 않는다", async () => {
            mockRunAnalysis.mockResolvedValueOnce(cachedResult);

            await prewarmTechnical('AAPL', 'Apple Inc.', undefined, false);

            expect(mockSaveAnalysisHistory).not.toHaveBeenCalled();
        });

        it("status: 'miss_no_trigger' → saveAnalysisHistory를 호출하지 않는다", async () => {
            mockRunAnalysis.mockResolvedValueOnce({
                status: 'miss_no_trigger',
            } as never);

            await prewarmTechnical('AAPL', 'Apple Inc.', undefined, false);

            expect(mockSaveAnalysisHistory).not.toHaveBeenCalled();
        });

        it('saveAnalysisHistory가 실패해도 prewarmTechnical 자체는 실패하지 않는다', async () => {
            mockRunAnalysis.mockResolvedValueOnce({
                status: 'done' as const,
                result: { headlineKo: 'h' },
                lockedInfoDepth: [],
            } as never);
            mockSaveAnalysisHistory.mockRejectedValueOnce(
                new Error('db write boom')
            );
            const errorSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});

            try {
                await expect(
                    prewarmTechnical('AAPL', 'Apple Inc.', undefined, false)
                ).resolves.toEqual(expect.objectContaining({ status: 'done' }));
            } finally {
                errorSpy.mockRestore();
            }
        });
    });
});

describe('prewarmFundamental', () => {
    const cachedResult: RunFundamentalAnalysisResult = {
        status: 'cached',
        result: { categories: [] } as never,
    };

    beforeEach(() => {
        vi.clearAllMocks();
        mockRunFundamentalAnalysis.mockResolvedValue(cachedResult);
        mockGetFundamentalDataProvider.mockReturnValue(mockFundamentalProvider);
        mockIsFundSymbol.mockResolvedValue(false);
    });

    it('펀드면 force여도 core를 부르지 않는다', async () => {
        mockIsFundSymbol.mockResolvedValue(true);

        await expect(prewarmFundamental('SPY', true)).resolves.toEqual({
            status: 'not_for_funds',
        });
        expect(mockIsFundSymbol).toHaveBeenCalledWith('SPY');
        expect(mockRunFundamentalAnalysis).not.toHaveBeenCalled();
        expect(mockGetFundamentalDataProvider).not.toHaveBeenCalled();
    });

    it('dataProvider는 `withKrValuation`이 심볼과 함께 감싼 것이다', async () => {
        const wrapped = { label: 'dart-aware provider' };
        withKrValuation.mockReturnValueOnce(wrapped);

        await prewarmFundamental('005930.KS', false);

        expect(mockRunFundamentalAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ dataProvider: wrapped })
        );
        // 프리웜은 기다리는 사람이 없어 DART를 크론 기본 옵션(background)으로 읽는다.
        expect(withKrValuation).toHaveBeenCalledWith(
            mockFundamentalProvider,
            '005930.KS',
            { mode: 'background' }
        );
    });

    it('calls runFundamentalAnalysis with the anonymous-free branch shape', async () => {
        await prewarmFundamental('AAPL', false);

        expect(mockRunFundamentalAnalysis).toHaveBeenCalledWith({
            symbol: 'AAPL',
            modelId: DEEPSEEK_V4_1_FLASH_MODEL,
            dataProvider: mockFundamentalProvider,
            tier: 'free',
            reasoning: false,
            // 프리웜은 사용자가 모델을 고르지 않아 core 1.7.0 폴백을 켠다.
            providerFallback: true,
            skipEnqueueIfMiss: false,
            currency: 'USD',
            // Lazy getter — always present now, core calls
            // it only on a cache miss. Dedicated `currentPrice` describe
            // block below covers its resolved value.
            currentPrice: expect.any(Function),
        });
    });

    it('forwards currency: "KRW" for a KRX symbol', async () => {
        await prewarmFundamental('005930.KS', false);

        expect(mockRunFundamentalAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ currency: 'KRW' })
        );
    });

    it('threads force:true when requested', async () => {
        await prewarmFundamental('AAPL', true);

        expect(mockRunFundamentalAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ force: true })
        );
    });

    it('omits force when not requested', async () => {
        await prewarmFundamental('AAPL', false);

        const callArg = mockRunFundamentalAnalysis.mock.calls[0]?.[0];
        expect(callArg).not.toHaveProperty('force');
    });

    describe('currentPrice — prewarm must fill it too', () => {
        afterEach(() => {
            // Each `it` below directly reassigns
            // `mockProvider.getQuote` (a plain object property, not
            // `vi.mocked(...)`), and `mockGetAssetInfo.mockResolvedValue`
            // is NOT cleared by the outer `beforeEach`'s `vi.clearAllMocks()`
            // (that only resets call history, not the resolved-value
            // implementation) — both leak into every OTHER test in this
            // file (and later describes below) that runs afterward without
            // this restore.
            mockProvider.getQuote = vi.fn();
            mockGetAssetInfo.mockResolvedValue(null);
        });

        /** `currentPrice` is now `number | null | (() => Promise<number | null>)` — narrow to the function variant `prewarmFundamental` always passes. */
        function currentPriceGetter(
            callArg: unknown
        ): () => Promise<number | null> {
            const cp = (callArg as { currentPrice?: unknown })?.currentPrice;
            if (typeof cp !== 'function')
                throw new Error(
                    'expected currentPrice to be a lazy getter function'
                );
            return cp as () => Promise<number | null>;
        }

        it('currentPrice는 사전 조회된 값이 아니라 함수로 전달된다 — prewarm 호출 자체는 시세를 조회하지 않는다', async () => {
            mockProvider.getQuote = vi.fn().mockResolvedValue({ price: 234.5 });
            mockGetCachedMarketDataProvider.mockReturnValue(mockProvider);

            await prewarmFundamental('AAPL', false);

            const callArg = mockRunFundamentalAnalysis.mock.calls[0]?.[0];
            expect(
                typeof (callArg as { currentPrice?: unknown })?.currentPrice
            ).toBe('function');
            expect(mockProvider.getQuote).not.toHaveBeenCalled();
        });

        it('getter를 호출하면(=core의 cache-miss 경로) 유효한 시세를 반환한다', async () => {
            mockProvider.getQuote = vi.fn().mockResolvedValue({ price: 234.5 });
            mockGetCachedMarketDataProvider.mockReturnValue(mockProvider);

            await prewarmFundamental('AAPL', false);

            const callArg = mockRunFundamentalAnalysis.mock.calls[0]?.[0];
            await expect(currentPriceGetter(callArg)()).resolves.toBe(234.5);
        });

        it('fmpSymbol이 있으면 getter 호출 시에만 그 값으로 시세를 조회한다', async () => {
            mockGetAssetInfo.mockResolvedValue({
                symbol: '^SPX',
                fmpSymbol: '^GSPC',
            } as never);
            const getQuoteSpy = vi.fn().mockResolvedValue({ price: 100 });
            mockProvider.getQuote = getQuoteSpy;
            mockGetCachedMarketDataProvider.mockReturnValue(mockProvider);

            await prewarmFundamental('^SPX', false);
            const callArg = mockRunFundamentalAnalysis.mock.calls[0]?.[0];
            expect(getQuoteSpy).not.toHaveBeenCalled();

            await currentPriceGetter(callArg)();
            expect(getQuoteSpy).toHaveBeenCalledWith('^GSPC');
        });

        it('getter 호출 시 시세 조회가 실패해도(non-blocking) null로 degrade하고, prewarm은 그대로 진행된다', async () => {
            mockProvider.getQuote = vi
                .fn()
                .mockRejectedValue(new Error('FMP down'));
            mockGetCachedMarketDataProvider.mockReturnValue(mockProvider);

            await prewarmFundamental('AAPL', false);

            const callArg = mockRunFundamentalAnalysis.mock.calls[0]?.[0];
            await expect(currentPriceGetter(callArg)()).resolves.toBeNull();
        });
    });
});

describe('prewarmFinancials', () => {
    const cachedResult: RunFinancialsAnalysisResult = {
        status: 'cached',
        result: { categories: [] } as never,
    };

    beforeEach(() => {
        vi.clearAllMocks();
        mockRunFinancialsAnalysis.mockResolvedValue(cachedResult);
        mockGetFinancialStatementsProvider.mockReturnValue(
            mockFinancialsProvider
        );
    });

    it('calls runFinancialsAnalysis with the anonymous-free branch shape', async () => {
        await prewarmFinancials('AAPL', false);

        expect(mockRunFinancialsAnalysis).toHaveBeenCalledWith({
            symbol: 'AAPL',
            modelId: DEEPSEEK_V4_1_FLASH_MODEL,
            dataProvider: mockFinancialsProvider,
            tier: 'free',
            reasoning: false,
            // 프리웜은 사용자가 모델을 고르지 않아 core 1.7.0 폴백을 켠다.
            providerFallback: true,
            skipEnqueueIfMiss: false,
        });
    });

    it('threads force:true when requested', async () => {
        await prewarmFinancials('AAPL', true);

        expect(mockRunFinancialsAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ force: true })
        );
    });

    it('omits force when not requested', async () => {
        await prewarmFinancials('AAPL', false);

        const callArg = mockRunFinancialsAnalysis.mock.calls[0]?.[0];
        expect(callArg).not.toHaveProperty('force');
    });
});

describe('prewarmCongress', () => {
    const cachedResult: RunCongressTrendResult = {
        status: 'cached',
        result: { trades: [] } as never,
    };

    beforeEach(() => {
        vi.clearAllMocks();
        mockRunCongressTrend.mockResolvedValue(cachedResult);
        mockGetCongressTradesProvider.mockReturnValue(mockCongressProvider);
    });

    it('calls runCongressTrend with the anonymous-free branch shape (no BYOK gate)', async () => {
        await prewarmCongress('AAPL', false);

        expect(mockRunCongressTrend).toHaveBeenCalledWith({
            symbol: 'AAPL',
            modelId: DEEPSEEK_V4_1_FLASH_MODEL,
            dataProvider: mockCongressProvider,
            skipEnqueueIfMiss: false,
            reasoning: false,
            // 프리웜은 사용자가 모델을 고르지 않아 core 1.7.0 폴백을 켠다.
            providerFallback: true,
            tier: 'free',
        });
    });

    it('threads force:true when requested', async () => {
        await prewarmCongress('AAPL', true);

        expect(mockRunCongressTrend).toHaveBeenCalledWith(
            expect.objectContaining({ force: true })
        );
    });

    it('omits force when not requested', async () => {
        await prewarmCongress('AAPL', false);

        const callArg = mockRunCongressTrend.mock.calls[0]?.[0];
        expect(callArg).not.toHaveProperty('force');
    });
});

describe('prewarmOverall', () => {
    const SUBMITTED_RESULT: RunOverallAnalysisResult = {
        status: 'done',
        result: { summary: 'ok' } as never,
    };

    let mockListBySymbol: Mock;

    beforeEach(() => {
        vi.clearAllMocks();
        mockResolveMarketProfile.mockResolvedValue('us-equity');
        mockGetCachedMarketDataProvider.mockReturnValue(mockProvider);
        mockGetFundamentalDataProvider.mockReturnValue(mockFundamentalProvider);
        mockRunOverallAnalysis.mockResolvedValue(SUBMITTED_RESULT);
        mockIsRegularSession.mockReturnValue(false);
        mockIsOiStale.mockReturnValue(false);
        mockFetchOptionsSnapshot.mockResolvedValue(null);
        mockGetFinancialsSnapshot.mockResolvedValue({} as FinancialsSnapshot);
        mockComputeFinancialsScorecard.mockReturnValue(
            undefined as unknown as FinancialsScorecard
        );
        mockGetNextEarningsReport.mockResolvedValue(null);
        vi.mocked(listEarningsDates).mockResolvedValue(undefined);

        mockListBySymbol = vi.fn().mockResolvedValue([]);
        MockNewsRepository.mockImplementation(function () {
            return { listBySymbol: mockListBySymbol } as never;
        });
        // Task S3 (prior-analysis-context) — default: empty history, no-op
        // persistence. The dedicated describe block below overrides these.
        mockFindRecentForPrompt.mockResolvedValue([]);
        mockSaveAnalysisHistory.mockResolvedValue(undefined);
        mockMarketContext.mockResolvedValue(undefined);
    });

    describe('시장 기대 맥락(marketContext)', () => {
        const NOW_MS = Date.parse('2026-12-10T12:00:00.000Z');
        const context = {
            events: [
                {
                    label: 'FOMC 금리 결정',
                    at: new Date(NOW_MS + 24 * 3_600_000).toISOString(),
                    outcomes: [{ name: '동결', prob: 0.9 }],
                    sourceKind: 'futures',
                },
                {
                    label: 'CPI 발표(전월 대비)',
                    at: new Date(NOW_MS + 20 * 24 * 3_600_000).toISOString(),
                    outcomes: [{ name: '0.2~0.3%', prob: 0.6 }],
                    sourceKind: 'prediction_market',
                },
            ],
        };

        beforeEach(() => {
            vi.useFakeTimers();
            vi.setSystemTime(NOW_MS);
        });
        afterEach(() => {
            vi.useRealTimers();
        });

        it('맥락이 없으면 어느 축에도 옵션을 싣지 않는다', async () => {
            await prewarmOverall('AAPL', 'Apple', undefined, false);

            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.not.objectContaining({
                    marketContext: expect.anything(),
                })
            );
            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.not.objectContaining({ news: expect.anything() })
            );
        });

        it('방문자 경로(executeOverallAnalysis)와 같이 종합·technical·뉴스 축에 싣는다', async () => {
            mockMarketContext.mockResolvedValue(context);

            await prewarmOverall('AAPL', 'Apple', undefined, false);

            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({
                    marketContext: context,
                    technical: expect.objectContaining({
                        marketContext: context,
                    }),
                    news: {
                        marketContext: {
                            events: [
                                expect.objectContaining({
                                    label: 'FOMC 금리 결정',
                                }),
                            ],
                        },
                    },
                })
            );
            expect(mockMarketContext).toHaveBeenCalledWith(
                expect.objectContaining({
                    assetClass: 'equity',
                    symbol: 'AAPL',
                    now: new Date(NOW_MS),
                })
            );
        });
    });

    it('이 회사의 실적 발표일을 갱신 뒤 DB에서 읽어 technical 축 earningsDates로 넘긴다', async () => {
        const dates = ['2026-07-30', '2026-10-29'];
        vi.mocked(listEarningsDates).mockResolvedValue(dates);

        await prewarmOverall('AAPL', 'Apple', undefined, false);

        expect(mockGetNextEarningsReport).toHaveBeenCalledTimes(1);
        expect(listEarningsDates).toHaveBeenCalledWith(
            'AAPL',
            expect.anything()
        );
        const call = mockRunOverallAnalysis.mock.calls.find(
            c => c[0].symbol === 'AAPL'
        );
        expect(call![0].technical?.earningsDates).toBe(dates);
    });

    it('뉴스 축에 넘길 instrumentKind를 방문자 경로와 같은 분류기로 정한다', async () => {
        await prewarmOverall('SPY', 'SPDR S&P 500 ETF Trust', undefined, false);
        const call = mockRunOverallAnalysis.mock.calls.find(
            c => c[0].symbol === 'SPY'
        );
        expect(call![0].instrumentKind).toBe('fund');
    });

    it('technical 축에 공용 로더의 상품 종류와 두 이벤트 묶음을 넘기고, 펀드에는 실적 발표일을 싣지 않는다', async () => {
        const instrument = { kind: 'leveraged_etf', leverage: 3 };
        const events = {
            marketEvents: ['keyed'],
            freshMarketEvents: ['fresh'],
        };
        mockLoadInstrument.mockResolvedValueOnce(instrument);
        mockEvents.mockResolvedValueOnce(events);
        vi.mocked(listEarningsDates).mockResolvedValueOnce(['2026-07-30']);
        mockResolveKrxTickTable.mockResolvedValueOnce('etp');

        await prewarmOverall('122630.KS', 'KODEX 레버리지', undefined, false);

        expect(mockLoadInstrument).toHaveBeenCalledWith('122630.KS', 'etp');
        const technical = mockRunOverallAnalysis.mock.calls.find(
            ([input]) => input.symbol === '122630.KS'
        )?.[0].technical;
        expect(technical).toMatchObject({ ...events, instrument });
        expect(technical?.earningsDates).toBeUndefined();
    });

    it('실적 발표일을 못 구하면(undefined) 종합 분석은 그대로 진행되고 technical 축 earningsDates는 비어 있다', async () => {
        vi.mocked(listEarningsDates).mockResolvedValue(undefined);

        await prewarmOverall('AAPL', 'Apple', undefined, false);

        expect(mockRunOverallAnalysis).toHaveBeenCalledTimes(1);
        expect(
            mockRunOverallAnalysis.mock.calls[0]![0].technical?.earningsDates
        ).toBeUndefined();
    });

    it.each([
        ['us-equity', 'AAPL', MOCK_EQUITY_SESSION],
        ['kr-equity', '005930.KS', MOCK_KR_SESSION],
        ['crypto', 'BTCUSD', MOCK_CRYPTO_SESSION],
    ] as const)(
        '%s → technical 축 session을 해당 시장 세션으로 넘긴다',
        async (profile, symbol, expectedSession) => {
            mockResolveMarketProfile.mockResolvedValue(profile);

            await prewarmOverall(symbol, 'Name', undefined, false);

            const call = mockRunOverallAnalysis.mock.calls.find(
                c => c[0].symbol === symbol
            );
            expect(call).toBeDefined();
            expect(call![0].technical?.session).toBe(expectedSession);
            // 두 축 이력 쿼리 모두 `technical.session`과 같은 세션 — 이력 경계가
            // core 캐시 키 경계와 맞는다(core 2.14.0).
            const historyCalls = mockFindRecentForPrompt.mock.calls
                .map(c => c[0] as { symbol?: string; session?: unknown })
                .filter(input => input.symbol === symbol);
            expect(historyCalls).toHaveLength(2);
            for (const input of historyCalls) {
                expect(input.session).toBe(expectedSession);
            }
        }
    );

    it('fundamentalProvider는 `withKrValuation`이 심볼과 함께 감싼 것이다(프리웜도 탭·에이전트와 같은 기준)', async () => {
        const wrapped = { label: 'dart-aware provider' };
        withKrValuation.mockReturnValueOnce(wrapped);

        await prewarmOverall('005930.KS', 'Samsung', undefined, false);

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ fundamentalProvider: wrapped })
        );
        // 프리웜은 기다리는 사람이 없어 DART를 크론 기본 옵션(background)으로 읽는다.
        expect(withKrValuation).toHaveBeenCalledWith(
            mockFundamentalProvider,
            '005930.KS',
            { mode: 'background' }
        );
    });

    it('kr-equity → 이벤트 창을 core에 넘기는 것과 같은 KR 세션으로 계산한다', async () => {
        mockResolveMarketProfile.mockResolvedValue('kr-equity');

        await prewarmOverall('005930.KS', 'Samsung', undefined, false);

        expect(vi.mocked(marketEventsLookback)).toHaveBeenCalledWith(
            '1Day',
            MOCK_KR_SESSION
        );
    });
    it('calls runOverallAnalysis with the anonymous-free branch shape', async () => {
        await prewarmOverall('AAPL', 'Apple Inc.', undefined, false);

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({
                symbol: 'AAPL',
                companyName: 'Apple Inc.',
                timeframe: '1Day',
                modelId: DEEPSEEK_V4_1_FLASH_MODEL,
                fundamentalProvider: mockFundamentalProvider,
                marketDataProvider: mockProvider,
                // technical 축도 `prewarmTechnical`과 같은 이력·이벤트를 받아야
                // 캐시 키(`:hist=`·`:evt=`)가 같아져 technical이 중복 생성되지
                // 않는다(core 1.13.1).
                technical: {
                    tierContext: { userId: null, tier: 'free' },
                    priorAnalyses: [],
                    marketEvents: [],
                    freshMarketEvents: [],
                    session: MOCK_EQUITY_SESSION,
                    benchmark: benchmarkFor('us-equity', 'AAPL'),
                },
                tier: 'free',
                reasoning: false,
                skipEnqueueIfMiss: false,
                assetClass: 'equity',
                currency: 'USD',
            })
        );
    });

    it('forwards the resolved KRX tick table (same table as the technical axis)', async () => {
        mockResolveKrxTickTable.mockResolvedValueOnce('etp');

        await prewarmOverall('360750.KS', 'TIGER 미국S&P500', undefined, false);

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ krxTickTable: 'etp' })
        );
    });

    it('rejects with the tick-table error and never calls core when the table cannot be resolved', async () => {
        // The lookup starts early and is awaited after the other I/O — its
        // rejection must surface here, not as an unhandled rejection.
        mockResolveKrxTickTable.mockRejectedValueOnce(new Error('yahoo down'));

        await expect(
            prewarmOverall('360750.KS', 'TIGER 미국S&P500', undefined, false)
        ).rejects.toThrow('yahoo down');
        expect(mockRunOverallAnalysis).not.toHaveBeenCalled();
    });

    it('forwards currency: "KRW" when resolveMarketProfile resolves to kr-equity', async () => {
        mockResolveMarketProfile.mockResolvedValueOnce('kr-equity');

        await prewarmOverall('005930.KS', '삼성전자', undefined, false);

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ currency: 'KRW' })
        );
    });

    it('threads force:true when requested', async () => {
        await prewarmOverall('AAPL', 'Apple Inc.', undefined, true);

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ force: true })
        );
    });

    it('omits force when not requested', async () => {
        await prewarmOverall('AAPL', 'Apple Inc.', undefined, false);

        const callArg = mockRunOverallAnalysis.mock.calls[0]?.[0];
        expect(callArg).not.toHaveProperty('force');
    });

    it('fetches options snapshot even though skipEnqueueIfMiss is false (unlike the bot-gated action)', async () => {
        mockFetchOptionsSnapshot.mockResolvedValueOnce(makeSnapshot());

        await prewarmOverall('AAPL', 'Apple Inc.', undefined, false);

        expect(mockFetchOptionsSnapshot).toHaveBeenCalledWith('AAPL');
        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ optionsSnapshot: expect.any(Object) })
        );
    });

    it('passes optionsSnapshot=undefined when fetchOptionsSnapshot returns null', async () => {
        mockFetchOptionsSnapshot.mockResolvedValueOnce(null);

        await prewarmOverall('AAPL', 'Apple Inc.', undefined, false);

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ optionsSnapshot: undefined })
        );
    });

    it('fetches financials scorecard even though skipEnqueueIfMiss is false', async () => {
        const scorecard = {
            composite: { grade: 'B' },
        } as unknown as FinancialsScorecard;
        mockGetFinancialsSnapshot.mockResolvedValueOnce(
            {} as FinancialsSnapshot
        );
        mockComputeFinancialsScorecard.mockReturnValueOnce(scorecard);

        await prewarmOverall('AAPL', 'Apple Inc.', undefined, false);

        expect(mockGetFinancialsSnapshot).toHaveBeenCalledWith('AAPL');
        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ financialsScorecard: scorecard })
        );
    });

    it('passes the investor-flows scorecard (same helper as the web/API path → same inputHash)', async () => {
        const scorecard = { composite: { score: 7 } };
        mockOverallFlows.mockResolvedValueOnce(scorecard);

        await prewarmOverall('AAPL', 'Apple Inc.', undefined, false);

        expect(mockOverallFlows).toHaveBeenCalledWith(
            'AAPL',
            expect.any(String)
        );
        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ investorFlowsScorecard: scorecard })
        );
    });

    it('includes upcomingCalendar when next earnings exist', async () => {
        const next = {
            symbol: 'AAPL',
            earningsDate: '2025-08-01',
            epsActual: null,
            epsEstimated: 1.4,
            revenueActual: null,
            revenueEstimated: 88_000_000_000,
            lastUpdated: '2025-07-15',
        };
        mockGetNextEarningsReport.mockResolvedValueOnce(next as never);

        await prewarmOverall('AAPL', 'Apple Inc.', undefined, false);

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ upcomingCalendar: [next] })
        );
    });

    it('passes the macro calendar helper result as macroCalendar', async () => {
        await prewarmOverall('AAPL', 'Apple Inc.', undefined, false);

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

    it('fail-soft: when fetchOptionsSnapshot rejects, still calls runOverallAnalysis with optionsSnapshot:undefined (does not throw)', async () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        mockFetchOptionsSnapshot.mockRejectedValueOnce(
            new Error('options fetch boom')
        );

        await expect(
            prewarmOverall('AAPL', 'Apple Inc.', undefined, false)
        ).resolves.toBe(SUBMITTED_RESULT);

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ optionsSnapshot: undefined })
        );
        expect(warnSpy).toHaveBeenCalledWith(
            '[prewarmOverall] options snapshot fetch failed:',
            expect.any(Error)
        );
        warnSpy.mockRestore();
    });

    it('fail-soft: when getFinancialsSnapshot rejects, still calls runOverallAnalysis with financialsScorecard:undefined (does not throw)', async () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        mockGetFinancialsSnapshot.mockRejectedValueOnce(
            new Error('financials snapshot boom')
        );

        await expect(
            prewarmOverall('AAPL', 'Apple Inc.', undefined, false)
        ).resolves.toBe(SUBMITTED_RESULT);

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ financialsScorecard: undefined })
        );
        expect(warnSpy).toHaveBeenCalledWith(
            '[prewarmOverall] financials scorecard fetch failed:',
            expect.any(Error)
        );
        warnSpy.mockRestore();
    });

    it('fail-soft: when computeFinancialsScorecard throws (post-fetch), still calls runOverallAnalysis with financialsScorecard:undefined (does not throw)', async () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        mockGetFinancialsSnapshot.mockResolvedValueOnce(
            {} as FinancialsSnapshot
        );
        mockComputeFinancialsScorecard.mockImplementationOnce(() => {
            throw new Error('scorecard compute boom');
        });

        await expect(
            prewarmOverall('AAPL', 'Apple Inc.', undefined, false)
        ).resolves.toBe(SUBMITTED_RESULT);

        expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ financialsScorecard: undefined })
        );
        expect(warnSpy).toHaveBeenCalledWith(
            '[prewarmOverall] financials scorecard fetch failed:',
            expect.any(Error)
        );
        warnSpy.mockRestore();
    });

    describe('analysis_history 배선 (Task S3, PR #784 리뷰 지적)', () => {
        it('history를 symbol/timeframe/tab:technical로 읽어 technical 축의 priorAnalyses로 그대로 넘긴다', async () => {
            const history = [
                {
                    generatedAt: new Date('2026-08-01'),
                    trend: 'bearish',
                    riskLevel: 'high',
                },
            ];
            // `historyRepo.findRecentForPrompt`는 이제 두 번 호출된다(technical
            // 축과 overall 자신의 top-level, 각기 다른 axis) — Promise.all 순서상
            // 첫 호출이 technical 축(axis 인자 없음, 기본값)이다.
            mockFindRecentForPrompt.mockResolvedValueOnce(history as never);

            await prewarmOverall('AAPL', 'Apple Inc.', undefined, false);

            // `OverallAnalysisResponse`에는 `PriorAnalysis`가 요구하는
            // trend/riskLevel이 없어 overall 결과로는 이력을 만들 수 없다.
            // 그래서 이 축은 technical 이력을 참고한다.
            expect(mockFindRecentForPrompt).toHaveBeenCalledWith({
                symbol: 'AAPL',
                timeframe: '1Day',
                tab: 'technical',
                session: MOCK_EQUITY_SESSION,
            });
            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({
                    technical: expect.objectContaining({
                        priorAnalyses: history,
                    }),
                })
            );
        });

        it('overall 자신의 top-level priorAnalyses는 axis: "overall"로 읽은 별도 배열이다', async () => {
            const technicalHistory = [
                {
                    generatedAt: new Date('2026-08-01'),
                    trend: 'bearish',
                    riskLevel: 'high',
                },
            ];
            const overallHistory = [
                {
                    generatedAt: new Date('2026-07-01'),
                    trend: 'bullish',
                    riskLevel: 'low',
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

            await prewarmOverall('AAPL', 'Apple Inc.', undefined, false);

            expect(mockFindRecentForPrompt).toHaveBeenCalledWith({
                symbol: 'AAPL',
                timeframe: '1Day',
                tab: 'technical',
                axis: 'overall',
                session: MOCK_EQUITY_SESSION,
            });
            expect(mockRunOverallAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({
                    priorAnalyses: overallHistory,
                    technical: expect.objectContaining({
                        priorAnalyses: technicalHistory,
                    }),
                })
            );
        });

        it('technical 축에 prewarmTechnical과 같은 이력을 넘겨 캐시 키를 맞춘다', async () => {
            const history = [
                {
                    generatedAt: new Date('2026-08-01'),
                    trend: 'bearish',
                    riskLevel: 'high',
                },
            ];
            mockFindRecentForPrompt.mockResolvedValue(history as never);

            await prewarmTechnical('AAPL', 'Apple Inc.', undefined, false);
            await prewarmOverall('AAPL', 'Apple Inc.', undefined, false);

            const technicalOptions = mockRunAnalysis.mock.calls.at(-1)?.[5];
            const overallTechnical =
                mockRunOverallAnalysis.mock.calls.at(-1)?.[0].technical;
            expect(overallTechnical?.priorAnalyses).toBe(history);
            expect(overallTechnical?.priorAnalyses).toBe(
                technicalOptions?.priorAnalyses
            );
            expect(overallTechnical?.marketEvents).toEqual(
                technicalOptions?.marketEvents
            );
        });

        it.each([
            ['AAPL', 'us-equity', undefined],
            ['VIX', 'us-equity', '^VIX'],
            ['005930.KS', 'kr-equity', undefined],
            ['BTCUSD', 'crypto', undefined],
        ] as const)(
            '%s(%s): technical 축이 prewarmTechnical과 같은 옵션을 모두 받는다',
            async (symbol, profile, fmpSymbol) => {
                mockResolveMarketProfile.mockResolvedValue(profile);
                mockFindRecentForPrompt.mockImplementation(
                    async ({ axis }: { axis?: string }) => [
                        { trend: axis === 'overall' ? 'bearish' : 'bullish' },
                    ]
                );
                mockEvents.mockResolvedValue({
                    marketEvents: ['keyed'],
                    freshMarketEvents: ['fresh'],
                });
                mockLoadInstrument.mockResolvedValue({ kind: 'stock' });
                mockMarketContext.mockResolvedValue({ events: [] });
                vi.mocked(resolveEarningsDates).mockResolvedValue([
                    '2026-10-29',
                ]);
                vi.mocked(listEarningsDates).mockResolvedValue(['2026-10-29']);
                try {
                    await prewarmTechnical(symbol, symbol, fmpSymbol, false);
                    await prewarmOverall(symbol, symbol, fmpSymbol, false);
                } finally {
                    mockEvents.mockResolvedValue({
                        marketEvents: [],
                        freshMarketEvents: [],
                    });
                    mockLoadInstrument.mockResolvedValue(undefined);
                    vi.mocked(resolveEarningsDates).mockResolvedValue(
                        undefined
                    );
                }

                // `onPromptAssembled`는 단독 분석만 이력을 저장하려고 붙인 콜백이라 분석의 입력이 아니다.
                const call = mockRunAnalysis.mock.calls.find(
                    ([called]) => called === symbol
                );
                const { onPromptAssembled: _capture, ...options } =
                    call?.[5] ?? {};
                // 단독 경로는 `fmpSymbol`을 옵션이 아니라 `runAnalysis`의 다섯째 인자로 넘긴다.
                const standalone = {
                    ...options,
                    ...(call?.[4] !== undefined && { fmpSymbol: call[4] }),
                };
                const input = mockRunOverallAnalysis.mock.calls.find(
                    ([called]) => called.symbol === symbol
                )?.[0];
                const technical: Record<string, unknown> = {
                    ...input?.technical,
                };
                const top: Record<string, unknown> = { ...input };
                // core는 technical 축의 값을 먼저 쓰고, 그 타입에 없는 필드는 최상위에서 가져간다.
                const handed = Object.fromEntries(
                    [
                        ...new Set([
                            ...Object.keys(standalone),
                            ...Object.keys(technical),
                        ]),
                    ].map(key => [
                        key,
                        key in technical ? technical[key] : top[key],
                    ])
                );
                expect(handed).toEqual(standalone);
                expect(handed.fmpSymbol).toBe(fmpSymbol);
                expect(handed).toMatchObject({
                    priorAnalyses: [{ trend: 'bullish' }],
                    marketEvents: ['keyed'],
                    earningsDates: ['2026-10-29'],
                });
                expect(technical.benchmark).toEqual(
                    benchmarkFor(profile, symbol)
                );
            }
        );

        it("status: 'done'이어도 overall 결과는 저장하지 않는다", async () => {
            // 저장해 봐야 `toPriorAnalysis`가 전부 버리는 모양이라 90일짜리
            // 사문(死文) 행과 프롬프트 블롭만 남는다.
            mockRunOverallAnalysis.mockResolvedValueOnce({
                status: 'done' as const,
                result: { summary: 'ok' },
            } as never);

            await prewarmOverall('AAPL', 'Apple Inc.', undefined, false);

            expect(mockSaveAnalysisHistory).not.toHaveBeenCalled();
        });

        it("status: 'cached' → saveAnalysisHistory를 호출하지 않는다", async () => {
            mockRunOverallAnalysis.mockResolvedValueOnce({
                status: 'cached',
                result: { summary: 'cached' },
            } as never);

            await prewarmOverall('AAPL', 'Apple Inc.', undefined, false);

            expect(mockSaveAnalysisHistory).not.toHaveBeenCalled();
        });

        it("status: 'miss_no_trigger' → saveAnalysisHistory를 호출하지 않는다", async () => {
            mockRunOverallAnalysis.mockResolvedValueOnce({
                status: 'miss_no_trigger',
            } as never);

            await prewarmOverall('AAPL', 'Apple Inc.', undefined, false);

            expect(mockSaveAnalysisHistory).not.toHaveBeenCalled();
        });

        it('saveAnalysisHistory가 실패해도 prewarmOverall 자체는 실패하지 않는다', async () => {
            mockSaveAnalysisHistory.mockRejectedValueOnce(
                new Error('db write boom')
            );
            const errorSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});

            try {
                await expect(
                    prewarmOverall('AAPL', 'Apple Inc.', undefined, false)
                ).resolves.toEqual(expect.objectContaining({ status: 'done' }));
            } finally {
                errorSpy.mockRestore();
            }
        });
    });
});

describe('prewarm seam static guard', () => {
    it('the shared entities/analysis/api.ts source contains no request-context calls', () => {
        expect(SEAM_SOURCE).not.toMatch(
            /next\/headers|getCurrentUser|isBot|cookies|draftMode/
        );
    });
});
