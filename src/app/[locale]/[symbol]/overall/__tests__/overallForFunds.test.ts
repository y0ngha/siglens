/**
 * 종합 분석을 만드는 두 경로(실행기, 프리웜)와 엿보기 두 곳(종합 페이지의 렌더, 공개 라우트)을 **core의 실제 구현**으로 돌려 본다. 가짜는 바깥 경계뿐이다: 공급자,
 * 모델의 HTTP 응답, 캐시 저장소, 상품 판정의 입력(자산 정보, 공급자의 ETF 여부). 모델을 부르는 분석의 종류는 요청에 실린
 * 응답 스키마로 가른다.
 */
vi.mock('server-only', () => ({}));
const m = vi.hoisted(() => ({
    store: new Map<string, unknown>(),
    getProfile: vi.fn(),
    price: vi.fn(),
    asset: vi.fn(),
    etfFlag: vi.fn(),
    listing: vi.fn(),
    runOptions: vi.fn(),
    standaloneOptions: vi.fn(),
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => {
    const actual =
        await importOriginal<typeof import('@y0ngha/siglens-core')>();
    const cache = {
        get: async (key: string) => m.store.get(key) ?? null,
        set: async (key: string, value: unknown) => {
            m.store.set(key, value);
        },
        delete: async (key: string) => {
            m.store.delete(key);
        },
    } as CacheProvider;
    return {
        ...actual,
        runOverallAnalysis: (options: RunOverallAnalysisOptions) => {
            m.runOptions(options);
            return actual.runOverallAnalysis({ ...options, cache });
        },
        runFundamentalAnalysis: (options: SubmitFundamentalAnalysisOptions) => {
            m.standaloneOptions(options);
            return actual.runFundamentalAnalysis({ ...options, cache });
        },
        peekOverallAnalysisCache: (
            ...args: Parameters<typeof actual.peekOverallAnalysisCache>
        ) => {
            const [symbol, name, timeframe, model, reasoning, tier] = args;
            return actual.peekOverallAnalysisCache(
                symbol,
                name,
                timeframe,
                model,
                reasoning,
                tier,
                args[6],
                args[7],
                { ...args[8], cache }
            );
        },
    };
});
vi.mock('@/entities/analysis/server/fetchQuotePriceForAnalysis', () => ({
    fetchQuotePriceForAnalysis: m.price,
}));
vi.mock('@/shared/api/fmp/getFundamentalDataProvider', () => ({
    getFundamentalDataProvider: () => ({
        getProfile: m.getProfile,
        getKeyMetricsTtm: async () => null,
        getRatiosTtm: async () => null,
        getCashFlowStatement: async () => null,
        getIncomeStatementGrowth: async () => null,
        getFinancialScores: async () => null,
        getStockPeers: async () => [],
        getAnalystEstimates: async () => null,
        getGradesConsensus: async () => null,
        getPriceTargetConsensus: async () => ({
            targetHigh: 260,
            targetLow: 200,
            targetMedian: 240,
            targetConsensus: 240,
        }),
        getPriceTargetSummary: async () => null,
        getSectorPerformanceSnapshot: async () => [],
        getHistoricalSectorPerformance: async () => [],
        getEarningsReport: async () => null,
    }),
}));
vi.mock('@/entities/kr-valuation/server/withKrValuation', () => ({
    withKrValuation: (provider: unknown) => provider,
}));
vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: () => ({
        getBars: async () =>
            Array.from({ length: 300 }, (_, i) => {
                const close = 180 + Math.sin(i / 9) * 12 + i / 20;
                return {
                    time: 1_750_000_000 + i * 86_400,
                    open: close - 1,
                    high: close + 2,
                    low: close - 2,
                    close,
                    volume: 1_000_000 + i,
                };
            }),
        getQuote: async () => null,
    }),
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: {} }),
}));
vi.mock('@/entities/news-article/api', () => ({
    DrizzleNewsRepository: class {
        listBySymbol = async () => [
            {
                id: 'n1',
                symbol: 'TEST',
                source: 'Reuters',
                url: 'https://reuters.com/a',
                publishedAt: '2026-12-01T10:00:00.000Z',
                titleEn: 't',
                bodyEn: 'b',
                titleKo: '제목',
                bodyKo: '본문',
                summaryKo: '요약',
                sentiment: 'bullish',
                priceImpact: 'positive',
                category: 'earnings',
                analyzedAt: new Date('2026-12-01T11:00:00.000Z'),
            },
        ];
    },
}));
vi.mock('@/entities/earnings-report/api', () => ({
    getNextEarningsReport: async () => null,
    listEarningsDatesAfterRefresh: async () => undefined,
    resolveEarningsDates: async () => undefined,
}));
vi.mock('@/entities/economy/api/loadNewsMacroCalendar', () => ({
    loadNewsMacroCalendar: async () => [],
}));
vi.mock('@/entities/options-chain/server/optionsDataCache', () => ({
    fetchOptionsSnapshot: async () => null,
}));
vi.mock(
    '@/entities/financials-statements/server/getFinancialsSnapshot',
    () => ({
        getFinancialsSnapshot: async () => {
            throw new Error('no financials');
        },
    })
);
vi.mock(
    '@/entities/investor-flows/server/getOverallInvestorFlowsScorecard',
    () => ({ getOverallInvestorFlowsScorecard: async () => undefined })
);
vi.mock('@/entities/analysis/server/overallPromptInputs', () => ({
    loadOverallPromptInputs: async () => ({
        technicalPriorAnalyses: [],
        overallPriorAnalyses: [],
        marketEvents: [],
        freshMarketEvents: [],
    }),
}));
vi.mock('@/entities/portfolio/server/resolveHoldingPositionBucket', () => ({
    resolveHoldingPositionBucket: async () => undefined,
}));
vi.mock('@/entities/ticker/server/getAssetInfo', () => ({
    getAssetInfo: m.asset,
}));
vi.mock('@/entities/ticker/server/getAssetInfoStatic', () => ({
    getAssetInfoStatic: m.asset,
}));
vi.mock('@/entities/ticker/server/assetInfoPersistence', () => ({
    readFromDatabase: m.asset,
}));
vi.mock('@/entities/ticker/server/fmpCryptoMembership', () => ({
    fmpCryptoMembership: async (symbol: string) =>
        symbol === 'BTCUSD' ? { name: 'Bitcoin' } : null,
}));
vi.mock('@/entities/ticker/server/resolveUsEtfFlag', () => ({
    resolveUsEtfFlag: m.etfFlag,
    resolveUsEtfFlagStatic: m.etfFlag,
    peekUsEtfFlag: m.etfFlag,
}));
vi.mock('@/entities/ticker/server/resolveKrxTickTable', () => ({
    resolveKrxTickTable: m.listing,
    resolveKrxTickTableStatic: m.listing,
    peekKrxTickTable: m.listing,
}));
// 페이지의 데이터 캐시는 요청 범위 밖이라 통과시킨다.
vi.mock('@/shared/cache/staticSymbolCache', () => ({
    staticSymbolCache: (
        _key: unknown,
        _symbol: string,
        read: () => Promise<unknown>
    ) => read(),
}));
vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: async () => null,
}));
vi.mock('@/entities/auth/server/resolveCallerTier', () => ({
    resolveCallerTier: async () => 'free',
}));
vi.mock('@/entities/analysis-plain/server/readStoredPlainText', () => ({
    readStoredPlainText: async () => null,
}));

