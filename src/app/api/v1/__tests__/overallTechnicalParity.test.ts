/**
 * 종합 분석의 technical 축이 단독 기술적 분석과 같은 옵션을 받는지. 하나라도 다르면 core 캐시 키나 프롬프트가 갈려, 종합이 차트
 * 탭의 분석을 재사용하지 못하고 하나 더 만든다. 양쪽 옵션은 모두 실제 경로가 만든다: 단독은 `loadTechnicalPromptOptions`(공개 API),
 * 종합은 `loadOverallPromptInputs` + `executeOverallAnalysis`(스트림, 에이전트, 공개 API가 함께 쓴다). 프리웜의 짝은
 * `entities/analysis/__tests__/api.test.ts`에 있다.
 */
vi.mock('server-only', () => ({}));

const m = vi.hoisted(() => ({
    runOverall: vi.fn(
        async (
            _input: Record<string, unknown> & {
                technical: Record<string, unknown>;
            }
        ) => ({ status: 'cached' })
    ),
    findRecentForPrompt: vi.fn(),
    marketContext: vi.fn(),
    positionBucket: vi.fn(),
    profile: vi.fn(),
    asset: vi.fn(),
    provider: { getBars: vi.fn(), getQuote: vi.fn() },
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    runOverallAnalysis: m.runOverall,
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: {} }),
}));
vi.mock('@/entities/analysis/analysisHistoryRepository', () => ({
    DrizzleAnalysisHistoryRepository: class {
        findRecentForPrompt = m.findRecentForPrompt;
    },
}));
vi.mock('@/entities/news-article/marketEventsRepository', () => ({
    findPromptMarketEvents: async () => ({
        marketEvents: [{ category: 'earnings' }],
        freshMarketEvents: [{ category: 'macro' }],
    }),
}));
vi.mock('@/entities/news-article/api', () => ({
    DrizzleNewsRepository: class {
        listBySymbol = async () => [];
    },
}));
vi.mock('@/entities/earnings-report/api', () => {
    const dates = async () => ['2026-10-29'];
    return {
        getNextEarningsReport: async () => null,
        listEarningsDates: dates,
        listEarningsDatesAfterRefresh: dates,
    };
});
vi.mock('@/entities/ticker/server/loadInstrumentProfile', () => ({
    loadInstrumentProfile: async () => ({ kind: 'stock' }),
}));
vi.mock('@/entities/ticker/server/resolveKrxTickTable', () => ({
    resolveKrxTickTable: async () => 'share',
}));
vi.mock('@/entities/ticker/server/getAssetInfo', () => ({
    getAssetInfo: m.asset,
}));
vi.mock('@/entities/ticker/lib/resolveMarketProfile', () => ({
    resolveMarketProfile: m.profile,
}));
vi.mock('@/entities/portfolio/server/resolveHoldingPositionBucket', () => ({
    resolveHoldingPositionBucket: m.positionBucket,
}));
vi.mock(
    '@/entities/market-expectations/api/resolveAnalysisMarketContext',
    () => ({ resolveAnalysisMarketContext: m.marketContext })
);
vi.mock(
    '@/entities/investor-flows/server/getOverallInvestorFlowsScorecard',
    () => ({ getOverallInvestorFlowsScorecard: async () => undefined })
);
vi.mock('@/entities/analysis/server/overallAxisInputs', () => ({
    isOptionsOiStale: () => false,
    loadFinancialsScorecardOrUndefined: async () => undefined,
    loadOptionsSnapshotOrNull: async () => null,
}));
vi.mock('@/entities/economy/api/loadNewsMacroCalendar', () => ({
    loadNewsMacroCalendar: async () => [],
}));
vi.mock('@/entities/kr-valuation/server/withKrValuation', () => ({
    withKrValuation: (provider: unknown) => provider,
}));
vi.mock('@/shared/api/fmp/getFundamentalDataProvider', () => ({
    getFundamentalDataProvider: () => ({}),
}));
vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: () => m.provider,
}));

import {
    DEEPSEEK_V4_1_FLASH_MODEL,
    type Timeframe,
} from '@y0ngha/siglens-core';
import { loadTechnicalPromptOptions } from '@/app/api/v1/technicalPromptOptions';
import { executeOverallAnalysis } from '@/entities/analysis/server/overallAnalysisRunner';
import { loadOverallPromptInputs } from '@/entities/analysis/server/overallPromptInputs';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';

const PRINCIPAL = {
    keyId: 'k1',
    keyName: 'n',
    keyPrefix: 'slk_abcdef',
    userId: 'user-7',
    tier: 'pro' as const,
};

/** 화면 심볼과 공급자 심볼이 다른 종목. */
const FMP_SYMBOLS: Readonly<Record<string, string>> = { VIX: '^VIX' };
const quoteSymbolOf = ([input]: { quoteSymbol?: string }[]) =>
    input?.quoteSymbol;

