import { describe, expect, it } from 'vitest';
import { classifyQuality } from '@/entities/market-expectations/lib/classifyQuality';

const OK = { volume24hUsd: 50_000, openInterest: 100_000, spread: 0.02 };

describe('classifyQuality', () => {
    it('모든 기준을 넘으면 ok다', () => {
        expect(classifyQuality(OK)).toBe('ok');
    });

    it('거래액이 5천 미만이면 thin이다(5천 정각은 ok)', () => {
        expect(classifyQuality({ ...OK, volume24hUsd: 4_999 })).toBe('thin');
        expect(classifyQuality({ ...OK, volume24hUsd: 5_000 })).toBe('ok');
    });

    it('미결제가 2만 미만이면 thin이다(2만 정각은 ok)', () => {
        expect(classifyQuality({ ...OK, openInterest: 19_999 })).toBe('thin');
        expect(classifyQuality({ ...OK, openInterest: 20_000 })).toBe('ok');
    });

    it('호가 차이가 0.06을 넘으면 thin이다(0.06 정각은 ok)', () => {
        expect(classifyQuality({ ...OK, spread: 0.07 })).toBe('thin');
        expect(classifyQuality({ ...OK, spread: 0.06 })).toBe('ok');
    });

    it('값이 없는 항목은 판단하지 않는다', () => {
        expect(
            classifyQuality({
                volume24hUsd: null,
                openInterest: null,
                spread: null,
            })
        ).toBe('ok');
        expect(
            classifyQuality({
                volume24hUsd: 100,
                openInterest: null,
                spread: null,
            })
        ).toBe('thin');
    });
});
