const m = vi.hoisted(() => ({
    runAnalysis: vi.fn(),
    overall: vi.fn(),
    news: vi.fn(),
    options: vi.fn(),
    profile: vi.fn(async () => 'us-equity'),
    // 프로필마다 서로 다른 세션 sentinel — 시장별 `session` 전달을 구분해 단언한다.
    sessionSpecFor: vi.fn((profile: string) => ({ tag: `session:${profile}` })),
    assetInfo: vi.fn(async () => ({ name: 'Apple', fmpSymbol: 'AAPL' })),
    // Task S5 (prior-analysis-context) — history/events/positionBucket
    // wiring added to runFreshAnalysis's technical/overall cases.
    findRecentForPrompt: vi.fn(
        async (_input: { axis?: string }): Promise<unknown[]> => []
    ),
    findMarketEventsForPrompt: vi.fn(async (): Promise<unknown[]> => []),
    freshEvents: [{ headline: 'fresh' }],
    loadInstrument: vi.fn(async (): Promise<unknown> => undefined),
    // 회원 실패 폴백이 읽는 공개 스냅샷(기본: 없음).
    findBySymbol: vi.fn(async (..._a: unknown[]): Promise<unknown[]> => []),
    listEarningsDates: vi.fn(
        async (): Promise<readonly string[] | undefined> => undefined
    ),
    resolveHoldingPositionBucket: vi.fn(
        async (): Promise<string | undefined> => undefined
    ),
    // `sinceAnalysis`의 현재가와 일봉. 기본은 둘 다 없음이라 블록이 붙지 않는다.
    getQuote: vi.fn(async (_symbol: string): Promise<unknown> => null),
    getBars: vi.fn(async (): Promise<unknown> => ({
        bars: [],
        indicators: {},
    })),
    // 비교 계산은 `sinceEarlier.test.ts`가 검증한다. 여기서는 호출 배선과 결과 합성만 본다.
    loadSinceEarlier: vi.fn(
        async (_input: unknown): Promise<unknown> => undefined
    ),
}));
const chart = vi.hoisted(() => ({ load: vi.fn(), peekDrawings: vi.fn() }));
vi.mock('@/features/agent-tools/server/chartBlock', () => ({
    loadAnalysisChartBlock: chart.load,
    peekChartDrawings: chart.peekDrawings,
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<object>()),
    runAnalysis: m.runAnalysis,
}));
vi.mock('@/entities/analysis/actions/runOverallAnalysisAction', () => ({
    runOverallAnalysisAction: m.overall,
}));
vi.mock('@/entities/news-article/actions/submitNewsAnalysisAction', () => ({
    submitNewsAnalysisAction: m.news,
}));
vi.mock('@/entities/options-chain/actions/optionsActions', () => ({
    submitOptionsAnalysisAction: m.options,
}));
vi.mock('@/entities/ticker/lib/resolveMarketProfile', () => ({
    resolveMarketProfile: m.profile,
}));
vi.mock('@/entities/ticker/server/resolveKrxTickTable', () => ({
    resolveKrxTickTable: vi.fn().mockResolvedValue('share'),
}));
vi.mock('@/entities/ticker/server/getAssetInfo', () => ({
    getAssetInfo: m.assetInfo,
}));
vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: () => ({ getQuote: m.getQuote }),
}));
vi.mock('@/entities/bars/server/barsDataCache', () => ({
    getCachedBarsWithIndicators: m.getBars,
}));
vi.mock('@/shared/api/market/sessionSpecFor', () => ({
    sessionSpecFor: m.sessionSpecFor,
}));
vi.mock('@/shared/config/marketProfile/registry', () => ({
    getDescriptor: () => ({
        assetClass: 'equity',
        priceFormat: { currency: 'USD' },
    }),
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: {} }),
}));
vi.mock('@/entities/analysis/analysisHistoryRepository', () => ({
    DrizzleAnalysisHistoryRepository: vi.fn(function () {
        return { findRecentForPrompt: m.findRecentForPrompt };
    }),
}));
vi.mock('@/entities/seo-snapshot/api', () => ({
    DrizzleSeoSnapshotRepository: vi.fn(function () {
        return { findBySymbol: m.findBySymbol };
    }),
}));
vi.mock('@/entities/ticker/server/loadInstrumentProfile', () => ({
    loadInstrumentProfile: m.loadInstrument,
}));
vi.mock('@/entities/earnings-report/api', () => ({
    listEarningsDates: m.listEarningsDates,
}));
vi.mock('@/entities/news-article/marketEventsRepository', () => ({
    findPromptMarketEvents: async () => ({
        marketEvents: await m.findMarketEventsForPrompt(),
        freshMarketEvents: m.freshEvents,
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
vi.mock('@/features/agent-tools/server/tools/sinceEarlier', () => ({
    loadSinceEarlier: m.loadSinceEarlier,
}));
const marketContext = vi.hoisted(() => ({
    resolve: vi.fn(async (..._args: unknown[]) => undefined as unknown),
}));
vi.mock(
    '@/entities/market-expectations/api/resolveAnalysisMarketContext',
    () => ({ resolveAnalysisMarketContext: marketContext.resolve })
);
vi.mock('@/entities/portfolio/server/resolveHoldingPositionBucket', () => ({
    resolveHoldingPositionBucket: m.resolveHoldingPositionBucket,
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { marketEventsLookback } from '@/entities/news-article/lib/marketEventsLookback';
import { resolveKrxTickTable } from '@/entities/ticker/server/resolveKrxTickTable';
import type { ChartAnalysisSource } from '@/features/agent-tools/lib/chartBlock';
import {
    CACHED_ANALYSIS_MAX_CHARS,
    truncateToolResult,
} from '@/features/agent-tools/lib/truncate';
import {
    __resetFreshSemaphoreForTests,
    PUBLIC_FALLBACK_MAX_AGE_MS,
    runFreshAnalysisTool,
} from '@/features/agent-tools/server/freshAnalysis/runFreshAnalysis';
import { ANALYSIS_RESULT_NOTES } from '@/features/agent-tools/spec/resultNotes';
import { MS_PER_DAY } from '@/shared/config/time';
import {
    __activeStreamCount,
    __resetActiveStreamsForTests,
} from '@/shared/lib/sse/activeStreams';

const ctx = {
    userId: 'u',
    tier: 'member' as const,
    locale: 'ko' as const,
    signal: new AbortController().signal,
};
const ensureSymbolData = vi.fn(async (): Promise<void> => {});
const rt = {
    analysisModel: 'deepseek-v4.1-flash' as const,
    ensureSymbolData,
};

/**
 * Minimal-but-valid technical fixture for tests that don't care about the
 * payload shape (semaphore/busy plumbing) — kept tiny on purpose.
 */
const TECHNICAL_FIXTURE = {
    summary: 's',
    trend: 'bullish',
    riskLevel: 'medium',
    keyLevels: {},
    priceTargets: {},
};

/**
 * A realistic-size technical `AnalysisResponse`: 12 indicator results (this
 * repo ships 14 indicator skills — 6 is the documented conservative case,
 * 12 pushes well past it), 4 pattern summaries, plus a long Korean summary
 * — the shape a real analysis produces, not the `{summary:'s'}` toy fixture
 * that let the untrimmed-payload bug through review undetected.
 */
const REALISTIC_TECHNICAL_RESULT = {
    summary:
        '이 종목은 최근 거래일 기준으로 강한 상승 모멘텀을 보이고 있습니다. '.repeat(
            40
        ),
    trend: 'bullish',
    riskLevel: 'medium',
    keyLevels: {
        support: [100, 95, 90],
        resistance: [110, 115, 120],
    },
    priceTargets: { bullish: 130, bearish: 85 },
    actionRecommendation: {
        positionAnalysis: '현재가는 저항선 부근에 위치합니다.',
        entry: '110~112 구간 분할 매수',
        exit: '120 익절, 95 손절',
        riskReward: '1:2.3',
    },
    indicatorResults: Array.from({ length: 12 }, (_, i) => ({
        skill: `indicator-${i}`,
        signal: `signal-${i}`,
        interpretation:
            `지표 ${i}는 매수 신호를 나타내고 있으며 추가 상승 여력이 있습니다. `.repeat(
                3
            ),
    })),
    patternSummaries: Array.from({ length: 4 }, (_, i) => ({
        id: `pattern-${i}`,
        patternName: `pattern-${i}`,
        skillName: `skill-${i}`,
        detected: true,
        trend: 'bullish',
        summary: `패턴 ${i}는 상승 반전 신호를 시사합니다. `.repeat(3),
        confidenceWeight: 0.8 - i * 0.1,
    })),
    strategyResults: Array.from({ length: 3 }, (_, i) => ({
        id: `strategy-${i}`,
        strategyName: `strategy-${i}`,
        trend: 'bullish',
        summary: `전략 ${i}는 매수 우위를 나타냅니다. `.repeat(3),
        confidenceWeight: 0.7 - i * 0.1,
    })),
    candlePatterns: Array.from({ length: 3 }, (_, i) => ({
        id: `candle-${i}`,
        patternName: `candle-${i}`,
        detected: true,
        trend: 'bullish',
        summary: `캔들 패턴 ${i}가 감지되었습니다. `.repeat(3),
    })),
    trendlines: Array.from({ length: 2 }, (_, i) => ({ slope: i })),
};

/**
 * A realistic-size `OverallAnalysisResponse`: every axis carries several
 * multi-sentence Korean bullets plus a long integrated conclusion — unlike
 * the technical case, `get_cached_analysis`'s 8-field shape IS essentially
 * the whole response (there's no big array to drop), so this is the case
 * that actually needs `fitProse`'s trimming, not just the projection.
 */
const REALISTIC_OVERALL_RESULT = {
    headlineKo: 'AAPL은 강세 흐름을 지속하고 있습니다.',
    technicalBulletsKo: Array.from({ length: 6 }, (_, i) =>
        `기술적 분석 요점 ${i}: 이동평균선이 상승 배열을 유지합니다. `.repeat(3)
    ),
    fundamentalBulletsKo: Array.from({ length: 6 }, (_, i) =>
        `펀더멘털 요점 ${i}: 매출 성장률이 예상치를 상회합니다. `.repeat(3)
    ),
    newsBulletsKo: Array.from({ length: 6 }, (_, i) =>
        `뉴스 요점 ${i}: 최근 실적 발표가 긍정적으로 반영되었습니다. `.repeat(3)
    ),
    optionsBulletsKo: Array.from({ length: 6 }, (_, i) =>
        `옵션 요점 ${i}: 풋콜 비율이 낙관적인 심리를 시사합니다. `.repeat(3)
    ),
    financialsBulletsKo: Array.from({ length: 4 }, (_, i) =>
        `재무 요점 ${i}: 영업이익률이 개선되고 있습니다. `.repeat(3)
    ),
    investorFlowsBulletsKo: Array.from({ length: 120 }, (_, i) =>
        `수급 요점 ${i}: 기관 보유 기관 수가 직전 분기 대비 늘었습니다. `.repeat(
            3
        )
    ),
    integratedConclusionKo:
        '종합적으로 이 종목은 4개 축 모두에서 긍정적인 신호를 보이고 있으며, 단기 조정 이후 재상승이 예상됩니다. '.repeat(
            30
        ),
    scenarios: [
        { case: 'bullish', target: 130 },
        { case: 'bearish', target: 90 },
    ],
    riskFactorsKo: Array.from({ length: 5 }, (_, i) =>
        `리스크 요인 ${i}: 금리 인상 가능성이 부담 요인입니다. `.repeat(3)
    ),
};

/**
 * A realistic-size `OptionsAnalysisResponse`: 18 expirations (a weekly-heavy
 * ticker like PLTR/NVDA requesting `'all'` expirations, per the review
 * finding) each with ~250-char Korean commentary, plus 15 signals — more
 * than core's normalizer caps anywhere, which is exactly the gap this
 * fixture exists to catch.
 */
const REALISTIC_OPTIONS_RESULT = {
    summary:
        '전반적으로 콜 포지셔닝이 우세하며 단기 변동성이 확대되고 있습니다.',
    perExpiration: Array.from({ length: 18 }, (_, i) => ({
        expirationDate: `2026-0${(i % 9) + 1}-1${i % 9}`,
        commentary:
            `이 만기의 풋콜 비율은 낙관적인 포지셔닝을 시사하며, 최대 미결제약정 스트라이크는 현재가 부근에 형성되어 저항선 역할을 할 가능성이 있으며, 대형 기관 투자자들의 헤지 수요가 동시에 관찰되고 있습니다. 만기 ${i}. `.repeat(
                // Raised 5 → 8 (2026-09-14, CACHED_ANALYSIS_MAX_CHARS
                // 12,000 → 16,000): the old repeat count no longer forces
                // an overflow at the larger ceiling, which let all 18
                // expirations through unfitted instead of exercising the
                // "drop trailing whole" path this fixture exists to catch.
                8
            ),
        tone: 'bullish' as const,
    })),
    signals: Array.from({ length: 15 }, (_, i) => ({
        kind: 'bullish' as const,
        message: `콜 매수세가 강하게 유입되고 있습니다 (${i}).`,
    })),
    analyzedAt: '2026-09-12T00:00:00.000Z',
};

describe('runFreshAnalysisTool', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        m.profile.mockResolvedValue('us-equity');
        m.assetInfo.mockResolvedValue({ name: 'Apple', fmpSymbol: 'AAPL' });
        m.findBySymbol.mockResolvedValue([]);
        m.findRecentForPrompt.mockResolvedValue([]);
        marketContext.resolve.mockResolvedValue(undefined);
        __resetFreshSemaphoreForTests();
        __resetActiveStreamsForTests();
    });

    const captureLoad = () => {
        const loaded: {
            input?: { loadAnalysis: () => Promise<ChartAnalysisSource> };
        } = {};
        chart.load.mockImplementation(
            (input: { loadAnalysis: () => Promise<ChartAnalysisSource> }) => {
                loaded.input = input;
                return Promise.resolve(null);
            }
        );
        return loaded;
    };

    it('technical: 끝난 분석이면 차트 블록을 낸다', async () => {
        const pending = Promise.resolve(null);
        chart.load.mockReturnValue(pending);
        m.runAnalysis.mockResolvedValue({
            status: 'done',
            result: { summary: 's', chartOverlays: [] },
        });
        const emitChart = vi.fn();
        await runFreshAnalysisTool({ symbol: 'AAPL', kind: 'technical' }, ctx, {
            ...rt,
            emitChart,
        });
        expect(chart.load).toHaveBeenCalledWith(
            expect.objectContaining({
                symbol: 'AAPL',
                timeframe: '1Day',
                fmpSymbol: 'AAPL',
            })
        );
        expect(emitChart).toHaveBeenCalledWith(pending);
    });

    it('technical: 새로 생성했으면 core의 필터 전 결과로 작도를 그리고 캐시를 다시 읽지 않는다', async () => {
        const loaded = captureLoad();
        const full = { summary: 's', chartOverlays: [{ id: 'o1' }] };
        m.runAnalysis.mockResolvedValue({
            status: 'done',
            result: { summary: 's', chartOverlays: [] },
            unfilteredResult: full,
        });
        await runFreshAnalysisTool({ symbol: 'AAPL', kind: 'technical' }, ctx, {
            ...rt,
            emitChart: vi.fn(),
        });
        await expect(loaded.input?.loadAnalysis()).resolves.toBe(full);
        expect(chart.peekDrawings).not.toHaveBeenCalled();
    });

    it('technical: 캐시 적중이면 같은 키로 작도를 다시 꺼내고, 받은 분석을 폴백으로 넘긴다', async () => {
        const loaded = captureLoad();
        const result = { summary: 's', chartOverlays: [] };
        const full = { ...result, chartOverlays: [{ id: 'o1' }] };
        chart.peekDrawings.mockResolvedValueOnce(full);
        m.resolveHoldingPositionBucket.mockResolvedValueOnce('profit');
        m.runAnalysis.mockResolvedValue({ status: 'cached', result });
        await runFreshAnalysisTool({ symbol: 'AAPL', kind: 'technical' }, ctx, {
            ...rt,
            emitChart: vi.fn(),
        });
        await expect(loaded.input?.loadAnalysis()).resolves.toBe(full);
        expect(chart.peekDrawings).toHaveBeenCalledWith(
            {
                symbol: 'AAPL',
                timeframe: '1Day',
                modelId: rt.analysisModel,
                reasoning: false,
                tier: ctx.tier,
                positionBucket: 'profit',
                locale: ctx.locale,
                benchmarkSymbol: 'SPY',
            },
            result
        );
    });

    it('technical: 펀드는 runAnalysis에 넘긴 종류와 같은 종류로 작도를 다시 꺼낸다', async () => {
        const loaded = captureLoad();
        const instrument = { kind: 'leveraged_etf', leverage: 3 };
        m.loadInstrument.mockResolvedValueOnce(instrument);
        vi.mocked(resolveKrxTickTable).mockResolvedValueOnce('etp');
        m.runAnalysis.mockResolvedValue({
            status: 'cached',
            result: { summary: 's', chartOverlays: [] },
        });
        await runFreshAnalysisTool(
            { symbol: '122630.KS', kind: 'technical' },
            ctx,
            {
                ...rt,
                emitChart: vi.fn(),
            }
        );
        await loaded.input?.loadAnalysis();

        expect(m.loadInstrument).toHaveBeenCalledWith('122630.KS', 'etp');
        const options = m.runAnalysis.mock.calls.find(
            ([symbol]) => symbol === '122630.KS'
        )?.[5];
        expect(options.instrument).toBe(instrument);
        expect(chart.peekDrawings).toHaveBeenCalledWith(
            expect.objectContaining({
                symbol: '122630.KS',
                instrumentKind: options.instrument.kind,
            }),
            expect.anything()
        );
    });

    it('technical: 실패한 분석은 차트 블록을 내지 않는다', async () => {
        m.runAnalysis.mockResolvedValue({ status: 'error', error: 'x' });
        const emitChart = vi.fn();
        await runFreshAnalysisTool({ symbol: 'AAPL', kind: 'technical' }, ctx, {
            ...rt,
            emitChart,
        });
        expect(emitChart).not.toHaveBeenCalled();
    });

    it('technical: core runAnalysis(모델·tier·locale, signal 없음), 슬롯 해제', async () => {
        m.runAnalysis.mockResolvedValue({
            status: 'done',
            result: { summary: 's', trend: 'bullish' },
        });
        const r = await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            ctx,
            rt
        );
        expect(r).toMatchObject({
            found: true,
            source: 'fresh',
            tab: 'technical',
            analysis: { summary: 's' },
        });
        const [symbol, companyName, timeframe, force, fmpSymbol, options] =
            m.runAnalysis.mock.calls[0]!;
        expect([symbol, companyName, timeframe, force, fmpSymbol]).toEqual([
            'AAPL',
            'Apple',
            '1Day',
            false,
            'AAPL',
        ]);
        expect(options).toMatchObject({
            modelId: 'deepseek-v4.1-flash',
            tierContext: { userId: 'u', tier: 'member' },
            locale: 'ko',
            reasoning: false,
            providerFallback: true,
        });
        expect(options.signal).toBeUndefined();
        expect(__activeStreamCount()).toBe(0);
    });

    /**
     * Task S5 (prior-analysis-context) — a fresh analysis triggered from
     * chat must write the SAME cache key the site's SSE route and
     * `get_cached_analysis` read/write: same history/events/positionBucket.
     */
    it('technical: history·이벤트·positionBucket을 조회해 runAnalysis에 넘긴다', async () => {
        m.runAnalysis.mockResolvedValue({
            status: 'done',
            result: { summary: 's', trend: 'bullish' },
        });
        const history = [
            { generatedAt: new Date('2026-08-01'), trend: 'bullish' },
        ];
        const events = [
            { publishedAt: new Date('2026-08-01'), impact: 'high' },
        ];
        m.findRecentForPrompt.mockResolvedValue(history as never);
        m.findMarketEventsForPrompt.mockResolvedValue(events as never);
        m.resolveHoldingPositionBucket.mockResolvedValue('above_avg_10_25');

        await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            ctx,
            rt
        );

        expect(m.findRecentForPrompt).toHaveBeenCalledWith({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            session: { tag: 'session:us-equity' },
        });
        const [, , , , , options] = m.runAnalysis.mock.calls[0]!;
        expect(options).toMatchObject({
            priorAnalyses: history,
            marketEvents: events,
            freshMarketEvents: m.freshEvents,
            positionBucket: 'above_avg_10_25',
            // writer가 쓰는 비교 지수 — peek 쪽(`get_cached_analysis`)이 같은 심볼을 넘겨야 core 캐시 키가 맞는다.
            benchmark: { symbol: 'SPY', label: 'S&P 500 (SPY)' },
        });
    });

    it('technical: 시장 기대 맥락이 있으면 runAnalysis 옵션으로 넘기고 없으면 싣지 않는다', async () => {
        m.runAnalysis.mockResolvedValue({
            status: 'done',
            result: { summary: 's', trend: 'bullish' },
        });
        await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            ctx,
            rt
        );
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
        marketContext.resolve.mockResolvedValue(context);
        await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            ctx,
            rt
        );

        const options = m.runAnalysis.mock.calls.map(call => call[5]);
        expect(options).toHaveLength(2);
        expect(options[0]).not.toHaveProperty('marketContext');
        expect(options[1]).toMatchObject({ marketContext: context });
        expect(marketContext.resolve).toHaveBeenCalledWith({
            assetClass: 'equity',
            symbol: 'AAPL',
        });
    });

    it('technical: 이 회사의 실적 발표일을 조회해 runAnalysis 옵션 earningsDates로 넘긴다', async () => {
        m.runAnalysis.mockResolvedValue({
            status: 'done',
            result: { summary: 's', trend: 'bullish' },
        });
        const dates = ['2026-07-30', '2026-10-29'];
        m.listEarningsDates.mockResolvedValue(dates);

        await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            ctx,
            rt
        );

        expect(m.listEarningsDates).toHaveBeenCalledWith('AAPL', {});
        const [, , , , , options] = m.runAnalysis.mock.calls[0]!;
        expect(options).toMatchObject({ earningsDates: dates });
    });

    it('technical: 실적 발표일을 못 구해도(undefined) 분석은 진행되고 earningsDates는 비어 있다', async () => {
        m.runAnalysis.mockResolvedValue({
            status: 'done',
            result: { summary: 's', trend: 'bullish' },
        });
        m.listEarningsDates.mockResolvedValue(undefined);

        await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            ctx,
            rt
        );

        const [, , , , , options] = m.runAnalysis.mock.calls[0]!;
        expect(options.earningsDates).toBeUndefined();
    });

    /**
     * core는 `session`이 없으면 모든 시장에 KST 05:00 만료를 쓴다 — 챗이 방금
     * 만든 KR·크립토 분석 캐시가 직전 세션 가격을 들고 있게 된다. 호출은 심볼로 고른다.
     */
    it.each([
        ['us-equity', 'AAPL'],
        ['kr-equity', '005930.KS'],
        ['crypto', 'BTCUSD'],
    ] as const)(
        'technical: %s → 해당 프로필의 세션을 runAnalysis 옵션 session으로 넘긴다',
        async (profile, symbol) => {
            m.profile.mockResolvedValue(profile);
            m.runAnalysis.mockResolvedValue({
                status: 'done',
                result: { summary: 's', trend: 'bullish' },
            });

            await runFreshAnalysisTool({ symbol, kind: 'technical' }, ctx, rt);

            const call = m.runAnalysis.mock.calls.find(c => c[0] === symbol);
            expect(call).toBeDefined();
            expect(call![5]).toMatchObject({
                session: { tag: `session:${profile}` },
            });
            // 이벤트 창도 같은 세션 — 1Day 창이 core 만료 경계와 맞아야 사이트와 같은 키다.
            expect(vi.mocked(marketEventsLookback)).toHaveBeenCalledWith(
                '1Day',
                {
                    tag: `session:${profile}`,
                }
            );
            // 이력 쿼리도 같은 세션 — `generatedBeforeMs`가 core 캐시 키 경계와 맞는다.
            expect(m.findRecentForPrompt).toHaveBeenCalledWith(
                expect.objectContaining({
                    symbol,
                    session: { tag: `session:${profile}` },
                })
            );
        }
    );

    it('overall: kr-equity면 이벤트 창을 KR 세션으로 계산한다(technical 축 키 일치)', async () => {
        m.profile.mockResolvedValue('kr-equity');
        m.overall.mockResolvedValue({
            status: 'done',
            result: { headlineKo: 'h' },
        });

        await runFreshAnalysisTool(
            { symbol: '005930.KS', kind: 'overall' },
            ctx,
            rt
        );

        expect(vi.mocked(marketEventsLookback)).toHaveBeenCalledWith('1Day', {
            tag: 'session:kr-equity',
        });
        // 두 축 이력 쿼리 모두 `technical.session`과 같은 KR 세션으로 경계를 잡는다.
        expect(m.findRecentForPrompt).toHaveBeenCalledWith({
            symbol: '005930.KS',
            timeframe: '1Day',
            tab: 'technical',
            session: { tag: 'session:kr-equity' },
        });
        expect(m.findRecentForPrompt).toHaveBeenCalledWith({
            symbol: '005930.KS',
            timeframe: '1Day',
            tab: 'technical',
            axis: 'overall',
            session: { tag: 'session:kr-equity' },
        });
    });

    it('technical: 게스트는 positionBucket 조회 자체를 건너뛴다', async () => {
        m.runAnalysis.mockResolvedValue({
            status: 'done',
            result: { summary: 's', trend: 'bullish' },
        });

        await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            { ...ctx, userId: 'guest:abc' },
            rt
        );

        expect(m.resolveHoldingPositionBucket).not.toHaveBeenCalled();
        const [, , , , , options] = m.runAnalysis.mock.calls[0]!;
        expect(options).toMatchObject({ positionBucket: undefined });
    });

    it('overall: technical 축과 overall 자신의 priorAnalyses를 axis가 다른 별도 호출로 읽는다', async () => {
        m.overall.mockResolvedValue({
            status: 'done',
            result: { headlineKo: 'h' },
        });
        const technicalHistory = [
            { generatedAt: new Date('2026-08-01'), trend: 'bullish' },
        ];
        const overallHistory = [
            { generatedAt: new Date('2026-07-01'), trend: 'bearish' },
        ];
        m.findRecentForPrompt.mockImplementation((input: { axis?: string }) =>
            Promise.resolve(
                input.axis === 'overall' ? overallHistory : technicalHistory
            )
        );

        await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'overall' },
            ctx,
            rt
        );

        expect(m.findRecentForPrompt).toHaveBeenCalledWith({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            session: { tag: 'session:us-equity' },
        });
        expect(m.findRecentForPrompt).toHaveBeenCalledWith({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            axis: 'overall',
            session: { tag: 'session:us-equity' },
        });
        expect(m.overall).toHaveBeenCalledWith(
            'AAPL',
            'Apple',
            '1Day',
            'deepseek-v4.1-flash',
            'ko',
            expect.objectContaining({
                priorAnalyses: overallHistory,
                technicalPriorAnalyses: technicalHistory,
            })
        );
    });

    it('overall/news/options 분기', async () => {
        m.overall.mockResolvedValue({
            status: 'cached',
            result: { headlineKo: 'h' },
        });
        m.news.mockResolvedValue({ status: 'done', result: { summary: 'n' } });
        // Real `SubmitOptionsAnalysisNoChainsError` shape (core's
        // `application/options/types.ts`): `code` sits at the TOP level,
        // not nested under `error` (which is a plain string here, not an
        // object) — a fictional `{error:{code:...}}` shape would pass a
        // test but never occur in production.
        m.options.mockResolvedValue({
            status: 'no_chains_error',
            code: 'no_options_chains',
            error: 'No options chains available for this expiration filter.',
        });
        expect(
            await runFreshAnalysisTool(
                { symbol: 'AAPL', kind: 'overall' },
                ctx,
                rt
            )
        ).toMatchObject({ found: true, analysis: { headline: 'h' } });
        expect(
            await runFreshAnalysisTool(
                { symbol: 'AAPL', kind: 'news' },
                ctx,
                rt
            )
        ).toMatchObject({ found: true });
        expect(
            await runFreshAnalysisTool(
                { symbol: 'AAPL', kind: 'options' },
                ctx,
                rt
            )
        ).toEqual({ error: 'analysis_failed', code: 'no_options_chains' });
    });

    it('usage_limit_exceeded는 top-level code로 표면화된다(error.code 아님)', async () => {
        // Real `SubmitOptionsAnalysisLimitError` shape: `code` is top-level
        // AND `error` is an object that also carries a (different) `code`
        // — regression guard for picking the wrong one.
        m.options.mockResolvedValue({
            status: 'limit_error',
            code: 'usage_limit_exceeded',
            error: {
                code: 'usage_limit_exceeded',
                message: 'daily limit',
                feature: 'analysisPerDay',
                tier: 'member',
            },
        });
        expect(
            await runFreshAnalysisTool(
                { symbol: 'AAPL', kind: 'options' },
                ctx,
                rt
            )
        ).toEqual({ error: 'analysis_failed', code: 'usage_limit_exceeded' });
    });

    it('top-level code가 없으면 error.code로 폴백한다(technical의 usage-limit 변형)', async () => {
        // Real `SubmitAnalysisErrorResult` shape: `{status:'error', error: AnalysisLimitError}`
        // has NO top-level `code` — only `error.code`. Distinguishes
        // `errorObjectCode` from the `outcome.code` fallback.
        m.runAnalysis.mockResolvedValue({
            status: 'error',
            error: {
                code: 'usage_limit_exceeded',
                message: 'daily limit',
                feature: 'analysisPerDay',
                tier: 'member',
            },
        });
        expect(
            await runFreshAnalysisTool(
                { symbol: 'AAPL', kind: 'technical' },
                ctx,
                rt
            )
        ).toEqual({ error: 'analysis_failed', code: 'usage_limit_exceeded' });
    });

    it('인스턴스당 동시 실행 상한(10) 초과 → busy, core는 호출되지 않는다', async () => {
        // Deferreds (not `new Promise(() => {})`) so the in-flight calls are
        // resolved and awaited before the test ends — an unsettled promise
        // here would leak a semaphore/`activeStreams` slot into whichever
        // test runs next.
        const CAP = 10; // MAX_CONCURRENT_FRESH in runFreshAnalysis.ts
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const deferreds: {
            resolve: (v: unknown) => void;
        }[] = [];
        m.runAnalysis.mockImplementation(
            () =>
                new Promise(resolve => {
                    deferreds.push({ resolve });
                })
        );
        const inFlight = Array.from({ length: CAP }, (_, i) =>
            runFreshAnalysisTool(
                { symbol: `S${i}`, kind: 'technical' },
                ctx,
                rt
            )
        );
        // Let every call reach `runAnalysis` (past its `Promise.all`
        // profile/asset lookups) before asserting the next one is rejected.
        await vi.waitFor(() => expect(deferreds).toHaveLength(CAP));
        expect(
            await runFreshAnalysisTool(
                { symbol: 'OVER', kind: 'technical' },
                ctx,
                rt
            )
        ).toEqual({ error: 'busy', retryAfterSeconds: 60 });
        expect(warn).toHaveBeenCalledWith(
            '[agent] busy',
            expect.objectContaining({
                reason: 'fresh_analysis_slots',
                cap: CAP,
            })
        );
        expect(m.runAnalysis).toHaveBeenCalledTimes(CAP);
        for (const d of deferreds)
            d.resolve({ status: 'done', result: TECHNICAL_FIXTURE });
        await Promise.all(inFlight);
        expect(__activeStreamCount()).toBe(0);
        warn.mockRestore();
    });

    it('심볼 형태가 아니면 슬롯을 잡지 않고 invalid_args', async () => {
        const result = await runFreshAnalysisTool(
            { symbol: '../etc', kind: 'technical' },
            ctx,
            rt
        );
        expect(result).toMatchObject({ error: 'invalid_args' });
        expect(m.runAnalysis).not.toHaveBeenCalled();
        expect(__activeStreamCount()).toBe(0);
    });

    it('알 수 없는 kind면 슬롯을 잡지 않고 invalid_args', async () => {
        const result = await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'nope' },
            ctx,
            rt
        );
        expect(result).toMatchObject({ error: 'invalid_args' });
        expect(m.profile).not.toHaveBeenCalled();
        expect(__activeStreamCount()).toBe(0);
    });

    it('core가 throw해도 슬롯은 해제된다', async () => {
        m.runAnalysis.mockRejectedValue(new Error('provider 5xx'));
        await expect(
            runFreshAnalysisTool({ symbol: 'AAPL', kind: 'technical' }, ctx, rt)
        ).rejects.toThrow('provider 5xx');
        expect(__activeStreamCount()).toBe(0);
    });

    it('getAssetInfo가 throw해도 심볼을 회사명으로, fmpSymbol 없이 진행된다 (Promise.all이 통째로 reject하지 않는다)', async () => {
        m.assetInfo.mockRejectedValue(new Error('db down'));
        m.runAnalysis.mockResolvedValue({
            status: 'done',
            result: TECHNICAL_FIXTURE,
        });
        const result = await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            ctx,
            rt
        );
        expect(result).toMatchObject({ found: true });
        const [symbol, companyName, , , fmpSymbol] =
            m.runAnalysis.mock.calls[0]!;
        expect(symbol).toBe('AAPL');
        expect(companyName).toBe('AAPL');
        expect(fmpSymbol).toBeUndefined();
        expect(__activeStreamCount()).toBe(0);
    });

    it('technical: 현실적인 크기의 결과도 절단 없이 핵심 필드가 살아남는다', async () => {
        m.runAnalysis.mockResolvedValue({
            status: 'done',
            result: REALISTIC_TECHNICAL_RESULT,
        });
        const r = (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            ctx,
            rt
        )) as { analysis: Record<string, unknown> };

        expect(
            truncateToolResult(r, CACHED_ANALYSIS_MAX_CHARS)
        ).not.toMatchObject({ truncated: true });
        expect(JSON.stringify(r).length).toBeLessThanOrEqual(
            CACHED_ANALYSIS_MAX_CHARS
        );
        expect(r.analysis.trend).toBe('bullish');
        expect(r.analysis.riskLevel).toBe('medium');
        expect(r.analysis.keyLevels).toEqual(
            REALISTIC_TECHNICAL_RESULT.keyLevels
        );
        expect(r.analysis.priceTargets).toEqual(
            REALISTIC_TECHNICAL_RESULT.priceTargets
        );
        expect(r.analysis.actionRecommendation).toEqual(
            REALISTIC_TECHNICAL_RESULT.actionRecommendation
        );
        expect(typeof r.analysis.summary).toBe('string');
        expect((r.analysis.summary as string).length).toBeGreaterThan(0);
        // The bulk offender must never reach the tool result.
        expect(r.analysis).not.toHaveProperty('indicatorResults');
        expect(r.analysis).not.toHaveProperty('patternSummaries');
        expect(r.analysis).not.toHaveProperty('trendlines');
        // Patterns/strategies/candle patterns survive the projection so the
        // model can answer "is there a head-and-shoulders?" without the
        // prose summary having to mention it.
        const patterns = r.analysis.patterns as { name: string }[];
        expect(patterns.length).toBe(
            REALISTIC_TECHNICAL_RESULT.patternSummaries.length
        );
        expect(patterns[0]!.name).toBe(
            REALISTIC_TECHNICAL_RESULT.patternSummaries[0]!.patternName
        );
        const strategies = r.analysis.strategies as { name: string }[];
        expect(strategies.length).toBe(
            REALISTIC_TECHNICAL_RESULT.strategyResults.length
        );
        const candlePatterns = r.analysis.candlePatterns as {
            name: string;
        }[];
        expect(candlePatterns.length).toBe(
            REALISTIC_TECHNICAL_RESULT.candlePatterns.length
        );
    });

    it('overall: 현실적인 크기의 결과도 절단 없이 핵심 필드가 살아남는다', async () => {
        m.overall.mockResolvedValue({
            status: 'done',
            result: REALISTIC_OVERALL_RESULT,
        });
        const r = (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'overall' },
            ctx,
            rt
        )) as { analysis: Record<string, unknown> };

        expect(
            truncateToolResult(r, CACHED_ANALYSIS_MAX_CHARS)
        ).not.toMatchObject({ truncated: true });
        expect(JSON.stringify(r).length).toBeLessThanOrEqual(
            CACHED_ANALYSIS_MAX_CHARS
        );
        expect(r.analysis.headline).toBe(REALISTIC_OVERALL_RESULT.headlineKo);
        expect(r.analysis.scenarios).toEqual(
            REALISTIC_OVERALL_RESULT.scenarios
        );
        expect(typeof r.analysis.conclusion).toBe('string');
        expect((r.analysis.conclusion as string).length).toBeGreaterThan(0);
        const keptTechnical = r.analysis.technical as string[];
        expect(keptTechnical.length).toBeGreaterThan(0);
        // Regression guard for the "drop trailing whole" rule: swapping it
        // for a mid-string `slice` would leave every kept bullet green on
        // the length/truncation assertions above but produce a bullet that
        // doesn't byte-match anything in the original array.
        expect(
            keptTechnical.every(b =>
                REALISTIC_OVERALL_RESULT.technicalBulletsKo.includes(b)
            )
        ).toBe(true);
        // 수급 요약도 맞춤 대상이다 — 20개 전부는 예산에 안 들어가 뒤쪽이 통째로 덜어지고(등록이 빠지면 20개가 그대로 남는다),
        // 결론·리스크는 살아남는다.
        const keptFlows = r.analysis.investorFlows as string[];
        expect(keptFlows.length).toBeGreaterThan(0);
        expect(keptFlows.length).toBeLessThan(
            REALISTIC_OVERALL_RESULT.investorFlowsBulletsKo.length
        );
        expect(keptFlows).toEqual(
            REALISTIC_OVERALL_RESULT.investorFlowsBulletsKo.slice(
                0,
                keptFlows.length
            )
        );
        expect((r.analysis.risks as string[]).length).toBeGreaterThan(0);
        expect(r.analysis.financials).toEqual(
            expect.arrayContaining([
                REALISTIC_OVERALL_RESULT.financialsBulletsKo[0],
            ])
        );
    });

    it('overall: 수급 요약이 없는 결과(수급 미반영)는 investorFlows를 빈 배열로 준다', async () => {
        const { investorFlowsBulletsKo: _omit, ...withoutFlows } =
            REALISTIC_OVERALL_RESULT;
        m.overall.mockResolvedValue({ status: 'done', result: withoutFlows });
        const r = (await runFreshAnalysisTool(
            { symbol: 'BTCUSD', kind: 'overall' },
            ctx,
            rt
        )) as { analysis: Record<string, unknown> };
        expect(r.analysis.investorFlows).toEqual([]);
    });

    it('options: 현실적인 크기의 결과(18개 만기)도 절단 없이 앞쪽 만기가 살아남는다', async () => {
        m.options.mockResolvedValue({
            status: 'done',
            result: REALISTIC_OPTIONS_RESULT,
        });
        const r = (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'options' },
            ctx,
            rt
        )) as {
            analysis: {
                summary: string;
                signals: unknown[];
                perExpiration: { expirationDate: string; commentary: string }[];
            };
        };

        expect(
            truncateToolResult(r, CACHED_ANALYSIS_MAX_CHARS)
        ).not.toMatchObject({ truncated: true });
        expect(JSON.stringify(r).length).toBeLessThanOrEqual(
            CACHED_ANALYSIS_MAX_CHARS
        );
        expect(r.analysis.signals.length).toBeLessThanOrEqual(10);
        expect(r.analysis.perExpiration.length).toBeGreaterThan(0);
        expect(r.analysis.perExpiration.length).toBeLessThan(
            REALISTIC_OPTIONS_RESULT.perExpiration.length
        );
        // Earliest expirations survive (kept in original order, trailing
        // ones dropped), and every kept entry is byte-identical to an
        // original — never a mid-`commentary` cut.
        expect(r.analysis.perExpiration[0]!.expirationDate).toBe(
            REALISTIC_OPTIONS_RESULT.perExpiration[0]!.expirationDate
        );
        expect(
            r.analysis.perExpiration.every(entry =>
                REALISTIC_OPTIONS_RESULT.perExpiration.some(
                    original =>
                        original.expirationDate === entry.expirationDate &&
                        original.commentary === entry.commentary
                )
            )
        ).toBe(true);
    });
});

