import { describe, expect, it } from 'vitest';
import { buildExpectationsDisplay } from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import { displayFactsOf } from '@/entities/market-expectations/lib/displayFacts';
import { fullInput } from '../fixtures/displayFixtures';

const NONE = {
    hasFutures: false,
    hasRatePredictions: false,
    hasMacro: false,
    hasPredictions: false,
    hasFuturesWeekAgo: false,
    hasWeekAgo: false,
};

describe('displayFactsOf', () => {
    it('값이 없으면 아무것도 약속할 수 없다', () => {
        expect(displayFactsOf(null)).toEqual(NONE);
        expect(
            displayFactsOf(
                buildExpectationsDisplay(fullInput({ latest: {}, zqRaw: null }))
            )
        ).toEqual(NONE);
    });

    it('선물 줄, 예측시장 줄, 물가·고용 구역이 있으면 각각 참이고 1주 전 값은 없다', () => {
        expect(displayFactsOf(buildExpectationsDisplay(fullInput()))).toEqual({
            hasFutures: true,
            hasRatePredictions: true,
            hasMacro: true,
            hasPredictions: true,
            hasFuturesWeekAgo: false,
            hasWeekAgo: false,
        });
    });

    it('선물 원본이 없으면 선물 줄이 없다', () => {
        const facts = displayFactsOf(
            buildExpectationsDisplay(fullInput({ zqRaw: null }))
        );

        expect(facts.hasFutures).toBe(false);
        expect(facts.hasRatePredictions).toBe(true);
    });

    it('예측시장 줄의 1주 전 값은 선물 줄의 1주 전 값과 따로 센다', () => {
        const facts = displayFactsOf(
            buildExpectationsDisplay(
                fullInput({
                    weekAgo: {
                        'fomc:2027-01-27': [
                            {
                                source: 'kalshi',
                                scalar: null,
                                outcomes: [
                                    { key: 'H0', label: 'Hold', prob: 0.5 },
                                ],
                            },
                        ],
                    },
                })
            )
        );

        expect(facts.hasWeekAgo).toBe(true);
        expect(facts.hasFuturesWeekAgo).toBe(false);
    });

    it('스칼라 줄의 1주 전 값도 1주 전 값으로 센다', () => {
        const facts = displayFactsOf(
            buildExpectationsDisplay(
                fullInput({
                    weekAgo: {
                        'fred:T10YIE': [
                            {
                                source: 'fred',
                                outcomes: null,
                                scalar: { value: 2.2, unit: 'percent' },
                            },
                        ],
                    },
                })
            )
        );

        expect(facts.hasWeekAgo).toBe(true);
        expect(facts.hasFuturesWeekAgo).toBe(false);
    });
});
