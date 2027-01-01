/**
 * 종합 분석이 먼저 돌아도 차트 탭이 올바른 봉으로 만든 분석을 읽는지, core의 실제 `runOverallAnalysis`와 `runAnalysis`로 본다.
 * core의 technical 캐시 키에는 공급자 심볼이 없어서, 종합이 `^VIX` 대신 `VIX`의 봉을 읽으면 틀린 분석이 차트 탭의 캐시 자리에
 * 들어간다. 가짜는 공급자, 캐시, 모델 응답(HTTP)뿐이다. 옵션의 필드별 비교는 `overallTechnicalParity.test.ts`에 있다.
 */
vi.mock('server-only', () => ({}));

const m = vi.hoisted(() => ({
    cache: new Map<string, unknown>(),
    barsRead: [] as string[],
    getBars: vi.fn(),
}));
const fakeCache = vi.hoisted(() => ({
    get: async (key: string) => m.cache.get(key) ?? null,
    set: async (key: string, value: unknown) => {
        m.cache.set(key, value);
    },
    delete: async (key: string) => {
        m.cache.delete(key);
    },
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => {
    const actual =
        await importOriginal<typeof import('@y0ngha/siglens-core')>();
    return {
        ...actual,
        // 실행기는 캐시를 넘기지 않는다(운영은 core의 Redis). 그 자리에만 가짜를 끼운다.
        runOverallAnalysis: (
            options: Parameters<typeof actual.runOverallAnalysis>[0]
        ) =>
            actual.runOverallAnalysis({
                ...options,
                cache: fakeCache as CacheProvider,
            }),
    };
});
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: {} }),
}));
vi.mock('@/entities/analysis/analysisHistoryRepository', () => ({
    DrizzleAnalysisHistoryRepository: class {
        findRecentForPrompt = async () => [];
    },
}));
vi.mock('@/entities/news-article/marketEventsRepository', () => ({
    findPromptMarketEvents: async () => ({
        marketEvents: [],
        freshMarketEvents: [],
    }),
}));
vi.mock('@/entities/news-article/api', () => ({
    DrizzleNewsRepository: class {
        listBySymbol = async () => [];
    },
}));
vi.mock('@/entities/earnings-report/api', () => ({
    getNextEarningsReport: async () => null,
    listEarningsDates: async () => undefined,
    listEarningsDatesAfterRefresh: async () => undefined,
}));
vi.mock('@/entities/ticker/server/loadInstrumentProfile', () => ({
    loadInstrumentProfile: async () => undefined,
}));
vi.mock('@/entities/ticker/server/resolveKrxTickTable', () => ({
    resolveKrxTickTable: async () => 'share',
}));
vi.mock('@/entities/ticker/lib/resolveMarketProfile', () => ({
    resolveMarketProfile: async () => 'us-equity',
}));
vi.mock('@/entities/ticker/server/getAssetInfo', () => ({
    getAssetInfo: async () => ({
        symbol: 'VIX',
        name: 'CBOE Volatility Index',
        fmpSymbol: '^VIX',
    }),
}));
vi.mock('@/entities/portfolio/server/resolveHoldingPositionBucket', () => ({
    resolveHoldingPositionBucket: async () => undefined,
}));
vi.mock(
    '@/entities/market-expectations/api/resolveAnalysisMarketContext',
    () => ({ resolveAnalysisMarketContext: async () => undefined })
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
    // 모든 조회가 "없음"인 펀더멘털 공급자.
    getFundamentalDataProvider: () =>
        new Proxy(
            {},
            { get: (_, key) => (key === 'then' ? undefined : async () => null) }
        ),
}));
vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: () => ({
        getBars: m.getBars,
        getQuote: async () => null,
    }),
}));

import {
    DEEPSEEK_V4_1_FLASH_MODEL,
    runAnalysis,
    type Bar,
    type CacheProvider,
    type GetBarsOptions,
} from '@y0ngha/siglens-core';
import { loadTechnicalPromptOptions } from '@/app/api/v1/technicalPromptOptions';
import { executeOverallAnalysis } from '@/entities/analysis/server/overallAnalysisRunner';
import { loadOverallPromptInputs } from '@/entities/analysis/server/overallPromptInputs';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import { isRecord } from '@/shared/lib/isRecord';

const NOW = new Date('2026-12-30T22:00:00Z');
const DAY = 86_400;
const PRINCIPAL = {
    keyId: 'k1',
    keyName: 'n',
    keyPrefix: 'slk_abcdef',
    userId: 'user-7',
    tier: 'free' as const,
};

