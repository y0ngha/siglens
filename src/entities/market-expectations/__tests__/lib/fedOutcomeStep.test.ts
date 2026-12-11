import { describe, expect, it } from 'vitest';
import {
    fedOutcomeOrder,
    readFedOutcomeStep,
} from '@/entities/market-expectations/lib/fedOutcomeStep';

describe('readFedOutcomeStep', () => {
    it.each([
        ['H0', 'Hold', { steps: 0, over: false }],
        ['H25', 'Hike 25bps', { steps: 1, over: false }],
        ['H26', 'Hike >25bps', { steps: 2, over: true }],
        ['C25', 'Cut 25bps', { steps: -1, over: false }],
        ['C26', 'Cut >25bps', { steps: -2, over: true }],
        ['h25', null, { steps: 1, over: false }],
    ])('Kalshi 키 %s를 읽는다', (key, label, expected) => {
        expect(readFedOutcomeStep({ key, label })).toEqual(expected);
    });

    it.each([
        ['HOLD', 'Maintain current rate', { steps: 0, over: false }],
        ['H25', 'Hike 1-25bps', { steps: 1, over: false }],
        ['H25P', 'Hike more than 25bps', { steps: 2, over: true }],
        ['C25', 'Cut 1-25bps', { steps: -1, over: false }],
        ['C25P', 'Cut more than 25bps', { steps: -2, over: true }],
        ['hold', null, { steps: 0, over: false }],
    ])(
        '중앙은행(한국은행·일본은행·ECB) 키 %s를 읽는다',
        (key, label, expected) => {
            expect(readFedOutcomeStep({ key, label })).toEqual(expected);
        }
    );

    it.each([
        ['No change', { steps: 0, over: false }],
        ['25 bps decrease', { steps: -1, over: false }],
        ['50+ bps decrease', { steps: -2, over: true }],
        ['25 bps increase', { steps: 1, over: false }],
        ['50+ bps hike', { steps: 2, over: true }],
    ])('Polymarket 이름 %s를 읽는다', (label, expected) => {
        expect(readFedOutcomeStep({ key: '12345', label })).toEqual(expected);
    });

    it('못 읽는 이름은 null이라 화면이 출처 이름을 그대로 보인다', () => {
        expect(readFedOutcomeStep({ key: '999', label: 'Other' })).toBeNull();
        expect(readFedOutcomeStep({ key: '999', label: null })).toBeNull();
    });
});

describe('fedOutcomeOrder', () => {
    it('인하부터 인상 순이고 같은 칸이면 "이상"이 더 먼 쪽이다', () => {
        const ordered = [
            { steps: 1, over: false },
            { steps: -2, over: true },
            { steps: 2, over: true },
            { steps: 0, over: false },
            { steps: -1, over: false },
        ].toSorted((a, b) => fedOutcomeOrder(a) - fedOutcomeOrder(b));

        expect(
            ordered.map(step => `${step.steps}${step.over ? '+' : ''}`)
        ).toEqual(['-2+', '-1', '0', '1', '2+']);
    });
});
