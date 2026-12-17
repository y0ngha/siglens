const { findLatestShareable } = vi.hoisted(() => ({
    findLatestShareable: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: {} }),
}));
vi.mock('@/entities/analysis/analysisHistoryRepository', () => ({
    DrizzleAnalysisHistoryRepository: class {
        findLatestShareable = findLatestShareable;
    },
}));
vi.mock('@/entities/seo-snapshot/api', () => ({
    DrizzleSeoSnapshotRepository: class {},
}));
vi.mock('@/entities/news-article/api', () => ({ getNewsList: vi.fn() }));
vi.mock('@/entities/options-chain/server/optionsDataCache', () => ({
    fetchOptionsSnapshot: vi.fn(),
    hasOptionsMarket: vi.fn(),
}));
vi.mock('@/entities/ticker/api', () => ({ isTabAllowedForSymbol: vi.fn() }));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSymbolReportSources } from '../loadSymbolReport';

const NOT_BEFORE = new Date('2026-10-01T00:00:00.000Z');
const row = {
    symbol: 'AAPL',
    generatedAt: new Date('2026-10-07T21:00:00.000Z'),
    tier: 'free',
    result: { summary: 's' },
};

describe('createSymbolReportSources.findSharedTechnical', () => {
    beforeEach(() => {
        findLatestShareable.mockReset();
        findLatestShareable.mockResolvedValue(new Map([['AAPL', row]]));
    });

    it('reads the shareable 1Day technical row of the symbol written in the recipient locale', async () => {
        const found = await createSymbolReportSources().findSharedTechnical(
            'AAPL',
            'ko',
            NOT_BEFORE
        );

        expect(found).toBe(row);
        expect(findLatestShareable).toHaveBeenCalledWith({
            symbols: ['AAPL'],
            timeframe: '1Day',
            tab: 'technical',
            notBefore: NOT_BEFORE,
            locale: 'ko',
        });
    });

    it('queries once per (symbol, locale) for the lifetime of the sources', async () => {
        const sources = createSymbolReportSources();

        await Promise.all([
            sources.findSharedTechnical('AAPL', 'ko', NOT_BEFORE),
            sources.findSharedTechnical('AAPL', 'ko', NOT_BEFORE),
        ]);
        await sources.findSharedTechnical('AAPL', 'en', NOT_BEFORE);
        await sources.findSharedTechnical('MSFT', 'ko', NOT_BEFORE);

        expect(findLatestShareable).toHaveBeenCalledTimes(3);
        expect(
            findLatestShareable.mock.calls.map(([input]) => [
                input.symbols[0],
                input.locale,
            ])
        ).toEqual([
            ['AAPL', 'ko'],
            ['AAPL', 'en'],
            ['MSFT', 'ko'],
        ]);
    });

    it('gives null when the symbol has no row', async () => {
        findLatestShareable.mockResolvedValue(new Map());

        await expect(
            createSymbolReportSources().findSharedTechnical(
                'AAPL',
                'ko',
                NOT_BEFORE
            )
        ).resolves.toBeNull();
    });
});
