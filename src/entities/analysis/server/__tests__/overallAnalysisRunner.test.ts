vi.mock('@y0ngha/siglens-core', async () => ({
    ...(await vi.importActual('@y0ngha/siglens-core')),
    runOverallAnalysis: vi.fn(),
    isEtRegularSessionOpen: vi.fn(() => true),
    computeFinancialsScorecard: vi.fn(() => undefined),
}));
vi.mock('@/shared/api/fmp/getFundamentalDataProvider', () => ({
    getFundamentalDataProvider: vi.fn(() => ({})),
}));
// 한국 종목은 PER·PBR을 DART 기준으로 바꿔 끼운 provider를 core에 넘긴다 — 감싸는 호출 자체를 관찰한다.
const { withKrValuation } = vi.hoisted(() => ({
    withKrValuation: vi.fn((provider: unknown) => provider),
}));
vi.mock('@/entities/kr-valuation/server/withKrValuation', () => ({
    withKrValuation,
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn().mockReturnValue({ db: {} }),
}));
vi.mock('@/entities/news-article/api', () => ({
    DrizzleNewsRepository: vi.fn().mockImplementation(function () {
        return { listBySymbol: vi.fn(async () => []) };
    }),
}));
vi.mock('@/entities/earnings-report/api', () => {
    const listEarningsDatesMock = vi.fn(
        async (..._args: unknown[]): Promise<readonly string[] | undefined> =>
            undefined
    );
    return {
        getNextEarningsReport: vi.fn(async () => null),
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
vi.mock('@/entities/economy/api/loadNewsMacroCalendar', () => ({
    loadNewsMacroCalendar: vi.fn(async () => []),
}));
vi.mock('@/entities/options-chain/server/optionsDataCache', () => ({
    fetchOptionsSnapshot: vi.fn(async () => null),
}));
vi.mock('@/shared/lib/options/openInterestStale', () => ({
    isOpenInterestSnapshotStale: vi.fn(() => false),
}));
vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: vi.fn(() => ({})),
}));
vi.mock(
    '@/entities/financials-statements/server/getFinancialsSnapshot',
    () => ({
        getFinancialsSnapshot: vi.fn(async () => ({})),
    })
);
const { mockPositionBucket } = vi.hoisted(() => ({
    mockPositionBucket: vi.fn(async (_input: unknown) => undefined),
}));
vi.mock('@/entities/portfolio/server/resolveHoldingPositionBucket', () => ({
    resolveHoldingPositionBucket: mockPositionBucket,
}));
const { mockAssetInfo } = vi.hoisted(() => ({
    mockAssetInfo: vi.fn(async (_symbol: string): Promise<unknown> => null),
}));
vi.mock('@/entities/ticker/server/getAssetInfo', () => ({
    getAssetInfo: mockAssetInfo,
}));
vi.mock('@/entities/ticker/lib/resolveMarketProfile', () => ({
    resolveMarketProfile: vi.fn().mockResolvedValue('us-equity'),
}));
vi.mock('@/entities/ticker/server/resolveKrxTickTable', () => ({
    resolveKrxTickTable: vi.fn().mockResolvedValue('share'),
}));
const { mockLoadInstrument } = vi.hoisted(() => ({
    mockLoadInstrument: vi.fn(async (): Promise<unknown> => undefined),
}));
vi.mock('@/entities/ticker/server/loadInstrumentProfile', () => ({
    loadInstrumentProfile: mockLoadInstrument,
}));
const { mockFlowsScorecard } = vi.hoisted(() => ({
    mockFlowsScorecard: vi.fn(async () => undefined as unknown),
}));
vi.mock(
    '@/entities/investor-flows/server/getOverallInvestorFlowsScorecard',
    () => ({ getOverallInvestorFlowsScorecard: mockFlowsScorecard })
);
const { mockMarketContext } = vi.hoisted(() => ({
    mockMarketContext: vi.fn(
        async (..._args: unknown[]) => undefined as unknown
    ),
}));
vi.mock(
    '@/entities/market-expectations/api/resolveAnalysisMarketContext',
    () => ({ resolveAnalysisMarketContext: mockMarketContext })
);
vi.mock('@/shared/lib/byokGate', () => ({
    resolveReasoning: vi.fn(
        (tier: string, clientReasoning?: boolean) =>
            tier !== 'free' && clientReasoning === true
    ),
}));
vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: vi.fn(),
}));