describe('run_fresh_analysis 수급 게이트', () => {
    beforeEach(() => {
        ensureSymbolData.mockClear();
    });

    /**
     * 기준은 "수급을 돌리면 **이번 호출의 답**이 달라지는가"다.
     *
     * news·overall 축만 DB의 뉴스를 읽는다. 그리고 `ensureSymbolNewsFresh`가
     * 신규 기사를 **동기로** 보강하므로, 방금 넣은 기사가 `isEnrichedRow`를
     * 통과해 실제로 이번 분석에 들어간다 — 그게 이 게이트의 근거다.
     * technical·options는 뉴스를 아예 안 읽으므로 부르지 않는다.
     */
    it.each([
        ['news', true],
        ['overall', true],
        ['technical', false],
        ['options', false],
    ] as const)('kind=%s → 수급 %s', async (kind, expected) => {
        await runFreshAnalysisTool({ symbol: 'AAPL', kind }, ctx, rt);

        if (expected) {
            // 인자까지 고정한다 — 대문자화는 턴 메모 키(`index.ts`)와
            // `news:${symbol}` 태그 양쪽에서 load-bearing이다.
            expect(ensureSymbolData).toHaveBeenCalledExactlyOnceWith('AAPL');
        } else {
            expect(ensureSymbolData).not.toHaveBeenCalled();
        }
    });

    /**
     * 값싼 거절이 FMP 왕복과 Neon upsert를 먼저 지불하면 안 된다.
     */
    it('알 수 없는 kind는 수급 전에 거절된다', async () => {
        const result = await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'nope' },
            ctx,
            rt
        );

        expect(result).toMatchObject({ error: 'invalid_args' });
        expect(ensureSymbolData).not.toHaveBeenCalled();
    });

    it('심볼 형태가 아니면 수급 전에 거절된다', async () => {
        const result = await runFreshAnalysisTool(
            { symbol: '!!', kind: 'news' },
            ctx,
            rt
        );

        expect(result).toMatchObject({ error: 'invalid_args' });
        expect(ensureSymbolData).not.toHaveBeenCalled();
    });
});