async function optionsOf(
    symbol: string,
    profile: MarketProfileId,
    timeframe: Timeframe
) {
    m.profile.mockResolvedValue(profile);
    const fmpSymbol = FMP_SYMBOLS[symbol];
    m.asset.mockResolvedValue({ symbol, fmpSymbol });
    m.positionBucket.mockClear();
    const standalone = await loadTechnicalPromptOptions({
        symbol,
        timeframe,
        locale: 'en',
        principal: PRINCIPAL,
        profile,
        fmpSymbol,
        krxTickTable: 'share',
        logTag: '[test]',
    });
    const history = await loadOverallPromptInputs({
        symbol,
        timeframe,
        session: sessionSpecFor(profile),
    });
    const standaloneHolding = m.positionBucket.mock.calls.map(quoteSymbolOf);
    m.positionBucket.mockClear();
    await executeOverallAnalysis({
        caller: { userId: PRINCIPAL.userId, tier: PRINCIPAL.tier },
        symbol,
        companyName: symbol,
        timeframe,
        modelId: DEEPSEEK_V4_1_FLASH_MODEL,
        locale: 'en',
        options: {
            priorAnalyses: history.overallPriorAnalyses,
            technicalPriorAnalyses: history.technicalPriorAnalyses,
            marketEvents: history.marketEvents,
            freshMarketEvents: history.freshMarketEvents,
        },
    });
    const overall = m.runOverall.mock.calls
        .map(([input]) => input)
        .find(input => input.symbol === symbol);
    if (overall === undefined) throw new Error(`no overall run for ${symbol}`);
    return {
        // 단독 경로는 `fmpSymbol`을 옵션이 아니라 `runAnalysis`의 인자로 넘긴다.
        standalone: {
            ...standalone,
            ...(fmpSymbol !== undefined && { fmpSymbol }),
        },
        overall,
        standaloneHolding,
        overallHolding: m.positionBucket.mock.calls.map(quoteSymbolOf),
    };
}

describe('종합 분석의 technical 축과 단독 기술적 분석의 옵션', () => {
    beforeEach(() => {
        m.runOverall.mockClear();
        m.findRecentForPrompt.mockImplementation(
            async ({ axis }: { axis?: string }) => [
                { trend: axis === 'overall' ? 'bearish' : 'bullish' },
            ]
        );
        m.positionBucket.mockResolvedValue('profit');
        m.marketContext.mockResolvedValue({ events: [] });
    });

    it.each([
        ['AAPL', 'us-equity', '1Day'],
        ['VIX', 'us-equity', '1Day'],
        ['005930.KS', 'kr-equity', '1Hour'],
        ['247540.KQ', 'kr-equity', '1Day'],
        ['BTCUSD', 'crypto', '1Day'],
    ] as const)('%s(%s, %s): 모든 필드가 같다', async (symbol, profile, tf) => {
        const { standalone, overall, standaloneHolding, overallHolding } =
            await optionsOf(symbol, profile, tf);
        const { technical, ...top } = overall;
        // core는 technical 축의 값을 먼저 쓰고, 그 타입에 없는 필드(통화, 호가표, 자산 종류 등)는 최상위에서 가져간다.
        const handed = Object.fromEntries(
            [
                ...new Set([
                    ...Object.keys(standalone),
                    ...Object.keys(technical),
                ]),
            ].map(key => [key, key in technical ? technical[key] : top[key]])
        );
        expect(handed).toEqual(standalone);
        expect(handed.fmpSymbol).toBe(FMP_SYMBOLS[symbol]);
        // 보유 버킷(`:pos=`)도 같은 시세로 정한다.
        expect(overallHolding).toEqual([FMP_SYMBOLS[symbol]]);
        expect(standaloneHolding).toEqual(overallHolding);
        // 비교가 헛돌지 않는다: 캐시 키에 접히는 값이 실제로 실려 있다.
        expect(handed).toMatchObject({
            priorAnalyses: [{ trend: 'bullish' }],
            positionBucket: 'profit',
            instrument: { kind: 'stock' },
        });
    });

    it('비교 지수는 시장마다 다르고 코인에는 없다', async () => {
        const benchmarkOf = async (symbol: string, profile: MarketProfileId) =>
            (await optionsOf(symbol, profile, '1Day')).overall.technical
                .benchmark;
        expect(await benchmarkOf('AAPL', 'us-equity')).toMatchObject({
            symbol: 'SPY',
        });
        expect(await benchmarkOf('005930.KS', 'kr-equity')).toMatchObject({
            symbol: 'KS11',
        });
        expect(await benchmarkOf('BTCUSD', 'crypto')).toBeUndefined();
    });
});
