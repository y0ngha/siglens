import { describe, expect, it } from 'vitest';
import type { YahooChartQuote } from '@/shared/api/yahoo/yahooChartQuote';
import {
    VOLATILITY_TERM_SERIES,
    toVolatilityTermRows,
} from '../volatilityTerm';

const quote = (overrides: Partial<YahooChartQuote> = {}): YahooChartQuote => ({
    price: 17.236,
    changePct: 1.004,
    timeIso: '2026-12-09T21:15:00.000Z',
    ...overrides,
});

describe('toVolatilityTermRows', () => {
    it('9일물·3개월물을 표 순서대로 소수 둘째 자리까지 싣는다', () => {
        const rows = toVolatilityTermRows(
            new Map([
                ['^VIX3M', quote()],
                ['^VIX9D', quote({ price: 13.1, changePct: -2.345 })],
            ])
        );

        expect(rows.map(row => row.symbol)).toEqual(
            VOLATILITY_TERM_SERIES.map(({ symbol }) => symbol)
        );
        expect(rows[0]).toMatchObject({ price: 13.1, changePct: -2.35 });
        expect(rows[1]).toEqual({
            symbol: '^VIX3M',
            nameKo: VOLATILITY_TERM_SERIES[1].nameKo,
            price: 17.24,
            changePct: 1,
            asOf: '2026-12-09T21:15:00.000Z',
        });
    });

    it.each([
        ['시세가 없다', undefined],
        ['시세가 null이다', null],
        ['가격이 0이다', quote({ price: 0 })],
        ['등락률을 못 구했다', quote({ changePct: null })],
    ])('%s면 그 줄을 뺀다', (_label, vix9d) => {
        const quotes = new Map<string, YahooChartQuote | null>([
            ['^VIX3M', quote()],
        ]);
        if (vix9d !== undefined) quotes.set('^VIX9D', vix9d);

        expect(toVolatilityTermRows(quotes).map(row => row.symbol)).toEqual([
            '^VIX3M',
        ]);
    });
});