describe('캐시 히트를 fresh로 위장하지 않는다', () => {
    /**
     * 시스템 프롬프트는 `get_cached_analysis`가 `stale:true`를 돌려줬고 사용자가 새 분석을 청했을 때 모델을
     * 이 툴로 보낸다. 같은 저장 분석이 `source:'fresh'` + `stale:false`로 되돌아오면
     * 모델은 자기가 방금 갱신했다고 믿고 단정적으로 말한다 — 그게 이 단언이 막는
     * 회귀다(변이 검증: 이 단언이 없으면 옛 버그 코드로 되돌려도 전 스위트 초록).
     */
    it("status:'cached'면 source:'cached'와 stale:null을 싣는다", async () => {
        m.overall.mockResolvedValue({
            status: 'cached',
            result: { headlineKo: 'h', analyzedAt: '2026-09-12T00:00:00.000Z' },
        });

        const r = (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'overall' },
            ctx,
            rt
        )) as { source: string; stale: unknown; generatedAt: string | null };

        expect(r.source).toBe('cached');
        expect(r.stale).toBeNull();
    });

    /**
     * 투영(`projectOverall` 등)이 `analyzedAt`을 버리므로 **투영 전 원본**에서
     * 읽어야 한다. 투영 결과에서 찾으면 항상 null이 되어 기능이 죽는다.
     */
    it('cached의 generatedAt은 투영 전 원본의 analyzedAt에서 온다', async () => {
        m.overall.mockResolvedValue({
            status: 'cached',
            result: { headlineKo: 'h', analyzedAt: '2026-09-12T00:00:00.000Z' },
        });

        const r = (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'overall' },
            ctx,
            rt
        )) as { generatedAt: string | null };

        expect(r.generatedAt).toBe('2026-09-12T00:00:00.000Z');
    });

    it('원본에 analyzedAt이 없으면 generatedAt은 null이다 — 지어내지 않는다', async () => {
        m.overall.mockResolvedValue({
            status: 'cached',
            result: { headlineKo: 'h' },
        });

        const r = (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'overall' },
            ctx,
            rt
        )) as { generatedAt: string | null };

        expect(r.generatedAt).toBeNull();
    });

    it("status:'done'은 그대로 fresh이고 stale:false다", async () => {
        m.overall.mockResolvedValue({
            status: 'done',
            result: { headlineKo: 'h' },
        });

        const r = (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'overall' },
            ctx,
            rt
        )) as { source: string; stale: unknown; generatedAt: string | null };

        expect(r.source).toBe('fresh');
        expect(r.stale).toBe(false);
        expect(typeof r.generatedAt).toBe('string');
    });
});

