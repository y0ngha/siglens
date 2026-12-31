const m = vi.hoisted(() => ({
    findRecentForPrompt: vi.fn(),
    findPromptMarketEvents: vi.fn(),
    listEarningsDates: vi.fn(),
    loadInstrument: vi.fn(),
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: 'db-handle' }),
}));
vi.mock('@/entities/analysis/analysisHistoryRepository', () => ({
    DrizzleAnalysisHistoryRepository: vi.fn(function Repo() {
        return { findRecentForPrompt: m.findRecentForPrompt };
    }),
}));
vi.mock('@/entities/earnings-report/api', () => ({
    listEarningsDates: m.listEarningsDates,
}));
vi.mock('@/entities/news-article/marketEventsRepository', () => ({
    findPromptMarketEvents: m.findPromptMarketEvents,
}));
vi.mock('@/entities/ticker/server/loadInstrumentProfile', () => ({
    loadInstrumentProfile: m.loadInstrument,
}));

import {
    runAnalysis,
    US_EQUITY_SESSION,
    type CacheProvider,
    type MarketEvent,
} from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cacheKeyedMarketEventsInput } from '@/entities/news-article/lib/marketEventsLookback';
import { loadTechnicalPromptInputs } from '../technicalPromptInputs';

/** 일요일. 1Day 창의 시작은 금요일 마감 + 30분이다. */
const NOW = new Date('2026-09-06T15:00:00Z');
const REQUEST = {
    symbol: 'AAPL',
    timeframe: '1Day',
    session: US_EQUITY_SESSION,
    krxTickTable: 'share',
} as const;

const eventAt = (publishedAt: string): MarketEvent => ({
    publishedAt: new Date(publishedAt),
    category: 'macro',
    sentiment: 'bearish',
    impact: 'high',
    headline: publishedAt,
});
const KEYED = eventAt('2026-09-03T14:00:00Z');
const FRESH = eventAt('2026-09-06T10:00:00Z');
const PRIOR = {
    generatedAt: new Date('2026-09-02T00:00:00Z'),
    trend: 'bullish',
    riskLevel: 'low',
};