import { runOverallAnalysis, type ModelId } from '@y0ngha/siglens-core';
import { executeOverallAnalysis } from '@/entities/analysis/server/overallAnalysisRunner';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import {
    getNextEarningsReport,
    listEarningsDates,
} from '@/entities/earnings-report/api';
import { resolveKrxTickTable } from '@/entities/ticker/server/resolveKrxTickTable';
import { ByokOnlyRoutingError } from '@/shared/lib/byokOnly';

const mockRun = vi.mocked(runOverallAnalysis);
const BYOK_MODEL = 'claude-opus-5-5' as ModelId;
const FREE_MODEL = 'gemini-3.5-flash-lite' as ModelId;

/** 호출을 모델로 고른다(인덱스로 잡지 않는다). */
const callFor = (modelId: ModelId) =>
    mockRun.mock.calls.find(([arg]) => arg.modelId === modelId)?.[0];
const base = {
    symbol: 'AAPL',
    companyName: 'Apple',
    timeframe: '1Day' as const,
    locale: 'en' as const,
};
const byokCaller = {
    userId: 'u1',
    tier: 'member' as const,
    userApiKey: 'sk-user',
    byokOnly: true,
};

beforeEach(() => {
    vi.clearAllMocks();
    mockRun.mockResolvedValue({ status: 'done', result: {} } as never);
    mockFlowsScorecard.mockResolvedValue(undefined);
    vi.mocked(listEarningsDates).mockResolvedValue(undefined);
    mockMarketContext.mockResolvedValue(undefined);
});

describe('executeOverallAnalysis — 공급자 심볼(fmpSymbol)', () => {
    const runFor = (symbol: string) =>
        executeOverallAnalysis({
            ...base,
            symbol,
            caller: byokCaller,
            modelId: BYOK_MODEL,
        });

    it('종목의 공급자 심볼로 technical 축의 봉과 보유 버킷의 시세를 읽게 한다', async () => {
        mockAssetInfo.mockResolvedValueOnce({
            symbol: 'VIX',
            fmpSymbol: '^VIX',
        });
        await runFor('VIX');
        expect(mockAssetInfo).toHaveBeenCalledWith('VIX');
        expect(callFor(BYOK_MODEL)?.technical.fmpSymbol).toBe('^VIX');
        expect(mockPositionBucket).toHaveBeenCalledWith(
            expect.objectContaining({ symbol: 'VIX', quoteSymbol: '^VIX' })
        );
    });

    it('공급자 심볼이 없으면 옵션을 싣지 않는다', async () => {
        mockAssetInfo.mockResolvedValueOnce({ symbol: 'AAPL' });
        await runFor('AAPL');
        expect(callFor(BYOK_MODEL)?.technical).not.toHaveProperty('fmpSymbol');
    });

    it('조회가 실패하면 틀린 봉으로 분석하지 않고 실패한다', async () => {
        const failure = new Error('db down');
        mockAssetInfo.mockRejectedValueOnce(failure);
        await expect(runFor('VIX')).rejects.toBe(failure);
        expect(mockRun).not.toHaveBeenCalled();
    });
});

describe('executeOverallAnalysis — 뉴스 축 instrumentKind', () => {
    it.each([
        ['AAPL', 'Apple', 'company'],
        ['SPY', 'SPDR S&P 500 ETF Trust', 'fund'],
    ] as const)('%s → %s', async (symbol, companyName, kind) => {
        await executeOverallAnalysis({
            ...base,
            symbol,
            companyName,
            caller: byokCaller,
            modelId: BYOK_MODEL,
        });
        expect(callFor(BYOK_MODEL)?.instrumentKind).toBe(kind);
    });
});

