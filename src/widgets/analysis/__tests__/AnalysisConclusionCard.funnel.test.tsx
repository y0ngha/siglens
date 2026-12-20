const { seenRef, useSeen } = vi.hoisted(() => {
    const ref = vi.fn();
    return { seenRef: ref, useSeen: vi.fn(() => ref) };
});
vi.mock('@/widgets/analysis/hooks/useFunnelAnalysisSeen', () => ({
    useFunnelAnalysisSeen: useSeen,
}));

import { render } from '@testing-library/react';
import type {
    ActionRecommendation,
    AnalysisResponse,
    ClusteredKeyLevels,
    TierInfoDepth,
} from '@y0ngha/siglens-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AnalysisConclusionCard } from '@/widgets/analysis/sections/AnalysisConclusionCard';

const LEVELS: ClusteredKeyLevels = {
    support: [{ price: 95, reason: 'r', count: 1, sources: [] }],
    resistance: [{ price: 105, reason: 'r', count: 1, sources: [] }],
};
const NO_LEVELS: ClusteredKeyLevels = { support: [], resistance: [] };

function analysisOf(
    trend: string,
    action?: Partial<ActionRecommendation>
): AnalysisResponse {
    return {
        trend,
        actionRecommendation: action === undefined ? undefined : { ...action },
    } as unknown as AnalysisResponse;
}

interface Case {
    status: 'pending' | 'ready';
    analysis: AnalysisResponse;
    keyLevels: ClusteredKeyLevels;
    lockedInfoDepth?: readonly TierInfoDepth[];
}

/** 카드를 그린다. 훅에 넘긴 "셀 수 있는 결과인가"는 마지막 렌더의 인자로 본다. */
function renderCard({ status, analysis, keyLevels, lockedInfoDepth }: Case) {
    render(
        <AnalysisConclusionCard
            symbol="AAPL"
            status={status}
            analysis={analysis}
            keyLevels={keyLevels}
            lockedInfoDepth={lockedInfoDepth}
        />
    );
}

/**
 * `analysis_seen`의 조건 1~3은 카드가 판정해 훅에 넘긴다(4·5와 시행 게이트는 `useFunnelAnalysisSeen` 테스트가 본다).
 */
describe('AnalysisConclusionCard analysis_seen 조건', () => {
    beforeEach(() => {
        useSeen.mockClear();
        seenRef.mockClear();
    });

    it('결과가 있고 잠금이 없고 가격 행이 있으면 셀 수 있다', () => {
        renderCard({
            status: 'ready',
            analysis: analysisOf('bullish', { stopLoss: 88 }),
            keyLevels: LEVELS,
        });
        expect(useSeen).toHaveBeenLastCalledWith(true, 'AAPL');
    });

    it('가격 줄 묶음(dl)에 ref를 붙인다', () => {
        renderCard({
            status: 'ready',
            analysis: analysisOf('bullish'),
            keyLevels: LEVELS,
        });
        expect(
            seenRef.mock.calls.some(
                ([node]) => node instanceof HTMLDListElement
            )
        ).toBe(true);
    });

    it('1. 결과가 오기 전(pending)이면 세지 않는다', () => {
        renderCard({
            status: 'pending',
            analysis: analysisOf('bullish', { stopLoss: 88 }),
            keyLevels: LEVELS,
        });
        expect(useSeen).toHaveBeenLastCalledWith(false, 'AAPL');
    });

    it('2. 잠금 안내를 그리는 카드는 가격이 일부 보여도 세지 않는다', () => {
        renderCard({
            status: 'ready',
            analysis: analysisOf('bullish', { stopLoss: 88 }),
            keyLevels: LEVELS,
            lockedInfoDepth: ['stoploss'],
        });
        expect(useSeen).toHaveBeenLastCalledWith(false, 'AAPL');
    });

    it('3. 가격 값인 행이 하나도 없으면 세지 않는다', () => {
        renderCard({
            status: 'ready',
            analysis: analysisOf('bullish'),
            keyLevels: NO_LEVELS,
        });
        expect(useSeen).toHaveBeenLastCalledWith(false, 'AAPL');
    });

    it('3. 약세라 무효화 행을 그리지 않으면 그 손절은 가격 행이 아니다', () => {
        renderCard({
            status: 'ready',
            analysis: analysisOf('bearish', { stopLoss: 88 }),
            keyLevels: NO_LEVELS,
        });
        expect(useSeen).toHaveBeenLastCalledWith(false, 'AAPL');
    });
});
