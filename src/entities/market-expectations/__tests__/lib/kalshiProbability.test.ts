import { describe, expect, it } from 'vitest';
import {
    kalshiSpread,
    kalshiYesProbability,
} from '@/entities/market-expectations/lib/kalshiProbability';
import type { KalshiMarket } from '@/shared/api/kalshi/kalshi.types';

function market(overrides: Partial<KalshiMarket>): KalshiMarket {
    return {
        ticker: 'KXTEST-26DEC-T1',
        title: 't',
        yesSubTitle: 'Above 1',
        strikeType: 'greater',
        floorStrike: 1,
        capStrike: null,
        yesBid: null,
        yesAsk: null,
        lastPrice: null,
        volume24h: null,
        openInterest: null,
        status: 'active',
        closeTime: null,
        ...overrides,
    };
}

describe('kalshiSpread', () => {
    it('매도호가 − 매수호가다', () => {
        expect(
            kalshiSpread(market({ yesBid: 0.66, yesAsk: 0.67 }))
        ).toBeCloseTo(0.01);
    });

    it('한쪽 호가가 없거나 호가가 거꾸로면 null이다', () => {
        expect(kalshiSpread(market({ yesBid: 0.5, yesAsk: null }))).toBeNull();
        expect(kalshiSpread(market({ yesBid: null, yesAsk: 0.5 }))).toBeNull();
        expect(kalshiSpread(market({ yesBid: 0.6, yesAsk: 0.5 }))).toBeNull();
    });
});

describe('kalshiYesProbability', () => {
    it('호가 차이가 0.05 이하면 중간값이다(마지막 체결가와 달라도)', () => {
        expect(
            kalshiYesProbability(
                market({ yesBid: 0.66, yesAsk: 0.67, lastPrice: 0.5 })
            )
        ).toBeCloseTo(0.665);
    });

    it('호가 차이가 정확히 0.05여도 중간값이다(경계 포함)', () => {
        expect(
            kalshiYesProbability(
                market({ yesBid: 0.5, yesAsk: 0.55, lastPrice: 0.9 })
            )
        ).toBeCloseTo(0.525);
    });

    it('호가 차이가 0.05를 넘으면 마지막 체결가다', () => {
        expect(
            kalshiYesProbability(
                market({ yesBid: 0.7, yesAsk: 0.77, lastPrice: 0.86 })
            )
        ).toBe(0.86);
    });

    it('넓은 호가에 체결도 없으면 중간값으로 메우지 않고 null이다', () => {
        expect(
            kalshiYesProbability(
                market({ yesBid: 0.73, yesAsk: 0.81, lastPrice: null })
            )
        ).toBeNull();
    });

    it('호가가 없으면 마지막 체결가, 둘 다 없으면 null이다', () => {
        expect(kalshiYesProbability(market({ lastPrice: 0.3 }))).toBe(0.3);
        expect(kalshiYesProbability(market({}))).toBeNull();
    });
});
