const build = vi.hoisted(() => ({ fn: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock(
    '@/entities/market-expectations/api/buildAnalysisMarketContext',
    () => ({
        buildAnalysisMarketContext: build.fn,
    })
);

import type { AnalysisMarketContext } from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    resolveAnalysisMarketContext,
    resolveNewsMarketContext,
} from '@/entities/market-expectations/api/resolveAnalysisMarketContext';

const NOW = new Date('2026-12-10T12:00:00.000Z');
const CONTEXT: AnalysisMarketContext = {
    events: [
        {
            label: 'FOMC 금리 결정',
            at: '2026-12-11T19:00:00.000Z',
            outcomes: [{ name: '동결', prob: 0.9 }],
            sourceKind: 'futures',
        },
        {
            label: 'CPI 발표(전월 대비)',
            at: '2026-12-30T13:30:00.000Z',
            outcomes: [{ name: '0.2~0.3%', prob: 0.6 }],
            sourceKind: 'prediction_market',
        },
    ],
    optionsImpliedMove: { impliedMovePct: 4.2, expiry: '2026-12-18' },
};

beforeEach(() => {
    build.fn.mockReset();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe('resolveAnalysisMarketContext', () => {
    it('스위치가 꺼져 있으면(기본) 저장소를 읽지 않고 undefined다', async () => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', undefined);

        await expect(
            resolveAnalysisMarketContext({
                assetClass: 'equity',
                symbol: 'AAPL',
            })
        ).resolves.toBeUndefined();
        expect(build.fn).not.toHaveBeenCalled();
    });

    it('켜져 있으면 만든 맥락을 그대로 돌려주고 시각을 정해 넘긴다', async () => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', 'true');
        build.fn.mockResolvedValue(CONTEXT);

        const context = await resolveAnalysisMarketContext({
            assetClass: 'equity',
            symbol: 'AAPL',
            now: NOW,
        });

        expect(context).toBe(CONTEXT);
        expect(build.fn).toHaveBeenCalledWith({
            assetClass: 'equity',
            symbol: 'AAPL',
            now: NOW,
        });
    });

    it('시각을 안 주면 지금 시각을 정해 넘긴다', async () => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', 'true');
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
        build.fn.mockResolvedValue(CONTEXT);

        try {
            await resolveAnalysisMarketContext({
                assetClass: 'equity',
                symbol: 'AAPL',
            });
        } finally {
            vi.useRealTimers();
        }

        expect(build.fn).toHaveBeenCalledWith({
            assetClass: 'equity',
            symbol: 'AAPL',
            now: NOW,
        });
    });

    it('읽기가 실패하면 던지지 않고 undefined로 맥락만 뺀다', async () => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', 'true');
        build.fn.mockRejectedValue(new Error('redis down'));

        await expect(
            resolveAnalysisMarketContext({
                assetClass: 'equity',
                symbol: 'AAPL',
            })
        ).resolves.toBeUndefined();
        expect(console.warn).toHaveBeenCalledTimes(1);
    });
});

describe('resolveNewsMarketContext', () => {
    it('기사가 다룰 가까운 일정만 남기고 옵션 조각은 버린다', async () => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', '1');
        build.fn.mockResolvedValue(CONTEXT);

        const context = await resolveNewsMarketContext({
            assetClass: 'equity',
            symbol: 'AAPL',
            now: NOW,
        });

        expect(context?.events?.map(event => event.label)).toEqual([
            'FOMC 금리 결정',
        ]);
        expect(context).not.toHaveProperty('optionsImpliedMove');
    });

    it('스위치가 꺼져 있으면 undefined다', async () => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', undefined);

        await expect(
            resolveNewsMarketContext({ assetClass: 'equity', symbol: 'AAPL' })
        ).resolves.toBeUndefined();
    });
});
