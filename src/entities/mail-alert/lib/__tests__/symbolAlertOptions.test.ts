import type { MailAlertChange } from '../../model';
import {
    categoriesFromStored,
    categoriesToStored,
    categoryOfChange,
    categoryOfSignal,
    resolveCategories,
    resolveZones,
    zonesFromStored,
    zonesToStored,
} from '../symbolAlertOptions';

describe('categoriesFromStored / zonesFromStored', () => {
    it('저장된 선택이 없으면(기존 행) undefined라 기본 동작이다', () => {
        expect(categoriesFromStored(null)).toBeUndefined();
        expect(zonesFromStored(null)).toBeUndefined();
        expect(categoriesFromStored({})).toBeUndefined();
        expect(zonesFromStored({})).toBeUndefined();
    });

    it('아는 값만 화면 순서로 남기고 중복과 모르는 값은 버린다', () => {
        expect(
            categoriesFromStored({
                categories: ['bearish', 'trend', 'trend', 'gone', 7],
            })
        ).toEqual(['trend', 'bearish']);
        expect(
            zonesFromStored({ zones: ['GREED', 'FEAR', 'FEAR', 'X'] })
        ).toEqual(['FEAR', 'GREED']);
    });

    it('알아볼 수 있는 값이 하나도 없거나 배열이 아니면 undefined다(알 수 없는 선택이 알림을 끄지 않는다)', () => {
        expect(categoriesFromStored({ categories: ['gone'] })).toBeUndefined();
        expect(categoriesFromStored({ categories: 'trend' })).toBeUndefined();
        expect(zonesFromStored({ zones: [] })).toBeUndefined();
    });

    it('zones 필드는 범주로, categories 필드는 구간으로 읽지 않는다', () => {
        expect(categoriesFromStored({ zones: ['FEAR'] })).toBeUndefined();
        expect(zonesFromStored({ categories: ['trend'] })).toBeUndefined();
    });
});

describe('resolveCategories / resolveZones', () => {
    it('세부 선택이 없으면 다섯 범주 모두와 극단 구간 둘이다', () => {
        expect(resolveCategories(undefined)).toEqual([
            'trend',
            'level',
            'plan',
            'bullish',
            'bearish',
        ]);
        expect(resolveZones(undefined)).toEqual([
            'EXTREME_FEAR',
            'EXTREME_GREED',
        ]);
    });

    it('고른 값은 그대로다', () => {
        expect(resolveCategories(['plan'])).toEqual(['plan']);
        expect(resolveZones(['NEUTRAL'])).toEqual(['NEUTRAL']);
    });
});

describe('categoriesToStored / zonesToStored', () => {
    it('다섯을 모두 고르면 null이다(기존 행과 같은 모양)', () => {
        expect(
            categoriesToStored(['bearish', 'bullish', 'plan', 'level', 'trend'])
        ).toBeNull();
    });

    it('일부만 고르면 화면 순서로 저장한다', () => {
        expect(categoriesToStored(['bearish', 'trend'])).toEqual({
            categories: ['trend', 'bearish'],
        });
    });

    it('극단 둘만 고르면 null이고, 그 밖의 조합은 약한 쪽부터 저장한다', () => {
        expect(zonesToStored(['EXTREME_GREED', 'EXTREME_FEAR'])).toBeNull();
        expect(zonesToStored(['GREED', 'EXTREME_FEAR'])).toEqual({
            zones: ['EXTREME_FEAR', 'GREED'],
        });
        expect(zonesToStored(['EXTREME_FEAR'])).toEqual({
            zones: ['EXTREME_FEAR'],
        });
    });
});

describe('categoryOfChange', () => {
    const changes: readonly [MailAlertChange, string][] = [
        [{ kind: 'trend', from: 'bullish', to: 'bearish' }, 'trend'],
        [
            {
                kind: 'level',
                side: 'support',
                direction: 'down',
                price: 1,
                close: 1,
                analyzedAt: 'x',
            },
            'level',
        ],
        [
            {
                kind: 'plan_zone',
                position: 'in_zone',
                low: 1,
                high: 2,
                close: 1,
                analyzedAt: 'x',
            },
            'plan',
        ],
        [{ kind: 'plan_stopped', stop: 1, close: 1, analyzedAt: 'x' }, 'plan'],
    ];

    it.each(changes)('%o의 범주는 %s다', (change, category) => {
        expect(categoryOfChange(change)).toBe(category);
    });
});

describe('categoryOfSignal', () => {
    it('여섯 신호는 코어 탐지기의 방향대로 매수·매도 범주다', () => {
        expect(categoryOfSignal('golden_cross')).toBe('bullish');
        expect(categoryOfSignal('new_52w_high')).toBe('bullish');
        expect(categoryOfSignal('rsi_oversold')).toBe('bullish');
        expect(categoryOfSignal('death_cross')).toBe('bearish');
        expect(categoryOfSignal('new_52w_low')).toBe('bearish');
        expect(categoryOfSignal('rsi_overbought')).toBe('bearish');
    });

    it('표에 없는 신호(MACD 교차 등)는 방향이 없다', () => {
        expect(categoryOfSignal('macd_bullish_cross')).toBeNull();
    });
});
