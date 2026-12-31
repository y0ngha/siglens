const { mockPeekOptions, mockCacheKeys } = vi.hoisted(() => ({
    mockPeekOptions: vi.fn(async (..._args: unknown[]) => ({})),
    mockCacheKeys: vi.fn(),
}));
vi.mock('next/cache', () => ({
    // identity로 통과 검증하되 키 조각은 기록한다.
    unstable_cache: (fn: (...a: unknown[]) => unknown, keys: string[]) => {
        mockCacheKeys(keys);
        return fn;
    },
}));
vi.mock('@y0ngha/siglens-core', () => ({
    isClaudeAdaptiveModelSpec: (s: { thinkingApi?: string }) =>
        s.thinkingApi === 'adaptive',
    isClaudeBudgetModelSpec: (s: { thinkingApi?: string }) =>
        s.thinkingApi === 'budget',
    isReasoningToggleable: () => true,
    getModelAccess: (m: string) =>
        m === 'claude-opus-5-5' || m === 'gpt-6.2-astra' ? 'byok' : 'free',
    supportsHardOff: () => true,
    resolveReasoningConfig: (
        modes: { off: unknown; on: unknown; default: string },
        r?: boolean
    ) => ((r ?? modes.default === 'on') ? modes.on : modes.off),
    peekAnalysisCache: vi.fn(),
    renderAnalysisMarketContext: (context: unknown) =>
        context === undefined ? '' : JSON.stringify(context),
}));

vi.mock('@/entities/market-expectations/api/resolvePeekMarketOptions', () => ({
    resolvePeekMarketOptions: mockPeekOptions,
}));

import { peekAnalysisCache } from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { peekAnalysisStatic } from '@/entities/analysis/server/peekAnalysisStaticCache';

const PEEK_OPTIONS = {
    marketContext: {
        events: [
            {
                label: 'FOMC 금리 결정',
                at: '2026-12-11T19:00:00.000Z',
                outcomes: [{ name: '동결', prob: 0.9 }],
                sourceKind: 'futures' as const,
            },
        ],
    },
    assetClass: 'equity' as const,
};

const mockPeek = vi.mocked(peekAnalysisCache);