describe('cached generatedAt은 kind마다 신뢰도가 다르다', () => {
    const ANALYZED = '2026-09-12T00:00:00.000Z';

    it('technical: core가 analyzedAt을 보존하므로 싣는다', async () => {
        m.runAnalysis.mockResolvedValue({
            status: 'cached',
            result: {
                summary: 's',
                trend: 'bullish',
                riskLevel: 'low',
                keyLevels: { support: [], resistance: [] },
                priceTargets: { bullish: null, bearish: null },
                patternSummaries: [],
                strategyResults: [],
                candlePatterns: [],
                trendlines: [],
                indicatorResults: [],
                analyzedAt: ANALYZED,
            },
        });

        const r = (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            ctx,
            rt
        )) as { source: string; generatedAt: string | null };

        expect(r.source).toBe('cached');
        expect(r.generatedAt).toBe(ANALYZED);
    });

    /**
     * core의 `runOptionsAnalysis`는 캐시 항목을
     * `normalizeOptionsAnalysisResponse(cached, occurredAt)`로 다시 정규화하는데,
     * 그 함수가 `analyzedAt`을 **조회 시각으로 덮어쓴다**. 그대로 실으면
     * `source:'cached'` 옆에 지금 시각이 붙어, 이 수정이 없애려던 왜곡이 그대로
     * 남는다.
     */
    it('options: core가 조회 시각으로 덮어쓰므로 싣지 않는다', async () => {
        m.options.mockResolvedValue({
            status: 'cached',
            result: {
                summary: 's',
                signals: [],
                perExpiration: [],
                analyzedAt: new Date().toISOString(),
            },
        });

        const r = (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'options' },
            ctx,
            rt
        )) as { source: string; generatedAt: string | null };

        expect(r.source).toBe('cached');
        expect(r.generatedAt).toBeNull();
    });

    /**
     * `NewsAnalysisResponse`에는 `analyzedAt` 필드 자체가 없다. 그래도 픽스처에
     * **계약에 없는** `analyzedAt`을 일부러 심는다 — 안 심으면 이 테스트는
     * "필드가 없어서 null"만 증명하고, `news`를 신뢰 집합에 넣어도 그대로
     * 통과해 게이트 자체를 검증하지 못한다.
     */
    it('news: kind가 신뢰 집합 밖이라 값이 있어도 싣지 않는다', async () => {
        m.news.mockResolvedValue({
            status: 'cached',
            result: {
                currentDriverKo: 'd',
                keyEventsKo: [],
                upcomingEventsKo: [],
                overallSentiment: 'neutral',
                analyzedAt: ANALYZED,
            },
        });

        const r = (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'news' },
            ctx,
            rt
        )) as { source: string; generatedAt: string | null };

        expect(r.source).toBe('cached');
        expect(r.generatedAt).toBeNull();
    });
});