describe('executeOverallAnalysis — 한국 종목 PER·PBR provider', () => {
    it('core의 fundamentalProvider는 `withKrValuation`이 심볼과 함께 감싼 것이다', async () => {
        const wrapped = { label: 'dart-aware provider' };
        withKrValuation.mockReturnValueOnce(wrapped);

        await executeOverallAnalysis({
            ...base,
            symbol: '005930.KS',
            companyName: '삼성전자',
            caller: byokCaller,
            modelId: BYOK_MODEL,
        });

        expect(callFor(BYOK_MODEL)?.fundamentalProvider).toBe(wrapped);
        expect(withKrValuation).toHaveBeenCalledWith({}, '005930.KS');
    });
});

describe('executeOverallAnalysis — 실적 발표일(earningsDates) 주입', () => {
    it('실적 갱신 뒤 DB에서 읽은 발표일을 technical 축 earningsDates로 넘긴다', async () => {
        const dates = ['2026-07-30', '2026-10-29'];
        vi.mocked(listEarningsDates).mockResolvedValue(dates);
        const order: string[] = [];
        vi.mocked(getNextEarningsReport).mockImplementationOnce(async () => {
            order.push('refresh');
            return null;
        });
        vi.mocked(listEarningsDates).mockImplementationOnce(async () => {
            order.push('read');
            return dates;
        });

        await executeOverallAnalysis({
            ...base,
            caller: byokCaller,
            modelId: BYOK_MODEL,
        });

        expect(order).toEqual(['refresh', 'read']);
        expect(callFor(BYOK_MODEL)?.technical?.earningsDates).toBe(dates);
    });

    it('발표일을 못 구하면(undefined) technical 축에 필드를 싣지 않고 분석은 진행된다', async () => {
        vi.mocked(listEarningsDates).mockResolvedValue(undefined);

        await executeOverallAnalysis({
            ...base,
            caller: byokCaller,
            modelId: BYOK_MODEL,
        });

        expect(callFor(BYOK_MODEL)).toBeDefined();
        expect(callFor(BYOK_MODEL)?.technical).not.toHaveProperty(
            'earningsDates'
        );
    });
});

describe('executeOverallAnalysis — technical 축의 상품 종류와 최신 이벤트', () => {
    it('공용 로더의 종류와 호출자가 읽은 최신 이벤트를 넘기고, 펀드에는 실적 발표일을 싣지 않는다', async () => {
        const instrument = { kind: 'leveraged_etf', leverage: 3 };
        const freshMarketEvents = [
            {
                publishedAt: new Date('2026-08-02T14:30:00Z'),
                category: 'macro',
                sentiment: 'neutral',
                impact: 'high',
            } as const,
        ];
        mockLoadInstrument.mockResolvedValueOnce(instrument);
        vi.mocked(resolveKrxTickTable).mockResolvedValueOnce('etp');
        vi.mocked(listEarningsDates).mockResolvedValue(['2026-07-30']);

        await executeOverallAnalysis({
            ...base,
            symbol: '122630.KS',
            caller: byokCaller,
            modelId: BYOK_MODEL,
            options: { freshMarketEvents },
        });

        expect(mockLoadInstrument).toHaveBeenCalledWith('122630.KS', 'etp');
        const technical = callFor(BYOK_MODEL)?.technical;
        expect(technical?.instrument).toBe(instrument);
        expect(technical?.freshMarketEvents).toBe(freshMarketEvents);
        expect(technical).not.toHaveProperty('earningsDates');
    });

    it('종류를 모르거나 최신 이벤트를 받지 않으면 옵션을 싣지 않는다', async () => {
        await executeOverallAnalysis({
            ...base,
            caller: byokCaller,
            modelId: BYOK_MODEL,
        });

        const technical = callFor(BYOK_MODEL)?.technical;
        expect(technical).toBeDefined();
        expect(technical).not.toHaveProperty('instrument');
        expect(technical).not.toHaveProperty('freshMarketEvents');
    });
});