describe('peekAnalysisStatic', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', 'true');
    });
    afterEach(() => vi.unstubAllEnvs());

    it('uses the free-tier peek and returns its data', async () => {
        const cached = {
            result: { summary: 'cached analysis' } as never,
            lockedInfoDepth: [],
        };
        mockPeek.mockResolvedValue(cached);

        const result = await peekAnalysisStatic(
            'AAPL',
            '1Day',
            'AAPL',
            'gemini-3.5-flash-lite',
            'ko',
            'SPY',
            undefined
        );

        expect(result).toBe(cached);
        expect(mockPeek).toHaveBeenCalledWith(
            'AAPL',
            '1Day',
            'AAPL',
            'gemini-3.5-flash-lite',
            false,
            'free',
            undefined,
            undefined,
            'ko',
            { benchmarkSymbol: 'SPY' }
        );
    });

    it('passes a cache miss (null) straight through', async () => {
        mockPeek.mockResolvedValue(null);

        const result = await peekAnalysisStatic(
            'AAPL',
            '1Day',
            undefined,
            'gemini-3.5-flash-lite',
            'ko',
            undefined,
            undefined
        );

        expect(result).toBeNull();
        expect(mockPeek).toHaveBeenCalledWith(
            'AAPL',
            '1Day',
            undefined,
            'gemini-3.5-flash-lite',
            false,
            'free',
            undefined,
            undefined,
            'ko',
            { benchmarkSymbol: undefined }
        );
    });

    it('맥락이 있으면 benchmarkSymbol과 함께 writer와 같은 맥락·자산 종류를 peek 옵션에 싣는다', async () => {
        mockPeek.mockResolvedValue(null);
        mockPeekOptions.mockResolvedValueOnce(PEEK_OPTIONS);

        await peekAnalysisStatic(
            'aapl',
            '1Day',
            undefined,
            'deepseek-v4.1-flash',
            'ko',
            'SPY',
            undefined
        );

        expect(mockPeekOptions).toHaveBeenCalledWith('AAPL');
        expect(mockPeek).toHaveBeenCalledWith(
            'AAPL',
            '1Day',
            undefined,
            'deepseek-v4.1-flash',
            false,
            'free',
            undefined,
            undefined,
            'ko',
            { benchmarkSymbol: 'SPY', ...PEEK_OPTIONS }
        );
    });

    it('캐시 키에 맥락 지문(12자리 hex)을 넣고, 맥락이 바뀌면 지문이 바뀌며, 없으면 빈 문자열이다', async () => {
        mockPeek.mockResolvedValue(null);
        const keyOf = async (): Promise<string[]> => {
            mockCacheKeys.mockClear();
            await peekAnalysisStatic(
                'AAPL',
                '1Day',
                undefined,
                'deepseek-v4.1-flash',
                'ko',
                'SPY',
                undefined
            );
            return mockCacheKeys.mock.lastCall?.[0] as string[];
        };

        const none = await keyOf();
        mockPeekOptions.mockResolvedValueOnce(PEEK_OPTIONS);
        const withContext = await keyOf();
        mockPeekOptions.mockResolvedValueOnce({
            ...PEEK_OPTIONS,
            marketContext: {
                events: [
                    {
                        ...PEEK_OPTIONS.marketContext.events[0],
                        outcomes: [{ name: '인하', prob: 0.9 }],
                    },
                ],
            },
        });
        const changed = await keyOf();

        expect(none.at(-1)).toBe('');
        expect(withContext.at(-1)).toMatch(/^[0-9a-f]{12}$/);
        expect(changed.at(-1)).toMatch(/^[0-9a-f]{12}$/);
        expect(changed.at(-1)).not.toBe(withContext.at(-1));
    });

    it('always peeks the reasoning-OFF key (member-reasoning-toggle spec Part A.4)', async () => {
        mockPeek.mockResolvedValue(null);

        await peekAnalysisStatic(
            'AAPL',
            '1Day',
            undefined,
            'deepseek-v4.1-flash',
            'ko',
            undefined,
            undefined
        );

        expect(mockPeek).toHaveBeenCalledWith(
            'AAPL',
            '1Day',
            undefined,
            'deepseek-v4.1-flash',
            false,
            'free',
            undefined,
            undefined,
            'ko',
            { benchmarkSymbol: undefined }
        );
    });

    it('passes the caller-resolved locale through to peekAnalysisCache', async () => {
        mockPeek.mockResolvedValue(null);

        await peekAnalysisStatic(
            'AAPL',
            '1Day',
            undefined,
            'gemini-3.5-flash-lite',
            'ja',
            undefined,
            undefined
        );

        expect(mockPeek).toHaveBeenCalledWith(
            'AAPL',
            '1Day',
            undefined,
            'gemini-3.5-flash-lite',
            false,
            'free',
            undefined,
            undefined,
            'ja',
            { benchmarkSymbol: undefined }
        );
    });

    it('인자로 받은 benchmarkSymbol을 peek 옵션으로 그대로 넘긴다(writer의 :bm= 키와 맞추기 위해)', async () => {
        mockPeek.mockResolvedValue(null);

        await peekAnalysisStatic(
            '005930.KS',
            '1Day',
            undefined,
            'deepseek-v4.1-flash',
            'ko',
            'KS11',
            undefined
        );

        expect(mockPeek).toHaveBeenCalledWith(
            '005930.KS',
            '1Day',
            undefined,
            'deepseek-v4.1-flash',
            false,
            'free',
            undefined,
            undefined,
            'ko',
            { benchmarkSymbol: 'KS11' }
        );
    });

    it('상품 종류를 peek 옵션과 캐시 키에 넣고, 모르면 다른 키다(writer의 :inst= 키와 맞추기 위해)', async () => {
        mockPeek.mockResolvedValue(null);
        const peekWith = (kind: 'leveraged_etf' | undefined) =>
            peekAnalysisStatic(
                'SOXL',
                '1Day',
                undefined,
                'deepseek-v4.1-flash',
                'ko',
                'SPY',
                kind
            );

        await peekWith('leveraged_etf');
        await peekWith(undefined);

        expect(mockPeek.mock.calls.map(call => call[9])).toEqual([
            { benchmarkSymbol: 'SPY', instrumentKind: 'leveraged_etf' },
            { benchmarkSymbol: 'SPY', instrumentKind: undefined },
        ]);
        const [fund, unknown] = mockCacheKeys.mock.calls
            .map(([keys]) => keys as string[])
            .filter(keys => keys[0] === 'peek-analysis-static');
        expect(fund).toContain('leveraged_etf');
        expect(unknown).not.toEqual(fund);
    });
});
