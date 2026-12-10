import { describe, expect, it } from 'vitest';
import { normalizeClassification } from '../lib/normalizeClassification';

describe('normalizeClassification', () => {
    it('scope가 market이고 키 모양이 맞으면 그대로 둔다', () => {
        expect(
            normalizeClassification({
                scope: 'market',
                topic: 'monetary_policy',
                eventKey: 'fomc-dec-rate-decision',
            })
        ).toEqual({
            scope: 'market',
            topic: 'monetary_policy',
            eventKey: 'fomc-dec-rate-decision',
        });
    });

    it.each(['sector', 'single', null] as const)(
        'scope가 %s이면 사건 키를 버린다',
        scope => {
            expect(
                normalizeClassification({
                    scope,
                    topic: 'other',
                    eventKey: 'fomc-dec',
                }).eventKey
            ).toBeNull();
        }
    );

    it.each([
        ['대문자', 'FOMC-Dec'],
        ['밑줄', 'fomc_dec'],
        ['한글', '연준-결정'],
        ['빈 문자열', '   '],
        ['끝 하이픈', 'fomc-'],
        ['49자', 'a'.repeat(49)],
    ])('사건 키가 %s이면 버린다', (_label, eventKey) => {
        expect(
            normalizeClassification({
                scope: 'market',
                topic: 'fiscal',
                eventKey,
            }).eventKey
        ).toBeNull();
    });

    it('48자 키는 통과하고 앞뒤 공백은 지운다', () => {
        const key = 'a'.repeat(48);
        expect(
            normalizeClassification({
                scope: 'market',
                topic: 'fiscal',
                eventKey: ` ${key} `,
            }).eventKey
        ).toBe(key);
    });

    it('scope·topic은 건드리지 않는다', () => {
        expect(
            normalizeClassification({
                scope: null,
                topic: null,
                eventKey: null,
            })
        ).toEqual({ scope: null, topic: null, eventKey: null });
    });
});
