import type { MarketQuote } from '@y0ngha/siglens-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    KR_ARTICLE_STOCKS,
    readStockMoves,
    resolveArticleStocks,
    toStockMoveRows,
    US_ARTICLE_STOCKS,
} from '../articleStocks';

const SESSION_SEC = Date.parse('2026-12-09T21:00:00Z') / 1000;

function quote(
    symbol: string,
    overrides: Partial<MarketQuote> = {}
): MarketQuote {
    return {
        symbol,
        name: symbol,
        price: 182.404,
        changesPercentage: 1.236,
        timestamp: SESSION_SEC,
        ...overrides,
    };
}

const STOCKS = [
    { symbol: 'AAPL', nameKo: '애플' },
    { symbol: 'MSFT', nameKo: '마이크로소프트' },
    { symbol: 'NVDA', nameKo: '엔비디아' },
];

describe('articleStocks 목록', () => {
    it('미국 12종목·한국 10종목이 모두 마켓 페이지 목록에 있다', () => {
        expect({
            us: US_ARTICLE_STOCKS.length,
            kr: KR_ARTICLE_STOCKS.length,
            usHasNames: US_ARTICLE_STOCKS.every(stock => stock.nameKo !== ''),
            krHasNames: KR_ARTICLE_STOCKS.every(stock => stock.nameKo !== ''),
        }).toEqual({ us: 12, kr: 10, usHasNames: true, krHasNames: true });
    });

    it('목록에 없는 심볼은 빼고 순서는 심볼 목록 순서를 따른다', () => {
        expect(
            resolveArticleStocks(
                ['MSFT', 'NOPE', 'AAPL'],
                [
                    { symbol: 'AAPL', koreanName: '애플', sectorSymbol: 'XLK' },
                    {
                        symbol: 'MSFT',
                        koreanName: '마이크로소프트',
                        sectorSymbol: 'XLK',
                    },
                ]
            )
        ).toEqual([
            { symbol: 'MSFT', nameKo: '마이크로소프트' },
            { symbol: 'AAPL', nameKo: '애플' },
        ]);
    });
});

describe('toStockMoveRows', () => {
    it('세션 시세만 소수 둘째 자리로 반올림해 종목 순서대로 싣는다', () => {
        const quotes = new Map<string, MarketQuote | null>([
            ['NVDA', quote('NVDA', { price: 140.5, changesPercentage: -2 })],
            ['AAPL', quote('AAPL')],
            ['MSFT', null],
        ]);

        expect(toStockMoveRows(STOCKS, quotes, () => true)).toEqual([
            {
                symbol: 'AAPL',
                nameKo: '애플',
                price: 182.4,
                changePct: 1.24,
                asOf: '2026-12-09T21:00:00.000Z',
            },
            {
                symbol: 'NVDA',
                nameKo: '엔비디아',
                price: 140.5,
                changePct: -2,
                asOf: '2026-12-09T21:00:00.000Z',
            },
        ]);
    });

    it('가격이 0 이하이거나 세션 값이 아니면 뺀다', () => {
        const quotes = new Map<string, MarketQuote | null>([
            ['AAPL', quote('AAPL', { price: 0 })],
            ['MSFT', quote('MSFT', { timestamp: SESSION_SEC - 86_400 })],
            ['NVDA', quote('NVDA')],
        ]);

        const rows = toStockMoveRows(
            STOCKS,
            quotes,
            quotedAtMs => quotedAtMs === SESSION_SEC * 1000
        );

        expect(rows.map(row => row.symbol)).toEqual(['NVDA']);
    });

    it('체결 시각이 없으면 null로 판단을 묻고 asOf도 null이다', () => {
        const isSessionQuote = vi.fn().mockReturnValue(true);
        const quotes = new Map<string, MarketQuote | null>([
            ['AAPL', quote('AAPL', { timestamp: undefined })],
        ]);

        const rows = toStockMoveRows(STOCKS, quotes, isSessionQuote);

        expect({ rows, calledWithNull: isSessionQuote.mock.calls }).toEqual({
            rows: [
                {
                    symbol: 'AAPL',
                    nameKo: '애플',
                    price: 182.4,
                    changePct: 1.24,
                    asOf: null,
                },
            ],
            calledWithNull: [[null]],
        });
    });
});

describe('readStockMoves', () => {
    afterEach(() => vi.restoreAllMocks());

    it('한 종목이 던지면 그 종목만 빼고 경고를 남긴다', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const getQuote = vi.fn(async (symbol: string) => {
            if (symbol === 'MSFT') throw new Error('timeout');
            return quote(symbol);
        });

        const rows = await readStockMoves(
            STOCKS,
            getQuote,
            () => true,
            'market-report'
        );

        expect({
            symbols: rows.map(row => row.symbol),
            asked: getQuote.mock.calls.map(([symbol]) => symbol),
        }).toEqual({
            symbols: ['AAPL', 'NVDA'],
            asked: ['AAPL', 'MSFT', 'NVDA'],
        });
        expect(warn).toHaveBeenCalledWith(
            '[market-report] stock quote MSFT failed:',
            expect.anything()
        );
    });
});
