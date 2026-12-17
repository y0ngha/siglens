const {
    mockFindLatestShareable,
    mockStaticSymbolCache,
    mockShorten,
    mockMask,
} = vi.hoisted(() => ({
    mockFindLatestShareable: vi.fn(),
    mockStaticSymbolCache: vi.fn(),
    mockShorten: vi.fn(),
    mockMask: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: {} }),
}));
vi.mock('@/entities/analysis/analysisHistoryRepository', () => ({
    DrizzleAnalysisHistoryRepository: class {
        findLatestShareable = mockFindLatestShareable;
    },
}));
vi.mock('@/entities/analysis/lib/maskShareableResult', () => ({
    maskShareableResultToFree: mockMask,
}));
vi.mock('@/shared/cache/staticSymbolCache', () => ({
    staticSymbolCache: mockStaticSymbolCache,
}));
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForRuntimeDegrade: mockShorten,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SNAPSHOT_MAX_AGE_MS } from '@/entities/seo-snapshot/model';
import { LP_ANALYSIS_SUBJECTS } from '@/views/lp/lib/stockAnalysisContent';
import { loadLpRealAnalyses } from '../loadLpRealAnalyses';

const GENERATED_AT = new Date('2026-12-16T01:12:00.000Z');
const NOW = new Date('2026-12-17T00:00:00.000Z');

/** 회원 등급이 만든 이력 행처럼 가격대(진입·손절·목표)가 든 원본 결과. */
function memberResult(summary = '흐름을 이어가고 있습니다.') {
    return {
        summary,
        trend: 'bullish',
        riskLevel: 'low',
        dataAsOf: {
            barTime: Date.UTC(2026, 11, 15, 5, 0, 0) / 1000,
            close: 100,
        },
        analyzedAt: '2026-12-16T01:10:00.000Z',
        keyLevels: { support: [{ price: 91.23, reason: '지지' }] },
        priceTargets: {
            bullish: { targets: [{ price: 133.7, basis: '목표' }] },
        },
        actionRecommendation: {
            entry: { entryPrices: [{ price: 95.55 }] },
            exit: { stopLoss: { price: 85.44 } },
        },
        patternSummaries: [],
        strategyResults: [],
    };
}

function shareableRow(symbol: string, result: unknown = memberResult()) {
    return { symbol, generatedAt: GENERATED_AT, tier: 'pro', result };
}

function rowsFor(symbols: readonly string[]) {
    return new Map(symbols.map(symbol => [symbol, shareableRow(symbol)]));
}

describe('loadLpRealAnalyses', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: NOW });
        mockFindLatestShareable.mockReset();
        mockShorten.mockReset();
        // 기본은 통과 — 마스킹 자체는 maskShareableResult.test.ts가 검증한다.
        mockMask.mockReset();
        mockMask.mockImplementation((result: unknown) => result);
        // 캐시 경계는 실제 `unstable_cache` 없이 fetcher를 그대로 부른다.
        mockStaticSymbolCache.mockReset();
        mockStaticSymbolCache.mockImplementation(
            (
                _keyParts: readonly string[],
                _scope: string,
                fetcher: () => Promise<unknown>
            ) => fetcher()
        );
        return () => vi.useRealTimers();
    });

    it('reads every subject in one history query: shareable 1Day technical rows within 7 days', async () => {
        mockFindLatestShareable.mockResolvedValue(new Map());
        await loadLpRealAnalyses(21600);
        expect(mockFindLatestShareable).toHaveBeenCalledTimes(1);
        expect(mockFindLatestShareable).toHaveBeenCalledWith({
            symbols: LP_ANALYSIS_SUBJECTS.map(subject => subject.symbol),
            timeframe: '1Day',
            tab: 'technical',
            notBefore: new Date(NOW.getTime() - SNAPSHOT_MAX_AGE_MS),
            locale: 'ko',
        });
    });

    it('does the DB read inside the static cache with the page revalidate', async () => {
        mockFindLatestShareable.mockResolvedValue(
            rowsFor(LP_ANALYSIS_SUBJECTS.map(subject => subject.symbol))
        );
        await loadLpRealAnalyses(21600);
        expect(mockStaticSymbolCache).toHaveBeenCalledTimes(1);
        expect(mockStaticSymbolCache).toHaveBeenCalledWith(
            expect.arrayContaining(['lp-real-analyses']),
            '__LP_STOCK_ANALYSIS__',
            expect.any(Function),
            [],
            21600
        );
    });

    it('returns every card in subject order', async () => {
        mockFindLatestShareable.mockResolvedValue(
            rowsFor(LP_ANALYSIS_SUBJECTS.map(subject => subject.symbol))
        );
        const cards = await loadLpRealAnalyses(21600);
        expect(cards.map(card => card.symbol)).toEqual(
            LP_ANALYSIS_SUBJECTS.map(subject => subject.symbol)
        );
        expect(mockShorten).not.toHaveBeenCalled();
    });

    it('omits a subject without a row and keeps subject order', async () => {
        mockFindLatestShareable.mockResolvedValue(rowsFor(['NVDA']));
        const cards = await loadLpRealAnalyses(21600);
        expect(cards.map(card => card.symbol)).toEqual(['NVDA']);
    });

    it('builds the card from the free-tier-masked result, not the stored one', async () => {
        const masked = memberResult('마스킹된 요약입니다.');
        mockMask.mockReturnValue(masked);
        mockFindLatestShareable.mockResolvedValue(
            new Map([
                [
                    'NVDA',
                    shareableRow('NVDA', memberResult('원본 요약입니다.')),
                ],
            ])
        );
        const cards = await loadLpRealAnalyses(21600);
        expect(mockMask).toHaveBeenCalledWith(
            expect.objectContaining({ summary: '원본 요약입니다.' })
        );
        expect(cards.map(card => card.paragraphs)).toEqual([
            ['마스킹된 요약입니다.'],
        ]);
    });

    it('skips a row whose result is not an object', async () => {
        mockFindLatestShareable.mockResolvedValue(
            new Map([
                ['NVDA', shareableRow('NVDA', 'broken')],
                ['005930.KS', shareableRow('005930.KS')],
            ])
        );
        const cards = await loadLpRealAnalyses(21600);
        expect(cards.map(card => card.symbol)).toEqual(['005930.KS']);
    });

    it('returns [] for an empty read without shortening the revalidate, so the page keeps its 6h ISR', async () => {
        mockFindLatestShareable.mockResolvedValue(new Map());
        await expect(loadLpRealAnalyses(21600)).resolves.toEqual([]);
        expect(mockShorten).not.toHaveBeenCalled();
    });

    it('degrades a thrown read failure to [] and shortens the render revalidate', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        mockStaticSymbolCache.mockRejectedValue(new Error('cache down'));
        await expect(loadLpRealAnalyses(21600)).resolves.toEqual([]);
        expect(mockShorten).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalled();
    });

    it('rethrows Next dynamic-usage control flow instead of degrading', async () => {
        const dynamic = Object.assign(new Error('Dynamic server usage'), {
            digest: 'DYNAMIC_SERVER_USAGE',
        });
        mockStaticSymbolCache.mockRejectedValue(dynamic);
        await expect(loadLpRealAnalyses(21600)).rejects.toBe(dynamic);
        expect(mockShorten).not.toHaveBeenCalled();
    });
});