describe('runFreshAnalysisTool — 회원 실패 시 공개 분석 폴백', () => {
    const freeCtx = { ...ctx, tier: 'free' as const };
    // 공개 폴백은 7일 안의 분석만 받는다 — 시계를 고정하고 스냅샷은 하루 전 것으로 둔다.
    const NOW = new Date('2026-11-30T12:00:00.000Z');
    const DAY_MS = MS_PER_DAY;
    const snapshotRow = {
        tab: 'technical',
        generatedAt: new Date(NOW.getTime() - DAY_MS),
        model: 'm',
        locale: 'ko',
        plain: 'p',
        content: { summary: '공개 분석' },
    };

    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(NOW);
        m.profile.mockResolvedValue('us-equity');
        m.assetInfo.mockResolvedValue({ name: 'Apple', fmpSymbol: 'AAPL' });
        m.findBySymbol.mockResolvedValue([snapshotRow]);
        m.findRecentForPrompt.mockResolvedValue([]);
        marketContext.resolve.mockResolvedValue(undefined);
        __resetFreshSemaphoreForTests();
        __resetActiveStreamsForTests();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('회원 + 슬롯 포화(busy) → 공개 스냅샷을 fallback:public으로 돌려준다', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const resolvers: ((v: unknown) => void)[] = [];
        m.runAnalysis.mockImplementation(
            () => new Promise(resolve => resolvers.push(resolve))
        );
        const inFlight = Array.from({ length: 10 }, (_, i) =>
            runFreshAnalysisTool(
                { symbol: `S${i}`, kind: 'technical' },
                ctx,
                rt
            )
        );
        await vi.waitFor(() => expect(resolvers).toHaveLength(10));
        const r = (await runFreshAnalysisTool(
            { symbol: 'OVER', kind: 'technical' },
            ctx,
            rt
        )) as Record<string, unknown>;
        expect(r).toMatchObject({
            found: true,
            source: 'snapshot',
            fallback: 'public',
            fallbackReason: 'busy',
        });
        for (const resolve of resolvers)
            resolve({ status: 'done', result: TECHNICAL_FIXTURE });
        await Promise.all(inFlight);
    });

    it('회원 + 한도 초과 → fallback:public과 원래 오류 코드를 싣는다', async () => {
        m.runAnalysis.mockResolvedValue({
            status: 'error',
            error: { code: 'analysis_limit_exceeded', message: 'limit' },
        });
        const r = (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            ctx,
            rt
        )) as Record<string, unknown>;
        expect(r).toMatchObject({
            found: true,
            source: 'snapshot',
            analysis: { summary: '공개 분석' },
            fallback: 'public',
            fallbackReason: 'analysis_limit_exceeded',
            note: expect.stringContaining('Non-member public analysis'),
        });
    });

    it('회원 + overall 제공자 오류(ai_server_unstable) → 폴백한다', async () => {
        m.findBySymbol.mockResolvedValue([{ ...snapshotRow, tab: 'overall' }]);
        m.overall.mockResolvedValue({
            status: 'error',
            error: { code: 'ai_server_unstable', message: 'm' },
        });
        const r = (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'overall' },
            ctx,
            rt
        )) as Record<string, unknown>;
        expect(r).toMatchObject({
            fallback: 'public',
            fallbackReason: 'ai_server_unstable',
        });
    });

    it('회원 + overall limit_error(최상위 usage_limit_exceeded, error.code analysis_limit_exceeded) → error.code로 폴백', async () => {
        m.findBySymbol.mockResolvedValue([{ ...snapshotRow, tab: 'overall' }]);
        m.overall.mockResolvedValue({
            status: 'limit_error',
            code: 'usage_limit_exceeded',
            error: { code: 'analysis_limit_exceeded', message: 'limit' },
        });
        const r = (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'overall' },
            ctx,
            rt
        )) as Record<string, unknown>;
        expect(r).toMatchObject({
            fallback: 'public',
            fallbackReason: 'analysis_limit_exceeded',
        });
    });

    it('회원 + technical runAnalysis가 throw → 공개 분석으로 폴백(thrown)', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        m.runAnalysis.mockRejectedValue(new Error('provider exploded'));
        const r = (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            ctx,
            rt
        )) as Record<string, unknown>;
        expect(r).toMatchObject({
            found: true,
            fallback: 'public',
            fallbackReason: 'thrown',
        });
    });

    it('회원 + throw + 공개 분석 없음 → 다시 던진다', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        m.findBySymbol.mockResolvedValue([]);
        m.runAnalysis.mockRejectedValue(new Error('provider exploded'));
        await expect(
            runFreshAnalysisTool({ symbol: 'AAPL', kind: 'technical' }, ctx, rt)
        ).rejects.toThrow('provider exploded');
    });

    it('회원 + 폴백 조회가 throw → 원래 오류 결과를 그대로 돌려준다', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const limit = {
            status: 'error',
            error: { code: 'analysis_limit_exceeded', message: 'limit' },
        };
        m.runAnalysis.mockResolvedValue(limit);
        m.findBySymbol.mockRejectedValue(new Error('db down'));
        const r = (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            ctx,
            rt
        )) as Record<string, unknown>;
        expect(r.fallback).toBeUndefined();
        expect(r).toMatchObject({ error: 'analysis_failed' });
    });

    it('회원 + 중단된 요청은 폴백 조회 없이 원래 예외를 던진다', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const controller = new AbortController();
        controller.abort();
        m.runAnalysis.mockRejectedValue(new Error('aborted run'));
        await expect(
            runFreshAnalysisTool(
                { symbol: 'AAPL', kind: 'technical' },
                { ...ctx, signal: controller.signal },
                rt
            )
        ).rejects.toThrow('aborted run');
        expect(m.findBySymbol).not.toHaveBeenCalled();
    });

    it('free 호출자 throw는 잡지 않고 그대로 던진다', async () => {
        m.runAnalysis.mockRejectedValue(new Error('provider exploded'));
        await expect(
            runFreshAnalysisTool(
                { symbol: 'AAPL', kind: 'technical' },
                freeCtx,
                rt
            )
        ).rejects.toThrow('provider exploded');
        expect(m.findBySymbol).not.toHaveBeenCalled();
    });

    it('invalid_args는 폴백하지 않는다', async () => {
        const r = await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'bogus' },
            ctx,
            rt
        );
        expect(r).toMatchObject({ error: 'invalid_args' });
        expect(m.findBySymbol).not.toHaveBeenCalled();
    });

    it('재시도해도 같은 코드(timeframe_not_allowed)는 폴백하지 않는다', async () => {
        m.runAnalysis.mockResolvedValue({
            status: 'error',
            error: { code: 'timeframe_not_allowed' },
        });
        expect(
            await runFreshAnalysisTool(
                { symbol: 'AAPL', kind: 'technical' },
                ctx,
                rt
            )
        ).toEqual({ error: 'analysis_failed', code: 'timeframe_not_allowed' });
    });

    it('공개 분석도 없으면 원래 오류를 그대로 돌려준다', async () => {
        m.findBySymbol.mockResolvedValue([]);
        m.runAnalysis.mockResolvedValue({
            status: 'error',
            error: { code: 'analysis_limit_exceeded' },
        });
        expect(
            await runFreshAnalysisTool(
                { symbol: 'AAPL', kind: 'technical' },
                ctx,
                rt
            )
        ).toEqual({
            error: 'analysis_failed',
            code: 'analysis_limit_exceeded',
        });
    });

    it('free 호출자 실패는 기존 동작 그대로(폴백 없음, 스냅샷 조회 없음)', async () => {
        m.runAnalysis.mockResolvedValue({
            status: 'error',
            error: { code: 'analysis_limit_exceeded' },
        });
        expect(
            await runFreshAnalysisTool(
                { symbol: 'AAPL', kind: 'technical' },
                freeCtx,
                rt
            )
        ).toEqual({
            error: 'analysis_failed',
            code: 'analysis_limit_exceeded',
        });
        expect(m.findBySymbol).not.toHaveBeenCalled();
    });

    it('news/options 실패는 폴백 대상이 아니다', async () => {
        m.news.mockResolvedValue({ status: 'error', error: 'x' });
        const r = await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'news' },
            ctx,
            rt
        );
        expect(r).toEqual({ error: 'analysis_failed', code: 'error' });
        expect(m.findBySymbol).not.toHaveBeenCalled();
    });

    // 공개 스냅샷은 일봉 분석이다(timeframe 열 없음) — 다른 타임프레임 요청의 폴백이 될 수 없다.
    it('회원 + 4Hour 한도 초과 + 일봉 스냅샷만 있음 → 폴백하지 않고 원래 오류를 돌려준다', async () => {
        m.runAnalysis.mockResolvedValue({
            status: 'error',
            error: { code: 'analysis_limit_exceeded' },
        });
        expect(
            await runFreshAnalysisTool(
                { symbol: 'AAPL', kind: 'technical', timeframe: '4Hour' },
                ctx,
                rt
            )
        ).toEqual({
            error: 'analysis_failed',
            code: 'analysis_limit_exceeded',
        });
    });

    it('회원 폴백 결과는 분석의 timeframe을 싣는다(일봉 스냅샷 1Day, 4Hour 이력 4Hour)', async () => {
        m.runAnalysis.mockResolvedValue({
            status: 'error',
            error: { code: 'analysis_limit_exceeded' },
        });
        const daily = await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            ctx,
            rt
        );
        expect(daily).toMatchObject({
            source: 'snapshot',
            timeframe: '1Day',
            fallback: 'public',
        });

        m.findRecentForPrompt.mockResolvedValue([
            { generatedAt: new Date('2026-11-30T00:00:00.000Z') },
        ]);
        const fourHour = await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical', timeframe: '4Hour' },
            ctx,
            rt
        );
        expect(fourHour).toMatchObject({
            source: 'history',
            timeframe: '4Hour',
            fallback: 'public',
        });
    });

    describe('공개 폴백의 나이 상한(7일)', () => {
        const limit = {
            status: 'error',
            error: { code: 'analysis_limit_exceeded', message: 'limit' },
        };
        const withAge = (ms: number) =>
            m.findBySymbol.mockResolvedValue([
                { ...snapshotRow, generatedAt: new Date(NOW.getTime() - ms) },
            ]);
        const call = () =>
            runFreshAnalysisTool(
                { symbol: 'AAPL', kind: 'technical' },
                ctx,
                rt
            ) as Promise<Record<string, unknown>>;

        it('1일 전 분석은 받는다', async () => {
            m.runAnalysis.mockResolvedValue(limit);
            withAge(DAY_MS);
            expect(await call()).toMatchObject({ fallback: 'public' });
        });

        it('정확히 7일 전 분석은 받는다(경계 포함)', async () => {
            m.runAnalysis.mockResolvedValue(limit);
            withAge(PUBLIC_FALLBACK_MAX_AGE_MS);
            expect(await call()).toMatchObject({ fallback: 'public' });
        });

        it('7일보다 1ms 오래된 분석은 받지 않고 원래 오류를 돌려준다', async () => {
            m.runAnalysis.mockResolvedValue(limit);
            withAge(PUBLIC_FALLBACK_MAX_AGE_MS + 1);
            const r = await call();
            expect(r.fallback).toBeUndefined();
            expect(r).toMatchObject({ error: 'analysis_failed' });
        });

        it('8일 전 분석은 받지 않고 던져진 예외를 그대로 다시 던진다', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            vi.spyOn(console, 'warn').mockImplementation(() => {});
            m.runAnalysis.mockRejectedValue(new Error('provider down'));
            withAge(8 * DAY_MS);
            await expect(call()).rejects.toThrow('provider down');
        });

        it('두 달 전 이력 digest도 받지 않는다', async () => {
            m.runAnalysis.mockResolvedValue(limit);
            m.findBySymbol.mockResolvedValue([]);
            m.findRecentForPrompt.mockResolvedValue([
                { generatedAt: new Date('2026-10-01T00:00:00.000Z') },
            ]);
            const r = await call();
            expect(r.fallback).toBeUndefined();
            expect(r).toMatchObject({ error: 'analysis_failed' });
        });
    });
});