describe('loadTechnicalPromptInputs', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
        m.findRecentForPrompt.mockReset().mockResolvedValue([PRIOR]);
        m.findPromptMarketEvents.mockReset().mockResolvedValue({
            marketEvents: [KEYED],
            freshMarketEvents: [FRESH],
        });
        m.listEarningsDates.mockReset().mockResolvedValue(['2026-10-29']);
        m.loadInstrument.mockReset().mockResolvedValue({ kind: 'stock' });
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('이력, 두 이벤트 묶음, 실적일, 상품 종류를 core 옵션 이름으로 돌려준다', async () => {
        await expect(loadTechnicalPromptInputs(REQUEST)).resolves.toEqual({
            priorAnalyses: [PRIOR],
            marketEvents: [KEYED],
            freshMarketEvents: [FRESH],
            earningsDates: ['2026-10-29'],
            instrument: { kind: 'stock' },
        });
        expect(m.listEarningsDates).toHaveBeenCalledWith('AAPL', 'db-handle');
    });

    it('호출부가 구한 상장 유형을 상품 종류 로더에 그대로 넘긴다', async () => {
        await loadTechnicalPromptInputs({
            ...REQUEST,
            symbol: '252670.KS',
            krxTickTable: 'etp',
        });
        expect(m.loadInstrument).toHaveBeenCalledWith('252670.KS', 'etp');
    });

    it('이력은 technical 탭과 core에 넘기는 세션으로 읽는다', async () => {
        await loadTechnicalPromptInputs(REQUEST);
        expect(m.findRecentForPrompt).toHaveBeenCalledWith({
            symbol: 'AAPL',
            timeframe: '1Day',
            session: US_EQUITY_SESSION,
            tab: 'technical',
        });
    });

    it('이벤트는 같은 세션과 같은 지금으로 만든 창에서 지금까지 읽는다', async () => {
        await loadTechnicalPromptInputs(REQUEST);
        expect(m.findPromptMarketEvents).toHaveBeenCalledWith(
            'db-handle',
            cacheKeyedMarketEventsInput('AAPL', '1Day', US_EQUITY_SESSION, NOW),
            NOW
        );
    });

    it('실적일을 읽는 법을 바꿔 넘길 수 있다', async () => {
        const readEarningsDates = vi.fn(async () => ['2026-07-30']);
        const inputs = await loadTechnicalPromptInputs({
            ...REQUEST,
            readEarningsDates,
        });
        expect(inputs.earningsDates).toEqual(['2026-07-30']);
        expect(readEarningsDates).toHaveBeenCalledWith('AAPL', 'db-handle');
        expect(m.listEarningsDates).not.toHaveBeenCalled();
    });

    it('펀드면 실적일을 넘기지 않는다', async () => {
        m.loadInstrument.mockResolvedValue({ kind: 'etf' });
        const inputs = await loadTechnicalPromptInputs(REQUEST);
        expect(inputs.instrument).toEqual({ kind: 'etf' });
        expect(inputs.earningsDates).toBeUndefined();
    });

    it('읽기가 모두 실패해도 던지지 않고 없는 것으로 두며 무엇이 실패했는지 남긴다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const failure = new Error('db down');
        m.findRecentForPrompt.mockRejectedValue(failure);
        m.findPromptMarketEvents.mockRejectedValue(failure);
        m.listEarningsDates.mockRejectedValue(failure);
        m.loadInstrument.mockResolvedValue(undefined);

        await expect(loadTechnicalPromptInputs(REQUEST)).resolves.toEqual({
            priorAnalyses: [],
            marketEvents: [],
            freshMarketEvents: [],
            earningsDates: undefined,
            instrument: undefined,
        });
        expect(error.mock.calls.map(([message]) => message)).toEqual([
            '[loadTechnicalPromptInputs] history read failed:',
            '[loadTechnicalPromptInputs] market events read failed:',
            '[loadTechnicalPromptInputs] earnings dates read failed:',
        ]);
    });

    it('최신 이벤트가 있든 없든 core가 읽는 캐시 키가 같고, 키 묶음이나 종류가 바뀌면 달라진다', async () => {
        const keysRead = async (): Promise<string[]> => {
            const keys: string[] = [];
            const cache: CacheProvider = {
                get: async <T>(key: string): Promise<T | null> => {
                    keys.push(key);
                    return null;
                },
                set: async () => {},
                delete: async () => {},
            };
            const result = await runAnalysis(
                'AAPL',
                'Apple',
                '1Day',
                false,
                undefined,
                {
                    ...(await loadTechnicalPromptInputs(REQUEST)),
                    session: US_EQUITY_SESSION,
                    tierContext: { userId: null, tier: 'free' },
                    skipEnqueueIfMiss: true,
                    cache,
                }
            );
            expect(result.status).toBe('miss_no_trigger');
            return keys;
        };

        const withFresh = await keysRead();
        expect(withFresh.length).toBeGreaterThan(0);

        m.findPromptMarketEvents.mockResolvedValue({
            marketEvents: [KEYED],
            freshMarketEvents: [],
        });
        expect(await keysRead()).toEqual(withFresh);

        m.findPromptMarketEvents.mockResolvedValue({
            marketEvents: [KEYED, eventAt('2026-09-02T14:00:00Z')],
            freshMarketEvents: [FRESH],
        });
        expect(await keysRead()).not.toEqual(withFresh);

        m.findPromptMarketEvents.mockResolvedValue({
            marketEvents: [KEYED],
            freshMarketEvents: [FRESH],
        });
        m.loadInstrument.mockResolvedValue({ kind: 'etf' });
        expect(await keysRead()).not.toEqual(withFresh);
    });
});
