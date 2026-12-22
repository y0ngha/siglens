import type { HomeCardFacts } from '../homeCardFacts';
import { homeCardSentence } from '../homeCardSentence';

const FACTS: HomeCardFacts = {
    lastClose: 100,
    changePercent: 0,
    recentPercent: 0,
    monthPercent: 0,
    pctFromYearHigh: -20,
    pctAboveYearLow: 20,
    trend: 'neutral',
    signal: null,
    fearGreed: null,
    closes: [],
    averages: null,
};

describe('homeCardSentence', () => {
    it.each([
        ['bullish', 'bullish', 'upBoth'],
        ['neutral', 'bullish', 'longUp'],
        ['bearish', 'bullish', 'longUp'],
        ['bearish', 'bearish', 'downBoth'],
        ['bullish', 'bearish', 'longDown'],
        ['bullish', 'neutral', 'up'],
        ['bearish', null, 'down'],
        ['neutral', null, 'flat'],
    ] as const)('일봉 %s, 주봉 %s이면 흐름은 %s이다', (trend, long, flow) => {
        expect(homeCardSentence(FACTS, trend, long).flow).toBe(flow);
    });

    it.each([
        ['golden_cross', 'goldenCross'],
        ['death_cross', 'deathCross'],
    ] as const)('%s 신호가 있으면 추세보다 먼저 말한다', (signal, flow) => {
        expect(
            homeCardSentence({ ...FACTS, signal }, 'bullish', 'bullish').flow
        ).toBe(flow);
    });

    it.each([
        [{ recentPercent: 13.6 }, { kind: 'recentUp', percent: 14 }, 5],
        [
            { recentPercent: -5, monthPercent: 40 },
            { kind: 'recentDown', percent: 5 },
            5,
        ],
        [
            { recentPercent: 4.9, monthPercent: 44 },
            { kind: 'monthUp', percent: 44 },
            21,
        ],
        [{ monthPercent: -8 }, { kind: 'monthDown', percent: 8 }, 21],
        [{ pctFromYearHigh: -2 }, { kind: 'nearHigh' }, 0],
        [{ pctAboveYearLow: 2 }, { kind: 'nearLow' }, 0],
        [{ recentPercent: null, monthPercent: null }, { kind: 'steady' }, 0],
    ])('%o이면 움직임은 %o이다', (overrides, move, highlightBars) => {
        expect(
            homeCardSentence({ ...FACTS, ...overrides }, 'neutral', null)
        ).toMatchObject({ move, highlightBars });
    });
});
