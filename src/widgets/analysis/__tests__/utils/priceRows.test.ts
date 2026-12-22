import {
    orderPriceRows,
    priceDistance,
    type PriceRowSlot,
} from '@/widgets/analysis/utils/priceRows';

function slots(
    resistance: number | null,
    current: number | null,
    support: number | null,
    invalidation: number | null
): PriceRowSlot[] {
    return [
        { key: 'resistance', price: resistance },
        { key: 'current', price: current },
        { key: 'support', price: support },
        { key: 'invalidation', price: invalidation },
    ];
}

describe('orderPriceRows', () => {
    it('keeps the default order when prices already descend', () => {
        expect(orderPriceRows(slots(120, 100, 90, 80))).toEqual([
            'resistance',
            'current',
            'support',
            'invalidation',
        ]);
    });

    it('reorders priced rows from the highest price to the lowest', () => {
        expect(orderPriceRows(slots(95, 100, 90, 110))).toEqual([
            'invalidation',
            'current',
            'resistance',
            'support',
        ]);
    });

    it('leaves rows without a price in their slot', () => {
        expect(orderPriceRows(slots(null, 100, 130, null))).toEqual([
            'resistance',
            'support',
            'current',
            'invalidation',
        ]);
    });

    it('keeps the default order for equal prices', () => {
        expect(orderPriceRows(slots(100, 100, 100, null))).toEqual([
            'resistance',
            'current',
            'support',
            'invalidation',
        ]);
    });
});

describe('priceDistance', () => {
    it('reports a price above the current one with one decimal', () => {
        expect(priceDistance(103.1, 100)).toEqual({
            direction: 'above',
            percent: '3.1%',
        });
    });

    it('reports a price below the current one', () => {
        expect(priceDistance(97.6, 100)).toEqual({
            direction: 'below',
            percent: '2.4%',
        });
    });

    it('shows <0.1% for a tiny gap', () => {
        expect(priceDistance(99.95, 100)).toEqual({
            direction: 'below',
            percent: '<0.1%',
        });
    });

    it('returns null for a non-positive current price', () => {
        expect(priceDistance(10, 0)).toBeNull();
    });
});
