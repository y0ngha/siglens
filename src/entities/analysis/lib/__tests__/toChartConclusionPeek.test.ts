import type { FilteredAnalysisResult, Trend } from '@y0ngha/siglens-core';
import { buildFallbackAnalysis } from '../fallbackAnalysis';
import { toChartConclusionPeek } from '../toChartConclusionPeek';

const level = (price: number) => ({ price, reason: 'r' });

function filtered(
    overrides: object = {},
    lockedInfoDepth: FilteredAnalysisResult['lockedInfoDepth'] = []
): FilteredAnalysisResult {
    return {
        result: {
            ...buildFallbackAnalysis(''),
            trend: 'bullish',
            dataAsOf: { close: 100 },
            keyLevels: {
                support: [level(80), level(90)],
                resistance: [level(130), level(110)],
            },
            ...overrides,
        } as FilteredAnalysisResult['result'],
        lockedInfoDepth,
    };
}

describe('toChartConclusionPeek', () => {
    it('현재가에서 가장 가까운 묶음의 가격을 고른다', () => {
        expect(toChartConclusionPeek(filtered())).toEqual({
            trend: 'bullish',
            support: 90,
            resistance: 110,
        });
    });

    it('알 수 없는 추세는 null이다', () => {
        expect(
            toChartConclusionPeek(filtered({ trend: 'sideways' as Trend }))
                .trend
        ).toBeNull();
    });

    it.each([
        ['등급이 가렸으면', filtered({}, ['partial_detail'])],
        ['기준 종가가 없으면', filtered({ dataAsOf: undefined })],
    ])('%s 가격 없이 추세만 준다', (_case, input) => {
        expect(toChartConclusionPeek(input)).toEqual({
            trend: 'bullish',
            support: null,
            resistance: null,
        });
    });
});
