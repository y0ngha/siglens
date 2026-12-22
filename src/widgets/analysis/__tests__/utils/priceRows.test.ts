import {
    conclusionPosition,
    orderPriceRows,
    priceDistance,
    pricePosition,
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

describe('pricePosition', () => {
    it.each([
        ['저항선을 넘었다', 111, 110, 100, 'aboveResistance'],
        ['지지선 아래다', 99, 110, 100, 'belowSupport'],
        ['저항선에서 1% 안이다', 109, 110, 90, 'nearResistance'],
        ['지지선에서 1% 안이다', 101, 120, 100, 'nearSupport'],
        ['둘 다 1%보다 멀다', 105, 110, 100, 'between'],
        // 한쪽을 고르면 다른 쪽도 가깝다는 사실이 사라진다.
        ['둘 다 1% 안이다', 100, 100.5, 99.5, 'between'],
        ['저항선만 열려 있다', 100, 110, null, 'belowResistance'],
        ['지지선만 열려 있다', 100, null, 90, 'aboveSupport'],
        ['가격과 저항선이 같다', 110, 110, 90, 'nearResistance'],
    ] as const)('%s', (_name, price, resistance, support, expected) => {
        expect(pricePosition(price, resistance, support)).toBe(expected);
    });

    it('열린 선이 없거나 현재가가 0이면 말하지 않는다', () => {
        expect(pricePosition(100, null, null)).toBeNull();
        expect(pricePosition(0, 110, 90)).toBeNull();
    });
});

describe('conclusionPosition', () => {
    const model = {
        trend: 'neutral',
        resistance: { kind: 'price', price: 110 },
        support: { kind: 'locked' },
        invalidation: null,
        isPlanVoid: false,
    } as const;

    it('잠긴 선은 세지 않는다 — 가려진 값의 위치를 문장이 흘리지 않는다', () => {
        expect(conclusionPosition(model, 100)).toBe('belowResistance');
        expect(
            conclusionPosition(
                { ...model, resistance: { kind: 'locked' } },
                100
            )
        ).toBeNull();
    });

    it('결과나 현재가가 없으면 말하지 않는다', () => {
        expect(conclusionPosition(null, 100)).toBeNull();
        expect(conclusionPosition(model, undefined)).toBeNull();
    });
});