describe('runFreshAnalysisTool — E2E 전용 보류 시험 이음매', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.unstubAllEnvs();
        m.profile.mockResolvedValue('us-equity');
        m.assetInfo.mockResolvedValue({ name: 'Apple', fmpSymbol: 'AAPL' });
        m.runAnalysis.mockResolvedValue({
            status: 'done',
            result: TECHNICAL_FIXTURE,
        });
        __resetFreshSemaphoreForTests();
        __resetActiveStreamsForTests();
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllEnvs();
    });

    const call = () =>
        runFreshAnalysisTool({ symbol: 'AAPL', kind: 'technical' }, ctx, rt);

    it('E2E fake 모드에서 지정한 시간만큼 슬롯을 쥔 뒤 고정 결과를 돌려주고 core는 부르지 않는다', async () => {
        vi.stubEnv('E2E_TEST', '1');
        vi.stubEnv('E2E_FAKE_FRESH_ANALYSIS_MS', '90000');
        const pending = call();
        await vi.advanceTimersByTimeAsync(89_999);
        expect(__activeStreamCount()).toBe(1);
        await vi.advanceTimersByTimeAsync(1);
        expect(await pending).toEqual({
            status: 'done',
            result: { e2e: true, symbol: 'AAPL', kind: 'technical' },
        });
        expect(m.runAnalysis).not.toHaveBeenCalled();
        expect(__activeStreamCount()).toBe(0);
    });

    it('상한(180초)을 넘는 값은 잘린다', async () => {
        vi.stubEnv('E2E_TEST', '1');
        vi.stubEnv('E2E_FAKE_FRESH_ANALYSIS_MS', '99999999');
        const pending = call();
        await vi.advanceTimersByTimeAsync(180_000);
        await expect(pending).resolves.toMatchObject({ status: 'done' });
    });

    it('E2E가 아니면 값이 있어도 영향이 없다 — 실제 경로로 core를 부른다', async () => {
        vi.stubEnv('E2E_TEST', '0');
        vi.stubEnv('E2E_FAKE_FRESH_ANALYSIS_MS', '90000');
        const pending = call();
        await vi.advanceTimersByTimeAsync(0);
        await pending;
        expect(m.runAnalysis).toHaveBeenCalledTimes(1);
    });

    it('AGENT_REAL_PROVIDER=1(실제 provider로 돌아간 E2E)에서도 영향이 없다', async () => {
        vi.stubEnv('E2E_TEST', '1');
        vi.stubEnv('AGENT_REAL_PROVIDER', '1');
        vi.stubEnv('E2E_FAKE_FRESH_ANALYSIS_MS', '90000');
        const pending = call();
        await vi.advanceTimersByTimeAsync(0);
        await pending;
        expect(m.runAnalysis).toHaveBeenCalledTimes(1);
    });

    it('턴이 중단되면 보류를 끊고 슬롯을 바로 돌려준다', async () => {
        vi.stubEnv('E2E_TEST', '1');
        vi.stubEnv('E2E_FAKE_FRESH_ANALYSIS_MS', '90000');
        const abort = new AbortController();
        const pending = runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            { ...ctx, signal: abort.signal },
            rt
        );
        await vi.advanceTimersByTimeAsync(1_000);
        expect(__activeStreamCount()).toBe(1);

        abort.abort();
        await vi.advanceTimersByTimeAsync(0);
        await pending;
        expect(__activeStreamCount()).toBe(0);
        // 보류 타이머도 남지 않는다.
        expect(vi.getTimerCount()).toBe(0);
    });

    it('이미 중단된 턴은 보류하지 않는다', async () => {
        vi.stubEnv('E2E_TEST', '1');
        vi.stubEnv('E2E_FAKE_FRESH_ANALYSIS_MS', '90000');
        const abort = new AbortController();
        abort.abort();
        const pending = runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            { ...ctx, signal: abort.signal },
            rt
        );
        await vi.advanceTimersByTimeAsync(0);
        await pending;
        expect(__activeStreamCount()).toBe(0);
    });

    it.each(['', '0', '-5', 'abc'])(
        'E2E fake 모드여도 값이 %j이면 보류하지 않는다',
        async value => {
            vi.stubEnv('E2E_TEST', '1');
            vi.stubEnv('E2E_FAKE_FRESH_ANALYSIS_MS', value);
            const pending = call();
            await vi.advanceTimersByTimeAsync(0);
            await pending;
            expect(m.runAnalysis).toHaveBeenCalledTimes(1);
        }
    );
});

