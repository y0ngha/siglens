import { describe, expect, it } from 'vitest';
import { isSensitiveQuestion } from '@/entities/market-expectations/lib/sensitiveQuestion';

describe('isSensitiveQuestion', () => {
    it.each([
        'Will the U.S. invade Iran before 2027?',
        'Russian invasion of Estonia in 2026?',
        'Will Israel carry out a nuclear strike on Iran?',
        'Will the leader be assassinated before 2027?',
        'Will a terrorist attack hit Paris in 2026?',
        'Military strike on Venezuela by March?',
        'Will the president die in office in 2026?',
        'Coup in Country X in 2026?',
    ])('폭력·인명 질문 "%s"은 걸러진다', question => {
        expect(isSensitiveQuestion(question)).toBe(true);
    });

    it.each([
        'Government shutdown on Dec 12, 2026?',
        'Will the U.S. and Iran reach a nuclear energy deal?',
        'Iran ceasefire by March 31?',
        'New tariffs on China before 2027?',
        'Will Ukraine and Russia sign a peace deal?',
    ])('평범한 질문 "%s"은 걸러지지 않는다', question => {
        expect(isSensitiveQuestion(question)).toBe(false);
    });

    it('질문이 없으면 걸러지지 않는다', () => {
        expect(isSensitiveQuestion(null)).toBe(false);
    });
});
