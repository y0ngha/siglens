import {
    calculateIndicators,
    type Bar,
    type BarsData,
} from '@y0ngha/siglens-core';
import { buildHomeCardFacts } from '../homeCardFacts';

/** 3개월치 일봉 수. */
const THREE_MONTHS = 63;
const DAY_SECONDS = 86_400;

function barsOf(closes: readonly number[]): BarsData {
    const bars: Bar[] = closes.map((close, index) => ({
        time: 1_700_000_000 + index * DAY_SECONDS,
        open: close,
        high: close * 1.01,
        low: close * 0.99,
        close,
        volume: 1_000,
    }));
    return { bars, indicators: calculateIndicators(bars) };
}

describe('buildHomeCardFacts', () => {
    it('봉이 모자라면 null이다', () => {
        expect(buildHomeCardFacts(barsOf([100]))).toBeNull();
    });

    it('5일과 한 달 등락, 1년 고점 거리를 종가로 계산하고 차트는 3개월만 싣는다', () => {
        const closes = Array.from({ length: 300 }, () => 100);
        closes[closes.length - 1] = 110;
        const facts = buildHomeCardFacts(barsOf(closes));
        expect(facts).toMatchObject({ lastClose: 110 });
        expect(facts?.recentPercent).toBeCloseTo(10);
        expect(facts?.monthPercent).toBeCloseTo(10);
        expect(facts?.pctFromYearHigh).toBeLessThanOrEqual(0);
        expect(facts?.closes).toHaveLength(THREE_MONTHS);
    });

    it('한 달 치가 없으면 그 등락은 null이다', () => {
        const facts = buildHomeCardFacts(barsOf([100, 101, 102]));
        expect(facts).toMatchObject({
            recentPercent: null,
            monthPercent: null,
        });
    });

    it('50일 평균이 200일 평균을 막 넘으면 골든크로스를 고르고 두 평균선을 싣는다', () => {
        // 길게 내리다 끝에서 급히 올라 마지막 며칠에 평균이 만나게 한다.
        const falling = Array.from({ length: 260 }, (_, i) => 200 - i * 0.3);
        const found = Array.from({ length: 80 }, (_, i) => i + 1)
            .map(days =>
                buildHomeCardFacts(
                    barsOf([
                        ...falling,
                        ...Array.from(
                            { length: days },
                            (_, i) => 122 + (i + 1) * 3
                        ),
                    ])
                )
            )
            .find(facts => facts?.signal === 'golden_cross');
        expect(found?.averages?.fast).toHaveLength(THREE_MONTHS);
        expect(found?.averages?.slow).toHaveLength(THREE_MONTHS);
    });
});