describe('runFreshAnalysisTool — sinceEarlier', () => {
    const BLOCK = {
        earlierGeneratedAt: '2026-10-21T22:00:00.000Z',
        fromSessionDate: '2026-10-21',
        toSessionDate: '2026-11-13',
        closeThen: 93.3,
        closeNow: 112,
        changes: [],
        comparedLevels: true,
        note: 'n',
    };
    const earlierAnalyses = [
        {
            symbol: 'AAPL',
            generatedAt: BLOCK.earlierGeneratedAt,
            analysis: {},
            seq: 3,
        },
    ];

    beforeEach(() => {
        vi.clearAllMocks();
        m.profile.mockResolvedValue('us-equity');
        m.assetInfo.mockResolvedValue({ name: 'Apple', fmpSymbol: 'AAPL' });
        m.findBySymbol.mockResolvedValue([]);
        m.findRecentForPrompt.mockResolvedValue([]);
        marketContext.resolve.mockResolvedValue(undefined);
        m.loadSinceEarlier.mockResolvedValue(undefined);
        chart.load.mockReturnValue(Promise.resolve(null));
        __resetFreshSemaphoreForTests();
        __resetActiveStreamsForTests();
    });

    it('새 일봉 분석: 런타임의 이전 분석·종목·등급·생성 시각을 넘기고 블록을 결과에 싣는다', async () => {
        m.loadSinceEarlier.mockResolvedValue(BLOCK);
        m.runAnalysis.mockResolvedValue({
            status: 'done',
            result: {
                ...TECHNICAL_FIXTURE,
                analyzedAt: '2026-11-14T10:00:00.000Z',
            },
        });
        const r = (await runFreshAnalysisTool(
            { symbol: 'aapl', kind: 'technical' },
            ctx,
            { ...rt, earlierAnalyses }
        )) as { sinceEarlier: unknown; source: string };
        expect(m.loadSinceEarlier).toHaveBeenCalledWith({
            earlierAnalyses,
            symbol: 'AAPL',
            timeframe: '1Day',
            tier: 'member',
            resultGeneratedAt: '2026-11-14T10:00:00.000Z',
            fmpSymbol: 'AAPL',
            // 이 도구가 이미 정한 시장을 그대로 넘긴다.
            marketProfile: 'us-equity',
        });
        expect(r.source).toBe('fresh');
        expect(r.sinceEarlier).toEqual(BLOCK);
    });

    it('블록이 없으면 결과는 이 기능이 없던 때와 같다(키 자체가 없다)', async () => {
        m.runAnalysis.mockResolvedValue({
            status: 'done',
            result: TECHNICAL_FIXTURE,
        });
        const r = await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            ctx,
            { ...rt, earlierAnalyses }
        );
        expect(r).not.toHaveProperty('sinceEarlier');
    });

    it.each(['cached', 'done'])(
        '%s인데 분석 생성 시각을 모르면 지금 시각으로 때우지 않고 null로 넘겨 비교하지 않는다',
        async status => {
            m.runAnalysis.mockResolvedValue({
                status,
                result: TECHNICAL_FIXTURE,
            });
            await runFreshAnalysisTool(
                { symbol: 'AAPL', kind: 'technical' },
                ctx,
                { ...rt, earlierAnalyses }
            );
            expect(m.loadSinceEarlier).toHaveBeenCalledWith(
                expect.objectContaining({ resultGeneratedAt: null })
            );
        }
    );

    it('분석에 실패하면 비교를 시도하지 않는다', async () => {
        m.runAnalysis.mockResolvedValue({ status: 'error', code: 'x' });
        await runFreshAnalysisTool({ symbol: 'AAPL', kind: 'technical' }, ctx, {
            ...rt,
            earlierAnalyses,
        });
        expect(m.loadSinceEarlier).not.toHaveBeenCalled();
    });

    it('overall 분석에는 싣지 않는다', async () => {
        m.loadSinceEarlier.mockResolvedValue(BLOCK);
        m.overall.mockResolvedValue({
            status: 'done',
            result: { headlineKo: 'h' },
        });
        const r = await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'overall' },
            ctx,
            { ...rt, earlierAnalyses }
        );
        expect(m.loadSinceEarlier).not.toHaveBeenCalled();
        expect(r).not.toHaveProperty('sinceEarlier');
    });

    it('블록을 실어도 분석 본문이 상한을 넘으면 본문이 줄고 블록과 구조는 남는다', async () => {
        m.loadSinceEarlier.mockResolvedValue(BLOCK);
        m.runAnalysis.mockResolvedValue({
            status: 'done',
            result: {
                ...REALISTIC_TECHNICAL_RESULT,
                summary: '요약 문장입니다. '.repeat(1500),
            },
        });
        const r = (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind: 'technical' },
            ctx,
            { ...rt, earlierAnalyses }
        )) as { sinceEarlier: unknown; analysis: { keyLevels: unknown } };
        expect(JSON.stringify(r).length).toBeLessThanOrEqual(
            CACHED_ANALYSIS_MAX_CHARS
        );
        expect(r.sinceEarlier).toEqual(BLOCK);
        expect(r.analysis.keyLevels).toEqual(
            REALISTIC_TECHNICAL_RESULT.keyLevels
        );
    });
});