describe('executeOverallAnalysis — 수급 점수표(investorFlowsScorecard) 주입', () => {
    it('웹 액션·공개 API가 공유하는 이 경로가 점수표를 core에 그대로 넘긴다', async () => {
        const scorecard = { composite: { score: 12 } };
        mockFlowsScorecard.mockResolvedValue(scorecard);

        await executeOverallAnalysis({
            ...base,
            caller: byokCaller,
            modelId: BYOK_MODEL,
        });

        expect(mockFlowsScorecard).toHaveBeenCalledWith('AAPL', 'us-equity');
        expect(callFor(BYOK_MODEL)).toMatchObject({
            investorFlowsScorecard: scorecard,
        });
    });

    it('데이터 없음(null)은 null로, 미통합(undefined)은 undefined로 구분해 넘긴다', async () => {
        mockFlowsScorecard.mockResolvedValue(null);
        await executeOverallAnalysis({
            ...base,
            caller: byokCaller,
            modelId: BYOK_MODEL,
        });
        expect(callFor(BYOK_MODEL)).toMatchObject({
            investorFlowsScorecard: null,
        });

        mockRun.mockClear();
        mockFlowsScorecard.mockResolvedValue(undefined);
        await executeOverallAnalysis({
            ...base,
            caller: byokCaller,
            modelId: BYOK_MODEL,
        });
        expect(callFor(BYOK_MODEL)?.investorFlowsScorecard).toBeUndefined();
    });
});

describe('executeOverallAnalysis — KRX 호가표 주입', () => {
    it('해석된 호가표를 core에 그대로 넘긴다', async () => {
        vi.mocked(resolveKrxTickTable).mockResolvedValueOnce('etp');

        await executeOverallAnalysis({
            ...base,
            caller: byokCaller,
            modelId: BYOK_MODEL,
        });

        expect(callFor(BYOK_MODEL)).toMatchObject({ krxTickTable: 'etp' });
    });
});

describe('executeOverallAnalysis', () => {
    it('호출자의 tier·userApiKey·userId를 네 축에 넘기고 세션 쿠키는 읽지 않는다', async () => {
        await executeOverallAnalysis({
            ...base,
            caller: byokCaller,
            modelId: BYOK_MODEL,
        });

        expect(mockRun).toHaveBeenCalledTimes(1);
        const arg = callFor(BYOK_MODEL);
        expect(arg).toMatchObject({
            tier: 'member',
            userApiKey: 'sk-user',
            modelId: BYOK_MODEL,
            locale: 'en',
            skipEnqueueIfMiss: false,
            keyPolicy: 'byok-only',
            technical: { tierContext: { userId: 'u1', tier: 'member' } },
        });
        // providerFallback을 켜지 않는다 — 켜면 사용자 키 DeepSeek 실패 시 서버 Gemini 키로 재시도한다.
        expect(arg).not.toHaveProperty('providerFallback');
        expect(getCurrentUser).not.toHaveBeenCalled();
        expect(mockPositionBucket).toHaveBeenCalledWith(
            expect.objectContaining({ userId: 'u1', tier: 'member' })
        );
    });

    it('cacheOnly 확인 호출은 키 없이 byok-only로 보내고 skipEnqueueIfMiss를 켠다', async () => {
        await executeOverallAnalysis({
            ...base,
            caller: { userId: 'u1', tier: 'member', byokOnly: true },
            modelId: BYOK_MODEL,
            options: { cacheOnly: true },
        });
        const arg = callFor(BYOK_MODEL);
        expect(arg).toMatchObject({
            skipEnqueueIfMiss: true,
            keyPolicy: 'byok-only',
        });
        expect(arg).not.toHaveProperty('userApiKey');
    });

    it.each(['free', 'member', 'pro'] as const)(
        'byokOnly는 %s tier·free 등급 모델도 실제 tier 그대로 사용자 키와 byok-only로 보낸다',
        async tier => {
            await executeOverallAnalysis({
                ...base,
                caller: { ...byokCaller, tier },
                modelId: FREE_MODEL,
            });
            expect(callFor(FREE_MODEL)).toMatchObject({
                tier,
                userApiKey: 'sk-user',
                keyPolicy: 'byok-only',
                modelId: FREE_MODEL,
            });
        }
    );

    it('byokOnly에서 생성 호출에 키가 없으면 입력 조립·core 호출 전에 거절한다', async () => {
        await expect(
            executeOverallAnalysis({
                ...base,
                caller: { userId: 'u1', tier: 'member', byokOnly: true },
                modelId: BYOK_MODEL,
            })
        ).rejects.toBeInstanceOf(ByokOnlyRoutingError);
        expect(mockRun).not.toHaveBeenCalled();
        expect(mockPositionBucket).not.toHaveBeenCalled();
    });

    it('쿠키 액션 호출자(byokOnly 아님)는 검사를 받지 않는다 — 서버 키 정책 그대로', async () => {
        await executeOverallAnalysis({
            ...base,
            caller: { userId: null, tier: 'free' },
            modelId: FREE_MODEL,
        });
        const arg = callFor(FREE_MODEL);
        expect(arg).toMatchObject({ tier: 'free', modelId: FREE_MODEL });
        expect(arg).not.toHaveProperty('userApiKey');
        // 웹 쿠키 경로는 기본 tier 정책 그대로다 — keyPolicy를 싣지 않는다.
        expect(arg).not.toHaveProperty('keyPolicy');
    });

    it('core의 예외는 삼키지 않고 던진다', async () => {
        const failure = new Error('AI_SERVER_UNSTABLE');
        mockRun.mockRejectedValue(failure);
        await expect(
            executeOverallAnalysis({
                ...base,
                caller: byokCaller,
                modelId: BYOK_MODEL,
            })
        ).rejects.toBe(failure);
    });
});

