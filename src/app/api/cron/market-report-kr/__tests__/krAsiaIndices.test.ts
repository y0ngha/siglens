import type { MarketQuote } from '@y0ngha/siglens-core';
import {
    ASIA_INDEX_PROVIDER_SYMBOLS,
    isBeforeAsiaClose,
    toAsiaIndexRows,
} from '../krAsiaIndices';

// 2026-12-11 15:30 KST = 06:30 UTC.
const SESSION_SEC = Date.parse('2026-12-11T06:30:00Z') / 1000;

function quote(symbol: string, overrides: Partial<MarketQuote> = {}) {
    return {
        symbol,
        name: symbol,
        price: 100,
        changesPercentage: 1.25,
        timestamp: SESSION_SEC,
        ...overrides,
    };
}

describe('toAsiaIndexRows', () => {
    it('목록 순서대로 그 세션 날짜에 체결된 지수만 행으로 만든다', () => {
        const quotes = new Map<string, MarketQuote | null>([
            ['^HSI', quote('^HSI')],
            ['^N225', quote('^N225', { price: 38_512.4 })],
            // 대만은 전날 시세(휴장일)다.
            ['^TWII', quote('^TWII', { timestamp: SESSION_SEC - 86_400 })],
            ['000001.SS', null],
        ]);

        expect(toAsiaIndexRows(quotes, '2026-12-11')).toEqual([
            {
                symbol: '^N225',
                nameKo: '닛케이 225',
                price: 38_512.4,
                changePct: 1.25,
                asOf: '2026-12-11T06:30:00.000Z',
            },
            {
                symbol: '^HSI',
                nameKo: '항셍',
                price: 100,
                changePct: 1.25,
                asOf: '2026-12-11T06:30:00.000Z',
            },
        ]);
    });

    it('시각이 없거나 가격이 0 이하인 시세는 뺀다', () => {
        const quotes = new Map<string, MarketQuote | null>([
            ['^N225', quote('^N225', { timestamp: undefined })],
            ['^HSI', quote('^HSI', { price: 0 })],
        ]);

        expect(toAsiaIndexRows(quotes, '2026-12-11')).toEqual([]);
    });

    it('부를 심볼은 표 순서의 네 지수다', () => {
        expect(ASIA_INDEX_PROVIDER_SYMBOLS).toEqual([
            '^N225',
            '^TWII',
            '000001.SS',
            '^HSI',
        ]);
    });
});

describe('isBeforeAsiaClose', () => {
    const row = (symbol: string, asOf: string | null) => ({
        symbol,
        nameKo: symbol,
        price: 100,
        changePct: 0,
        asOf,
    });

    it('항셍 16:00 KST 체결은 17:10 마감 전이라 장중이다', () => {
        const hangSeng = row('^HSI', '2026-12-11T07:00:00.000Z');

        expect(isBeforeAsiaClose(hangSeng)).toBe(true);
    });

    it('닛케이 15:30 KST 체결은 마감 시각이라 장중이 아니다', () => {
        const nikkei = row('^N225', '2026-12-11T06:30:00.000Z');

        expect(isBeforeAsiaClose(nikkei)).toBe(false);
    });

    it('목록 밖 심볼이나 시각 없는 행은 장중으로 보지 않는다', () => {
        expect([
            isBeforeAsiaClose(row('^GSPC', '2026-12-11T01:00:00.000Z')),
            isBeforeAsiaClose(row('^HSI', null)),
        ]).toEqual([false, false]);
    });
});
