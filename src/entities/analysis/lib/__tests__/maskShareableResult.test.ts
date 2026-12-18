import { maskShareableResultToFree } from '@/entities/analysis/lib/maskShareableResult';

/** 회원 등급이 만든 이력 행처럼 진입·손절·목표가를 담은 원본 결과. */
function memberResult() {
    return {
        summary: '요약입니다.',
        trend: 'bullish',
        riskLevel: 'low',
        dataAsOf: { barTime: 1_790_000_000, close: 100 },
        keyLevels: {
            support: [{ price: 90, reason: '지지' }],
            resistance: [{ price: 120, reason: '저항' }],
        },
        priceTargets: {
            bullish: { targets: [{ price: 130, basis: '목표' }] },
            bearish: { targets: [] },
        },
        actionRecommendation: {
            entry: { recommendation: 'enter', entryPrices: [{ price: 95 }] },
            exit: { stopLoss: { price: 85 } },
        },
        patternSummaries: [],
        strategyResults: [],
        analyzedAt: '2026-12-01T00:00:00.000Z',
    };
}

describe('maskShareableResultToFree', () => {
    it('진입·손절·목표 가격대를 비우고 요약·추세·기준 시점은 남긴다', () => {
        const masked = maskShareableResultToFree(memberResult());

        expect(masked).toMatchObject({
            summary: '요약입니다.',
            trend: 'bullish',
            dataAsOf: { barTime: 1_790_000_000, close: 100 },
            analyzedAt: '2026-12-01T00:00:00.000Z',
            keyLevels: null,
            priceTargets: null,
            actionRecommendation: { entry: null, exit: null },
        });
        expect(JSON.stringify(masked)).not.toMatch(/"(entryPrices|stopLoss)"/);
    });

    it.each([null, undefined, 'text', 42, [memberResult()]])(
        '객체가 아닌 값(%s)은 null이다',
        value => {
            expect(maskShareableResultToFree(value)).toBeNull();
        }
    );
});