describe('runFreshAnalysisTool — sinceAnalysis', () => {
    const ANALYSIS = {
        ...TECHNICAL_FIXTURE,
        analyzedAt: '2026-12-30T16:00:00.000Z',
        keyLevels: {
            support: [{ price: 100, reason: 'r' }],
            resistance: [{ price: 130, reason: 'r' }],
        },
        actionRecommendation: {
            planCheck: { currentPrice: 110 },
            entryPrices: [105, 110],
            stopLoss: 95,
            takeProfitPrices: [130],
        },
    };
    interface FreshResult {
        sinceAnalysis?: {
            analysisPrice: number;
            priceNow: number;
            movePct: number;
            levelsBroken: unknown[];
            levelLadder: { above: { price: number }[] };
        };
        notes?: string[];
        analysis: { summary: string };
    }
    const run = async (kind = 'technical') =>
        (await runFreshAnalysisTool(
            { symbol: 'AAPL', kind },
            ctx,
            rt
        )) as FreshResult;

    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-30T16:05:00Z'));
        m.profile.mockResolvedValue('us-equity');
        m.assetInfo.mockResolvedValue({ name: 'Apple', fmpSymbol: 'AAPL-F' });
        m.findBySymbol.mockResolvedValue([]);
        m.findRecentForPrompt.mockResolvedValue([]);
        marketContext.resolve.mockResolvedValue(undefined);
        m.loadSinceEarlier.mockResolvedValue(undefined);
        chart.load.mockReturnValue(Promise.resolve(null));
        m.runAnalysis.mockResolvedValue({ status: 'done', result: ANALYSIS });
        __resetFreshSemaphoreForTests();
        __resetActiveStreamsForTests();
    });
    afterEach(() => {
        vi.useRealTimers();
        m.getQuote.mockResolvedValue(null);
        m.getBars.mockResolvedValue({ bars: [], indicators: {} });
    });

    it.each(['done', 'cached'])(
        '%s: 분석 가격과 현재가의 차이, 사다리, 이미 지난 레벨과 그 notes를 싣는다',
        async status => {
            m.runAnalysis.mockResolvedValue({ status, result: ANALYSIS });
            m.getQuote.mockResolvedValue({ price: 99 });
            const r = await run();
            expect(m.getQuote).toHaveBeenCalledWith('AAPL-F');
            expect(r.sinceAnalysis).toMatchObject({
                analysisPrice: 110,
                priceNow: 99,
                movePct: -10,
                levelsBroken: [{ kind: 'support', price: 100 }],
            });
            expect(
                r.sinceAnalysis?.levelLadder.above.map(l => l.price)
            ).toEqual([100, 130]);
            expect(r.notes).toEqual([ANALYSIS_RESULT_NOTES.levelsBroken]);
        }
    );

    it('현재가가 레벨과 정확히 같으면 아직 지나지 않은 것이고 notes가 없다', async () => {
        m.getQuote.mockResolvedValue({ price: 100 });
        const r = await run();
        expect(r.sinceAnalysis?.levelsBroken).toEqual([]);
        expect(r).not.toHaveProperty('notes');
    });

    it('현재가를 모르면 키 자체가 없고 분석은 그대로 나간다', async () => {
        const r = await run();
        expect(r).not.toHaveProperty('sinceAnalysis');
        expect(r).not.toHaveProperty('notes');
        expect(r.analysis.summary).toBe('s');
    });

    it('실패한 분석과 technical이 아닌 분석은 시세를 읽지 않는다', async () => {
        m.runAnalysis.mockResolvedValue({ status: 'error', code: 'x' });
        await run();
        m.overall.mockResolvedValue({
            status: 'done',
            result: { headlineKo: 'h' },
        });
        expect(await run('overall')).not.toHaveProperty('sinceAnalysis');
        expect(m.getQuote).not.toHaveBeenCalled();
    });

    it('크기: 본문이 상한을 넘으면 본문이 줄고 sinceAnalysis와 notes는 남는다', async () => {
        m.getQuote.mockResolvedValue({ price: 99 });
        m.runAnalysis.mockResolvedValue({
            status: 'done',
            result: {
                ...REALISTIC_TECHNICAL_RESULT,
                keyLevels: ANALYSIS.keyLevels,
                actionRecommendation: ANALYSIS.actionRecommendation,
                summary: '요약 문장입니다. '.repeat(1500),
            },
        });
        const r = await run();
        expect(JSON.stringify(r).length).toBeLessThanOrEqual(
            CACHED_ANALYSIS_MAX_CHARS
        );
        expect(r.sinceAnalysis?.levelsBroken).toHaveLength(1);
        expect(r.notes).toHaveLength(1);
    });
});
