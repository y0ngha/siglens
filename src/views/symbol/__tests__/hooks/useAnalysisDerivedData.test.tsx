import { renderHook } from '@testing-library/react';
import type {
    AnalysisResponse,
    Bar,
    ClusteredKeyLevels,
    ReconciledActionLineData,
    ValidatedActionPrices,
} from '@y0ngha/siglens-core';
import { useAnalysisDerivedData } from '@/views/symbol/hooks/useAnalysisDerivedData';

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
    validateKeyLevels: vi.fn((kl: unknown) => kl ?? []),
    clusterKeyLevels: vi.fn(
        (_validated: unknown, _close: unknown) =>
            ({
                support: [{ price: 100, strength: 2 }],
                resistance: [{ price: 200, strength: 3 }],
                poc: undefined,
            }) as unknown as ClusteredKeyLevels
    ),
    validateActionPrices: vi.fn(
        (ar: unknown) =>
            (ar ? { entry: 150 } : undefined) as unknown as
                | ValidatedActionPrices
                | undefined
    ),
    extractReconciledActionLines: vi.fn(
        (ar: unknown) =>
            (ar ? { lines: [] } : undefined) as unknown as
                | ReconciledActionLineData
                | undefined
    ),
}));

const makeBars = (count: number): Bar[] =>
    Array.from({ length: count }, (_, i) => ({
        time: 1000 + i,
        open: 100 + i,
        high: 110 + i,
        low: 90 + i,
        close: 105 + i,
        volume: 1000,
    })) as unknown as Bar[];

const ANALYSIS = {
    keyLevels: [{ price: 100 }],
    actionRecommendation: { entry: 150 },
} as unknown as AnalysisResponse;

describe('useAnalysisDerivedData', () => {
    it('returns clustered key levels from bars', () => {
        const bars = makeBars(3);
        const { result } = renderHook(() =>
            useAnalysisDerivedData(ANALYSIS, bars)
        );

        expect(result.current.clusteredKeyLevels.support).toHaveLength(1);
        expect(result.current.clusteredKeyLevels.resistance).toHaveLength(1);
    });

    it('returns empty key levels when bars are empty', () => {
        const { result } = renderHook(() =>
            useAnalysisDerivedData(ANALYSIS, [])
        );

        expect(result.current.clusteredKeyLevels.support).toEqual([]);
        expect(result.current.clusteredKeyLevels.resistance).toEqual([]);
        expect(result.current.clusteredKeyLevels.poc).toBeUndefined();
    });

    it('returns validated action prices', () => {
        const bars = makeBars(1);
        const { result } = renderHook(() =>
            useAnalysisDerivedData(ANALYSIS, bars)
        );

        expect(result.current.validatedActionPrices).toEqual({ entry: 150 });
    });

    it('returns undefined action prices when actionRecommendation is null', () => {
        const noAction = {
            ...ANALYSIS,
            actionRecommendation: null,
        } as unknown as AnalysisResponse;
        const bars = makeBars(1);
        const { result } = renderHook(() =>
            useAnalysisDerivedData(noAction, bars)
        );

        expect(result.current.validatedActionPrices).toBeUndefined();
    });

    it('returns reconciled action lines', () => {
        const bars = makeBars(1);
        const { result } = renderHook(() =>
            useAnalysisDerivedData(ANALYSIS, bars)
        );

        expect(result.current.reconciledActionLines).toBeDefined();
    });

    it('약세 추세면 매수 계획 가격선(진입·청산·손절과 보정선)을 싣지 않는다', () => {
        // 요약 카드의 무효화 기준과 같은 판정이다. 비면 차트 가격선과 작도 메뉴 항목이 함께 빠진다.
        const bearish = {
            ...ANALYSIS,
            trend: 'bearish',
        } as unknown as AnalysisResponse;
        const { result } = renderHook(() =>
            useAnalysisDerivedData(bearish, makeBars(1))
        );

        expect(result.current.validatedActionPrices).toBeUndefined();
        expect(result.current.reconciledActionLines).toBeUndefined();
        // 키 레벨(지지·저항)은 추세와 무관하게 그대로 그린다.
        expect(result.current.clusteredKeyLevels.support).toHaveLength(1);
    });
});
