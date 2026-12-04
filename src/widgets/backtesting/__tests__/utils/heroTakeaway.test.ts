import { heroTakeawayCase } from '../../utils/heroTakeaway';
import { BENCHMARKS, makeStats } from '../fixtures/statsFixture';

const statsWith = (
    portfolioReturnPct: number,
    holdReturnPct: number,
    strategyDrawdownPct: number,
    holdDrawdownPct: number
) =>
    makeStats({
        portfolioReturnPct,
        benchmarks: {
            ...BENCHMARKS,
            holdPortfolio: {
                returnPct: holdReturnPct,
                maxDrawdownPct: holdDrawdownPct,
            },
            strategyMarkToMarketMaxDrawdownPct: strategyDrawdownPct,
        },
    });

describe('heroTakeawayCase', () => {
    it('lower return but a smaller drop than holding (the published run)', () => {
        expect(heroTakeawayCase(statsWith(29.1, 44.3, -12.4, -30))).toBe(
            'lowerSmaller'
        );
    });

    it('higher return and a smaller drop', () => {
        expect(heroTakeawayCase(statsWith(50, 44.3, -12.4, -30))).toBe(
            'higherSmaller'
        );
    });

    it('higher return but a larger drop', () => {
        expect(heroTakeawayCase(statsWith(50, 44.3, -35, -30))).toBe(
            'higherLarger'
        );
    });

    it('lower return and a larger drop', () => {
        expect(heroTakeawayCase(statsWith(10, 44.3, -35, -30))).toBe(
            'lowerLarger'
        );
    });

    it('compares the printed one-decimal values: 12.34 vs 12.31 is a tie (both +12.3%) and reads as lower', () => {
        expect(heroTakeawayCase(statsWith(12.34, 12.31, -5, -30))).toBe(
            'lowerSmaller'
        );
    });

    it('compares printed drawdowns: -8.04 vs -8.01 is a tie (both -8.0%) and reads as larger', () => {
        expect(heroTakeawayCase(statsWith(50, 44.3, -8.04, -8.01))).toBe(
            'higherLarger'
        );
    });

    it('does not read a tie in favour of the strategy', () => {
        expect(heroTakeawayCase(statsWith(44.3, 44.3, -30, -30))).toBe(
            'lowerLarger'
        );
    });
});
