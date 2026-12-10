import { describe, expect, it } from 'vitest';
import { mapZqCurve } from '@/entities/market-expectations/lib/mapZqCurve';
import type { ZqRaw } from '@/entities/market-expectations/model';

const RAW: ZqRaw = {
    asOf: '2026-12-10T15:00:00.000Z',
    contracts: [
        {
            symbol: 'ZQF27.CBT',
            month: '2027-01',
            price: 96.285,
            volume: 20_000,
            asOf: '2026-12-10T20:59:00.000Z',
        },
        {
            symbol: 'ZQG27.CBT',
            month: '2027-02',
            price: 96.23,
            volume: null,
            asOf: '2026-12-10T20:59:00.000Z',
        },
    ],
    missing: ['2028-01'],
};

describe('mapZqCurve', () => {
    const items = mapZqCurve(RAW);

    it('월물마다 스칼라 기대 하나를 만든다', () => {
        expect(items.map(item => item.subject)).toEqual([
            'zq:2027-01',
            'zq:2027-02',
        ]);
    });

    it('가격을 확률로 바꾸지 않고 그대로 싣는다', () => {
        expect(items[0]).toMatchObject({
            family: 'policy_rate',
            source: 'zq',
            sourceKind: 'futures',
            outcomes: null,
            scalar: { value: 96.285, unit: 'price' },
            sourceRef: 'ZQF27.CBT',
        });
    });

    it('받은 시각은 원본의 asOf를 따른다(마지막 정상 원본이어도 원래 시각)', () => {
        expect(items.every(item => item.asOf === RAW.asOf)).toBe(true);
    });

    it('빈 곡선은 빈 목록이다', () => {
        expect(mapZqCurve({ ...RAW, contracts: [] })).toEqual([]);
    });
});
