import { describe, expect, it } from 'vitest';
import type { QuoteRow } from '../model';
import { usablePrice, vixTermShape } from '../lib/volatilityTerm';

function row(symbol: string, price: number): QuoteRow {
    return { symbol, nameKo: symbol, price, changePct: 0, asOf: null };
}

describe('vixTermShape', () => {
    it('3개월물이 높으면 콘탱고, 낮으면 백워데이션이다', () => {
        expect(vixTermShape(15.2, 18.4)).toBe('contango');
        expect(vixTermShape(32.5, 27.1)).toBe('backwardation');
    });

    it('차이가 0.1 안이면 평평하다', () => {
        expect(vixTermShape(20, 20.05)).toBe('flat');
        expect(vixTermShape(20, 19.95)).toBe('flat');
        expect(vixTermShape(20, 20.1)).toBe('contango');
    });
});

describe('usablePrice', () => {
    const rows = [row('^VIX9D', 14.1), row('^VIX3M', 0)];

    it('심볼의 가격을 돌려준다', () => {
        expect(usablePrice(rows, '^VIX9D')).toBe(14.1);
    });

    it('없거나 0이면 null이다', () => {
        expect(usablePrice(rows, '^VIX3M')).toBeNull();
        expect(usablePrice(rows, 'VIX')).toBeNull();
    });
});
