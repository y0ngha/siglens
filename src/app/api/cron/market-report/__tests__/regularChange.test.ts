import type { MarketQuote } from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import { regularChangeIfFresh } from '../regularChange';

const CLOSE_MS = Date.parse('2026-12-09T21:00:00Z');
const quote = (overrides: Partial<MarketQuote> = {}): MarketQuote => ({
    symbol: 'AAPL',
    price: 100,
    changesPercentage: 1.5,
    name: 'Apple',
    timestamp: CLOSE_MS / 1000,
    ...overrides,
});

describe('regularChangeIfFresh', () => {
    it('마감 시각 이후(같은 시각 포함)의 시세는 등락률을 낸다', () => {
        expect(regularChangeIfFresh(quote(), CLOSE_MS)).toBe(1.5);
    });

    it('마감보다 1초라도 앞선 시세는 null이다', () => {
        expect(
            regularChangeIfFresh(
                quote({ timestamp: CLOSE_MS / 1000 - 1 }),
                CLOSE_MS
            )
        ).toBeNull();
    });

    it('시각을 모르면 거르지 않고, 가격이 없거나 시세가 null이면 null이다', () => {
        expect(
            regularChangeIfFresh(quote({ timestamp: undefined }), CLOSE_MS)
        ).toBe(1.5);
        expect(regularChangeIfFresh(quote({ price: 0 }), CLOSE_MS)).toBeNull();
        expect(regularChangeIfFresh(null, CLOSE_MS)).toBeNull();
    });
});
