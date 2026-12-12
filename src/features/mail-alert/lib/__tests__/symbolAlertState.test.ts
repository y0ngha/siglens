import {
    restoreTopic,
    toggledList,
    withCategory,
    withTopic,
    withZone,
    type ReadySymbolAlertState,
} from '../symbolAlertState';

const OFF: ReadySymbolAlertState = {
    status: 'ready',
    owner: 'member',
    maskedEmail: 'm***@example.com',
    signals: false,
    fearGreed: false,
    categories: [],
    fearGreedZones: [],
    portfolio: false,
};

describe('toggledList', () => {
    it('값을 더하거나 빼고 항상 화면 순서로 돌려준다', () => {
        const order = ['a', 'b', 'c'] as const;

        expect(toggledList(order, ['c'], 'a', true)).toEqual(['a', 'c']);
        expect(toggledList(order, ['a', 'c'], 'a', false)).toEqual(['c']);
        expect(toggledList(order, ['a'], 'a', true)).toEqual(['a']);
        expect(toggledList(order, [], 'b', false)).toEqual([]);
    });
});

describe('withCategory', () => {
    it('범주를 켜면 항목이 켜진 것이고, 마지막 범주를 끄면 항목이 꺼진 것이다', () => {
        const on = withCategory(OFF, 'bearish', true);
        expect(on).toMatchObject({ signals: true, categories: ['bearish'] });

        const off = withCategory(on, 'bearish', false);
        expect(off).toMatchObject({ signals: false, categories: [] });
    });

    it('공포 탐욕 쪽 값은 건드리지 않는다', () => {
        const state = {
            ...OFF,
            fearGreed: true,
            fearGreedZones: ['FEAR' as const],
        };

        expect(withCategory(state, 'trend', true)).toMatchObject({
            fearGreed: true,
            fearGreedZones: ['FEAR'],
        });
    });
});

describe('withZone', () => {
    it('구간을 켜면 약한 쪽부터 정렬되고 항목이 켜진 것이다', () => {
        const state = withZone(
            withZone(OFF, 'GREED', true),
            'EXTREME_FEAR',
            true
        );

        expect(state).toMatchObject({
            fearGreed: true,
            fearGreedZones: ['EXTREME_FEAR', 'GREED'],
        });
    });

    it('마지막 구간을 끄면 항목이 꺼진 것이다', () => {
        const state = withZone(withZone(OFF, 'GREED', true), 'GREED', false);

        expect(state).toMatchObject({ fearGreed: false, fearGreedZones: [] });
    });
});

describe('withTopic / restoreTopic', () => {
    it('추세·신호 항목을 켜면 모든 범주, 끄면 빈 선택이다', () => {
        expect(withTopic(OFF, 'signals', true)).toMatchObject({
            signals: true,
            categories: ['trend', 'level', 'plan', 'bullish', 'bearish'],
        });
        expect(
            withTopic(withTopic(OFF, 'signals', true), 'signals', false)
        ).toMatchObject({ signals: false, categories: [] });
    });

    it('공포 탐욕 항목을 켜면 극단 구간 둘, 끄면 빈 선택이고 다른 항목은 그대로다', () => {
        const on = withTopic(
            { ...OFF, signals: true, categories: ['trend'] },
            'fearGreed',
            true
        );

        expect(on).toMatchObject({
            fearGreed: true,
            fearGreedZones: ['EXTREME_FEAR', 'EXTREME_GREED'],
            signals: true,
            categories: ['trend'],
        });
        expect(withTopic(on, 'fearGreed', false)).toMatchObject({
            fearGreed: false,
            fearGreedZones: [],
            categories: ['trend'],
        });
    });

    it('되돌릴 때는 그 항목의 값과 고른 것만 이전으로 되돌리고 다른 항목은 지금 값을 둔다', () => {
        const previous = {
            ...OFF,
            signals: true,
            categories: ['trend' as const],
        };
        const optimistic = withTopic(
            { ...previous, fearGreed: true, fearGreedZones: ['FEAR' as const] },
            'signals',
            false
        );

        expect(restoreTopic(optimistic, previous, 'signals')).toEqual({
            ...previous,
            fearGreed: true,
            fearGreedZones: ['FEAR'],
        });
        expect(restoreTopic(optimistic, previous, 'fearGreed')).toMatchObject({
            signals: false,
            categories: [],
            fearGreed: false,
            fearGreedZones: [],
        });
    });
});