describe('executeOverallAnalysis — 시장 기대 맥락(marketContext) 주입', () => {
    const NOW_MS = Date.parse('2026-12-10T12:00:00.000Z');
    const soon = new Date(NOW_MS + 24 * 3_600_000).toISOString();
    const later = new Date(NOW_MS + 20 * 24 * 3_600_000).toISOString();
    const CONTEXT = {
        events: [
            {
                label: 'FOMC 금리 결정',
                at: soon,
                outcomes: [{ name: '동결', prob: 0.9 }],
                sourceKind: 'futures',
            },
            {
                label: 'CPI 발표(전월 대비)',
                at: later,
                outcomes: [{ name: '0.2~0.3%', prob: 0.6 }],
                sourceKind: 'prediction_market',
            },
        ],
        optionsImpliedMove: { impliedMovePct: 4.2, expiry: '2026-12-18' },
    };

    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(NOW_MS);
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('맥락이 없으면(스위치 꺼짐·읽기 실패) 어느 축에도 옵션을 싣지 않는다', async () => {
        await executeOverallAnalysis({
            ...base,
            caller: byokCaller,
            modelId: BYOK_MODEL,
        });

        const call = callFor(BYOK_MODEL);
        expect(call).not.toHaveProperty('marketContext');
        expect(call).not.toHaveProperty('news');
        expect(call?.technical).not.toHaveProperty('marketContext');
    });

    it('맥락이 있으면 종합 자신과 technical 축에는 그대로, 뉴스 축에는 가까운 일정만 싣는다', async () => {
        mockMarketContext.mockResolvedValue(CONTEXT);

        await executeOverallAnalysis({
            ...base,
            caller: byokCaller,
            modelId: BYOK_MODEL,
        });

        const call = callFor(BYOK_MODEL);
        expect(call?.marketContext).toBe(CONTEXT);
        expect(call?.technical.marketContext).toBe(CONTEXT);
        const news = call?.news as { marketContext?: typeof CONTEXT };
        expect(news.marketContext?.events?.map(e => e.label)).toEqual([
            'FOMC 금리 결정',
        ]);
        expect(news.marketContext).not.toHaveProperty('optionsImpliedMove');
    });

    it('종목의 자산 종류와 심볼로 읽고, 이 요청이 정한 시각을 넘긴다', async () => {
        await executeOverallAnalysis({
            ...base,
            caller: byokCaller,
            modelId: BYOK_MODEL,
        });

        // 옵션 스냅샷은 넘기지 않는다 — peek(`resolvePeekMarketOptions`)과 입력이 같아야 캐시 키가 맞는다.
        expect(mockMarketContext).toHaveBeenCalledWith({
            assetClass: 'equity',
            symbol: 'AAPL',
            now: new Date(NOW_MS),
        });
    });
});
