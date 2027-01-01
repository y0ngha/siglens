const m = vi.hoisted(() => ({
    findRecentForPrompt: vi.fn(),
    findPromptMarketEvents: vi.fn(),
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
    listEarningsDates: vi.fn(async () => undefined),
}));
vi.mock('@/entities/news-article/marketEventsRepository', () => ({
    findPromptMarketEvents: m.findPromptMarketEvents,
}));
vi.mock('@/entities/ticker/server/loadInstrumentProfile', () => ({
    loadInstrumentProfile: vi.fn(async () => undefined),
}));

import { US_EQUITY_SESSION } from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cacheKeyedMarketEventsInput } from '@/entities/news-article/lib/marketEventsLookback';
import { loadOverallPromptInputs } from '../overallPromptInputs';
import { loadTechnicalPromptInputs } from '../technicalPromptInputs';

const NOW = new Date('2026-09-06T15:00:00Z');
const REQUEST = {
    symbol: 'AAPL',
    timeframe: '1Day',
    session: US_EQUITY_SESSION,
} as const;
const EVENTS = { marketEvents: ['keyed'], freshMarketEvents: ['fresh'] };

describe('loadOverallPromptInputs', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
        m.findRecentForPrompt
            .mockReset()
            .mockImplementation(async ({ axis }: { axis?: string }) => [
                axis ?? 'technical',
            ]);
        m.findPromptMarketEvents.mockReset().mockResolvedValue(EVENTS);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('technical 축의 이력, 종합 자신의 이력, 두 이벤트 묶음을 따로 돌려준다', async () => {
        await expect(loadOverallPromptInputs(REQUEST)).resolves.toEqual({
            technicalPriorAnalyses: ['technical'],
            overallPriorAnalyses: ['overall'],
            ...EVENTS,
        });
        expect(
            m.findRecentForPrompt.mock.calls.map(([query]) => query)
        ).toEqual([
            { ...REQUEST, tab: 'technical' },
            { ...REQUEST, tab: 'technical', axis: 'overall' },
        ]);
    });

    it('이력과 이벤트를 단독 기술적 분석의 로더와 같은 조회로 읽는다', async () => {
        const overall = await loadOverallPromptInputs(REQUEST);
        const overallHistory = m.findRecentForPrompt.mock.calls.find(
            ([query]) => query.axis === undefined
        );
        const overallEvents = [...m.findPromptMarketEvents.mock.calls];
        m.findRecentForPrompt.mockClear();
        m.findPromptMarketEvents.mockClear();

        const technical = await loadTechnicalPromptInputs({
            ...REQUEST,
            krxTickTable: 'share',
        });
        expect(m.findRecentForPrompt.mock.calls).toEqual([overallHistory]);
        expect(m.findPromptMarketEvents.mock.calls).toEqual(overallEvents);
        expect(overallEvents).toEqual([
            [
                'db-handle',
                cacheKeyedMarketEventsInput(
                    'AAPL',
                    '1Day',
                    US_EQUITY_SESSION,
                    NOW
                ),
                NOW,
            ],
        ]);
        expect(overall.technicalPriorAnalyses).toEqual(technical.priorAnalyses);
        expect(overall.marketEvents).toEqual(technical.marketEvents);
        expect(overall.freshMarketEvents).toEqual(technical.freshMarketEvents);
    });

    it.each([
        ['종합 이력', 'overall'],
        ['technical 이력', undefined],
    ])('%s 읽기가 실패하면 던진다', async (_, failing) => {
        const failure = new Error('db down');
        m.findRecentForPrompt.mockImplementation(
            async ({ axis }: { axis?: string }) => {
                if (axis === failing) throw failure;
                return [];
            }
        );
        await expect(loadOverallPromptInputs(REQUEST)).rejects.toBe(failure);
    });

    it('이벤트 읽기가 실패하면 던진다. 단독 기술적 분석의 로더는 같은 실패에 없는 것으로 두고 이어 간다', async () => {
        const failure = new Error('db down');
        m.findPromptMarketEvents.mockRejectedValue(failure);
        await expect(loadOverallPromptInputs(REQUEST)).rejects.toBe(failure);
        await expect(
            loadTechnicalPromptInputs({ ...REQUEST, krxTickTable: 'share' })
        ).resolves.toMatchObject({
            priorAnalyses: ['technical'],
            marketEvents: [],
            freshMarketEvents: [],
        });
    });
});