import {
    DEEPSEEK_V4_1_FLASH_MODEL,
    peekOverallAnalysisCache,
    type CacheProvider,
    type SubmitFundamentalAnalysisOptions,
    type RunOverallAnalysisOptions,
} from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadOverallPeek } from '@/app/[locale]/[symbol]/overall/_lib/overallPeek';
import { runFundamentalAnalysisAction } from '@/entities/analysis/actions/runFundamentalAnalysisAction';
import { prewarmFundamental, prewarmOverall } from '@/entities/analysis/api';
import { executeOverallAnalysis } from '@/entities/analysis/server/overallAnalysisRunner';
import { peekOverallForCaller } from '@/entities/analysis/server/peekOverallForCaller';
import { loadPageInstrumentProfile } from '@/entities/ticker/server/loadPageInstrumentProfile';
import type { AssetInfo } from '@/shared/lib/types';
import { responsesStream } from '@/shared/test-utils/deepSeekStream';

const REPLIES = {
    technical: {
        summary: '추세는 위쪽입니다.',
        trend: 'bullish',
        riskLevel: 'medium',
        keyLevels: { support: [], resistance: [] },
        priceTargets: {},
        patternSummaries: [],
        strategyResults: [],
        candlePatterns: [],
        trendlineIds: [],
    },
    fundamental: {
        overallConclusionKo: '재무는 탄탄합니다.',
        categoryAssessments: [],
        riskFactorsKo: [],
        overallSentiment: 'neutral',
    },
    news: {
        currentDriverKo: '수요가 늘었습니다.',
        keyEventsKo: [],
        upcomingEventsKo: [],
        overallSentiment: 'neutral',
    },
    overall: {
        headlineKo: '방향은 중립입니다.',
        technicalBulletsKo: ['추세는 위쪽입니다.'],
        // 모델이 시킨 대로 비우지 않아도 core가 펀드의 이 항목을 비운다.
        fundamentalBulletsKo: ['재무는 탄탄합니다.'],
        newsBulletsKo: ['수요가 늘었습니다.'],
        optionsBulletsKo: [],
        financialsBulletsKo: [],
        integratedConclusionKo: '중립입니다.',
        scenarios: [],
        riskFactorsKo: [],
    },
} as const;
type Axis = keyof typeof REPLIES;

