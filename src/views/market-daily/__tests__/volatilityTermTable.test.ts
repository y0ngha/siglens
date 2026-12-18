import { describe, expect, it } from 'vitest';
import type { QuoteRow } from '@/entities/market-article/model';
import { optionExpiryNote } from '../lib/optionExpiryNote';
import {
    volatilityTermShapeNote,
    volatilityTermTable,
} from '../lib/volatilityTermTable';

const row = (symbol: string, price: number): QuoteRow => ({
    symbol,
    nameKo: symbol,
    price,
    changePct: 0,
    asOf: null,
});

const SHAPE_TEXTS = {
    contango: 'contango',
    backwardation: 'backwardation',
    flat: 'flat',
};

describe('volatilityTermTable', () => {
    const indices = [row('GSPC', 6800), row('VIX', 15)];

    it('9일물·30일물·3개월물 순서로 놓고 30일물 이름을 바꾼다', () => {
        const table = volatilityTermTable(
            indices,
            [row('^VIX3M', 18), row('^VIX9D', 13)],
            'VIX 30D'
        );

        expect(table?.rows.map(r => r.nameKo)).toEqual([
            '^VIX9D',
            'VIX 30D',
            '^VIX3M',
        ]);
        expect(table?.shape).toBe('contango');
        expect(volatilityTermShapeNote(table, SHAPE_TEXTS)).toBe('contango');
    });

    it('3개월물이 없으면 모양 없이 남은 줄만 둔다', () => {
        const table = volatilityTermTable(
            indices,
            [row('^VIX9D', 13)],
            'VIX 30D'
        );

        expect(table?.rows).toHaveLength(2);
        expect(table?.shape).toBeNull();
        expect(volatilityTermShapeNote(table, SHAPE_TEXTS)).toBeNull();
    });

    it('기간구조 줄이 없으면 표도 문장도 없다', () => {
        expect(volatilityTermTable(indices, undefined, 'VIX 30D')).toBeNull();
        expect(volatilityTermTable(indices, [], 'VIX 30D')).toBeNull();
        expect(volatilityTermShapeNote(null, SHAPE_TEXTS)).toBeNull();
    });
});

describe('optionExpiryNote', () => {
    const texts = { monthly: 'monthly', quarterly: 'quarterly' };

    it('만기 종류에 맞는 문구를 고르고, 만기일이 아니면 null이다', () => {
        expect(optionExpiryNote('quarterly', texts)).toBe('quarterly');
        expect(optionExpiryNote('monthly', texts)).toBe('monthly');
        expect(optionExpiryNote(undefined, texts)).toBeNull();
    });
});
