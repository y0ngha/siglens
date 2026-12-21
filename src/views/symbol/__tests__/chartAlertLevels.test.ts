import { describe, expect, it } from 'vitest';
import type { ConclusionModel } from '@/widgets/analysis/utils/conclusionModel';
import {
    chartAlertLevelsOf,
    chartAlertPricesOf,
} from '../utils/chartAlertLevels';

const price = (value: number) => ({ kind: 'price', price: value }) as const;
const LOCKED = { kind: 'locked' } as const;
const NONE = { kind: 'none' } as const;

function model(partial: Partial<ConclusionModel>): ConclusionModel {
    return {
        trend: 'bullish',
        resistance: NONE,
        support: NONE,
        invalidation: NONE,
        isPlanVoid: false,
        ...partial,
    };
}

describe('chartAlertPricesOf', () => {
    it('모델이 없으면(로딩 중) 모두 null', () => {
        expect(chartAlertPricesOf(null)).toEqual({
            resistance: null,
            support: null,
            invalidation: null,
        });
    });

    it('가격으로 보이는 줄만 값이고, 가려진·없는 줄과 그리지 않는 줄(약세)은 null이다', () => {
        expect(
            chartAlertPricesOf(
                model({
                    resistance: price(190),
                    support: LOCKED,
                    invalidation: null,
                })
            )
        ).toEqual({ resistance: 190, support: null, invalidation: null });
    });
});

describe('chartAlertLevelsOf', () => {
    it('보이는 가격만 카드 순서(저항선, 지지선, 흐름이 깨지는 가격)로 항목이 된다', () => {
        expect(
            chartAlertLevelsOf({
                resistance: 190,
                support: 170,
                invalidation: 160,
            })
        ).toEqual([
            { kind: 'resistance', price: 190 },
            { kind: 'support', price: 170 },
            { kind: 'invalidation', price: 160 },
        ]);
    });

    it('고를 것이 없으면 빈 목록이다', () => {
        expect(
            chartAlertLevelsOf({
                resistance: null,
                support: null,
                invalidation: null,
            })
        ).toEqual([]);
    });

    it('가려진 값은 제외하고 보이는 값만 남긴다', () => {
        expect(
            chartAlertLevelsOf(
                chartAlertPricesOf(
                    model({
                        resistance: LOCKED,
                        support: price(170),
                        invalidation: LOCKED,
                    })
                )
            )
        ).toEqual([{ kind: 'support', price: 170 }]);
    });
});