/** 축마다 그 응답 스키마에만 있는 필드. */
const SCHEMA_MARK: Record<Axis, string> = {
    technical: 'patternSummaries',
    fundamental: 'categoryAssessments',
    news: 'currentDriverKo',
    overall: 'headlineKo',
};

interface ModelCall {
    readonly axis: Axis;
    readonly input: string;
}
const calls: ModelCall[] = [];

const answer: typeof fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body)) as {
        input: string;
        text: { format: { schema: { properties: object } } };
    };
    const axis = (Object.keys(SCHEMA_MARK) as Axis[]).find(
        key => SCHEMA_MARK[key] in body.text.format.schema.properties
    );
    if (axis === undefined) throw new Error('unexpected model call');
    calls.push({ axis, input: body.input });
    return responsesStream(JSON.stringify(REPLIES[axis]));
};

const ASSETS: Record<string, AssetInfo> = {
    SPY: { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust' },
    // 이름과 목록으로는 펀드인지 알 수 없고 공급자만 ETF라고 안다.
    GBTC: { symbol: 'GBTC', name: 'Grayscale Bitcoin Trust' },
    AAPL: { symbol: 'AAPL', name: 'Apple Inc.' },
    '069500.KS': { symbol: '069500.KS', name: 'KODEX 200' },
    '005930.KS': { symbol: '005930.KS', name: 'Samsung Electronics' },
    BTCUSD: { symbol: 'BTCUSD', name: 'Bitcoin', marketProfile: 'crypto' },
};
const axesCalled = () => calls.map(call => call.axis).toSorted();
const optionsOf = (symbol: string) =>
    m.runOptions.mock.calls
        .map(([options]) => options as RunOverallAnalysisOptions)
        .find(options => options.symbol === symbol);
const peek = (symbol: string) =>
    peekOverallForCaller({
        symbol,
        timeframe: '1Day',
        modelId: DEEPSEEK_V4_1_FLASH_MODEL,
        reasoning: false,
        locale: 'ko',
    });
/** 종합 페이지의 렌더처럼 페이지 로더로 종류를 읽고 엿본다. */
const peekFromPage = async (symbol: string) => {
    const assetInfo: AssetInfo = (await m.asset(symbol)) ?? {
        symbol,
        name: symbol,
    };
    const instrument = await loadPageInstrumentProfile(symbol, assetInfo);
    return loadOverallPeek(symbol, assetInfo.name, 'ko', instrument?.kind);
};
const peekWith = (symbol: string, options: object) =>
    peekOverallAnalysisCache(
        symbol,
        symbol,
        '1Day',
        DEEPSEEK_V4_1_FLASH_MODEL,
        false,
        'free',
        undefined,
        'ko',
        options
    );

function setUp() {
    vi.stubEnv('DEEPSEEK_API_KEY', 'test-key');
    vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', '');
    vi.spyOn(globalThis, 'fetch').mockImplementation(answer);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    calls.length = 0;
    m.store.clear();
    m.runOptions.mockReset();
    m.standaloneOptions.mockReset();
    m.price.mockReset().mockResolvedValue(200);
    m.etfFlag.mockReset().mockResolvedValue(false);
    m.listing
        .mockReset()
        .mockImplementation(async (symbol: string) =>
            symbol === '069500.KS' ? 'etp' : 'share'
        );
    m.asset
        .mockReset()
        .mockImplementation(async (symbol: string) => ASSETS[symbol] ?? null);
    m.getProfile.mockReset().mockImplementation(async (symbol: string) => ({
        symbol,
        companyName: symbol,
        sector: 'Technology',
        industry: 'Hardware',
        marketCap: 1_000_000_000,
        ceo: null,
        website: null,
        description: null,
    }));
}
function tearDown() {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
}

describe.each([
    [
        'executeOverallAnalysis',
        (symbol: string) =>
            executeOverallAnalysis({
                caller: { userId: null, tier: 'free', byokOnly: false },
                symbol,
                companyName: symbol,
                timeframe: '1Day',
                modelId: DEEPSEEK_V4_1_FLASH_MODEL,
                locale: 'ko',
            }),
        (symbol: string) =>
            runFundamentalAnalysisAction(
                symbol,
                DEEPSEEK_V4_1_FLASH_MODEL,
                'ko'
            ),
    ],
    [
        'prewarmOverall',
        (symbol: string) => prewarmOverall(symbol, symbol, undefined, false),
        (symbol: string) => prewarmFundamental(symbol, false),
    ],
])('%s', (_path, run, runStandaloneFundamental) => {
    beforeEach(setUp);
    afterEach(tearDown);

    it('펀드는 펀더멘털 공급자도 모델도 부르지 않고 나머지 축과 종합은 만든다', async () => {
        const result = await run('SPY');

        expect(result).toMatchObject({
            status: 'done',
            result: {
                headlineKo: REPLIES.overall.headlineKo,
                fundamentalBulletsKo: [],
            },
        });
        expect(axesCalled()).toEqual(['news', 'overall', 'technical']);
        expect(m.getProfile).not.toHaveBeenCalled();
        expect(optionsOf('SPY')).toMatchObject({ skipFundamental: true });
        expect(optionsOf('SPY')).not.toHaveProperty('fundamental');
    });

    it.each(['SPY', '069500.KS'])(
        '펀드(%s)의 결과는 같은 판정을 한 엿보기만 찾는다',
        async symbol => {
            await run(symbol);

            expect(axesCalled()).not.toContain('fundamental');
            const headline = REPLIES.overall.headlineKo;
            expect((await peek(symbol)).result?.headlineKo).toBe(headline);
            expect((await peekFromPage(symbol))?.data.headlineKo).toBe(
                headline
            );
            await expect(
                peekWith(symbol, { skipFundamental: true })
            ).resolves.not.toBeNull();
            await expect(peekWith(symbol, {})).resolves.toBeNull();
        }
    );

    it('한국 회사의 결과는 옵션 없는 키에 있고 두 엿보기가 찾는다', async () => {
        await run('005930.KS');

        expect(axesCalled()).toContain('fundamental');
        expect((await peek('005930.KS')).result).not.toBeNull();
        await expect(peekFromPage('005930.KS')).resolves.not.toBeNull();
        await expect(
            peekWith('005930.KS', { skipFundamental: true })
        ).resolves.toBeNull();
    });

    it('종류를 읽지 못하면 회사처럼 돌고, 그 결과는 종류를 안 뒤의 엿보기에 나오지 않는다', async () => {
        m.asset.mockResolvedValue(null);
        await run('GBTC');

        expect(axesCalled()).toContain('fundamental');
        expect(optionsOf('GBTC')).not.toHaveProperty('skipFundamental');
        // 엿보기도 종류를 모르면 같은 키를 읽는다.
        expect((await peek('GBTC')).result).not.toBeNull();
        await expect(peekFromPage('GBTC')).resolves.not.toBeNull();

        m.asset.mockResolvedValue(ASSETS.GBTC);
        m.etfFlag.mockResolvedValue(true);
        expect((await peek('GBTC')).result).toBeNull();
        await expect(peekFromPage('GBTC')).resolves.toBeNull();
    });

    it('회사는 펀더멘털 축을 돌리고, 목표가 대비 여력이 적힌 프롬프트를 쓴다', async () => {
        const result = await run('AAPL');

        expect(result).toMatchObject({
            result: {
                fundamentalBulletsKo: REPLIES.overall.fundamentalBulletsKo,
            },
        });
        expect(axesCalled()).toEqual([
            'fundamental',
            'news',
            'overall',
            'technical',
        ]);
        expect(optionsOf('AAPL')).not.toHaveProperty('skipFundamental');
        // 현재가 200, 컨센서스 240.
        expect(
            calls.find(call => call.axis === 'fundamental')?.input
        ).toContain('- Price Target Upside: +20.0%');
        expect((await peek('AAPL')).result).not.toBeNull();
    });

    it('코인은 두 옵션을 모두 싣지 않는다', async () => {
        await run('BTCUSD');

        const options = optionsOf('BTCUSD');
        expect(options?.assetClass).toBe('crypto');
        expect(options).not.toHaveProperty('skipFundamental');
        expect(options).not.toHaveProperty('fundamental');
        expect(m.price).not.toHaveBeenCalled();
        expect(axesCalled()).not.toContain('fundamental');
    });

    it('단독 펀더멘털 분석이 만든 캐시가 있으면 현재가를 조회하지 않는다', async () => {
        await runStandaloneFundamental('AAPL');
        expect(m.price).toHaveBeenCalledTimes(1);

        await run('AAPL');

        expect(optionsOf('AAPL')?.fundamental?.currentPrice).toBeTypeOf(
            'function'
        );
        expect(axesCalled().filter(axis => axis === 'fundamental')).toEqual([
            'fundamental',
        ]);
        expect(m.price).toHaveBeenCalledTimes(1);
    });

    it('종합에 넘기는 현재가는 단독 펀더멘털 분석과 같은 종목으로 같은 함수를 부른다', async () => {
        await runStandaloneFundamental('AAPL');
        await run('AAPL');
        const standalone = (
            m.standaloneOptions.mock.lastCall?.[0] as
                | SubmitFundamentalAnalysisOptions
                | undefined
        )?.currentPrice;
        const overall = optionsOf('AAPL')?.fundamental?.currentPrice;
        if (typeof standalone !== 'function' || typeof overall !== 'function')
            throw new Error('expected lazy prices');

        for (const getter of [standalone, overall]) {
            m.price.mockClear().mockResolvedValue(321);
            await expect(getter()).resolves.toBe(321);
            expect(m.price.mock.calls).toEqual([['AAPL']]);
            m.price.mockResolvedValue(undefined);
            await expect(getter()).resolves.toBeNull();
        }
    });
});