/** 심볼마다 가격대가 다른 일봉. */
const barsOf = (symbol: string): Bar[] =>
    Array.from({ length: 400 }, (_, i) => {
        const close =
            (symbol === '^VIX' ? 20 : 500) * (1 + Math.sin(i / 9) / 20);
        return {
            time: Date.parse('2026-12-30T00:00:00Z') / 1_000 - (399 - i) * DAY,
            open: close,
            high: close * 1.01,
            low: close * 0.99,
            close,
            volume: 1_000,
        };
    });

/** 응답 스키마를 가장 작은 값으로 채운다. */
function fill(schema: unknown): unknown {
    if (!isRecord(schema)) return 'x';
    if (Array.isArray(schema.enum)) return schema.enum[0];
    const union = schema.anyOf ?? schema.oneOf;
    if (Array.isArray(union)) return fill(union[0]);
    const type = Array.isArray(schema.type) ? schema.type[0] : schema.type;
    if (type === 'array') return [];
    if (type === 'number' || type === 'integer') return 1;
    if (type === 'boolean') return false;
    if (type === 'null') return null;
    if (isRecord(schema.properties))
        return Object.fromEntries(
            Object.entries(schema.properties).map(([key, value]) => [
                key,
                fill(value),
            ])
        );
    return 'x';
}

/** DeepSeek Responses 스트림: 요청이 준 스키마에 맞는 JSON 하나를 보내고 끝난다. */
async function fakeModel(_url: unknown, init?: RequestInit): Promise<Response> {
    const body: unknown = JSON.parse(String(init?.body));
    const text = isRecord(body) ? body.text : undefined;
    const format = isRecord(text) ? text.format : undefined;
    const answer = JSON.stringify(
        fill(isRecord(format) ? format.schema : undefined)
    );
    const events = [
        {
            type: 'response.output_text.delta',
            output_index: 0,
            content_index: 0,
            delta: answer,
        },
        { type: 'response.completed', response: {} },
    ];
    return new Response(
        events
            .map(e => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)
            .join(''),
        { headers: { 'content-type': 'text/event-stream' } }
    );
}

async function runOverall(): Promise<void> {
    const history = await loadOverallPromptInputs({
        symbol: 'VIX',
        timeframe: '1Day',
        session: sessionSpecFor('us-equity'),
    });
    await executeOverallAnalysis({
        caller: { userId: PRINCIPAL.userId, tier: PRINCIPAL.tier },
        symbol: 'VIX',
        companyName: 'CBOE Volatility Index',
        timeframe: '1Day',
        modelId: DEEPSEEK_V4_1_FLASH_MODEL,
        locale: 'ko',
        options: {
            priorAnalyses: history.overallPriorAnalyses,
            technicalPriorAnalyses: history.technicalPriorAnalyses,
            marketEvents: history.marketEvents,
            freshMarketEvents: history.freshMarketEvents,
        },
    });
}

async function runChartTab() {
    const options = await loadTechnicalPromptOptions({
        symbol: 'VIX',
        timeframe: '1Day',
        locale: 'ko',
        principal: PRINCIPAL,
        profile: 'us-equity',
        fmpSymbol: '^VIX',
        krxTickTable: 'share',
        logTag: '[test]',
    });
    return runAnalysis('VIX', 'CBOE Volatility Index', '1Day', false, '^VIX', {
        ...options,
        modelId: DEEPSEEK_V4_1_FLASH_MODEL,
        reasoning: false,
        cache: fakeCache as CacheProvider,
    });
}

const symbolsRead = (): string[] => [...new Set(m.barsRead)].toSorted();

describe('종합 분석이 만든 기술적 분석을 차트 탭이 재사용한다 (VIX → ^VIX)', () => {
    beforeEach(() => {
        m.cache.clear();
        m.barsRead = [];
        m.getBars.mockImplementation(async ({ symbol }: GetBarsOptions) => {
            m.barsRead = [...m.barsRead, symbol];
            return barsOf(symbol);
        });
        vi.stubEnv('DEEPSEEK_API_KEY', 'test-key');
        vi.stubGlobal('fetch', vi.fn(fakeModel));
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(NOW);
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        vi.spyOn(console, 'info').mockImplementation(() => undefined);
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('종합이 단독 분석과 같은 심볼의 봉을 읽고, 그 뒤의 차트 탭은 봉도 모델도 부르지 않는 캐시 적중이다', async () => {
        const alone = await runChartTab();
        expect(alone.status).toBe('done');
        const standaloneSymbols = symbolsRead();
        expect(standaloneSymbols).toContain('^VIX');

        m.cache.clear();
        m.barsRead = [];
        await runOverall();
        expect(symbolsRead()).toEqual(standaloneSymbols);
        expect(symbolsRead()).not.toContain('VIX');

        m.barsRead = [];
        vi.mocked(fetch).mockClear();
        const chartTab = await runChartTab();
        expect(chartTab.status).toBe('cached');
        expect(m.barsRead).toEqual([]);
        expect(fetch).not.toHaveBeenCalled();
    });
});
