import { describe, expect, it } from 'vitest';
import { classifyAssetStrict } from '@/entities/ticker/lib/assetClassification';
import {
    type FmpDividendsCalendarRow,
    normalizeDividendsCalendar,
    normalizeEarningsCalendar,
} from '@/shared/api/fmp/marketCalendarClient';
import { SECTOR_ETFS } from '@/shared/config/dashboard-tickers';
import { POPULAR_TICKERS } from '@/shared/config/popular-tickers';
import {
    EXCLUDED_FUND_SYMBOLS,
    NOTABLE_LIMIT,
    isNotableSymbol,
    selectNotableDividends,
    selectNotableEarnings,
} from '../lib/selectNotable';
import dividendsFixture from './fixtures/dividendsCalendar.2026-12-10.json';
import earningsFixture from './fixtures/earningsCalendar.2026-12-10.json';

/** 2026-12-10 FMP 실제 응답을 클라이언트 매핑 계층에 통과시킨 행이다. */
const EARNINGS = normalizeEarningsCalendar(earningsFixture);
const DIVIDENDS = normalizeDividendsCalendar(dividendsFixture);

describe('isNotableSymbol', () => {
    it('인기 종목과 섹터 종목은 주요 종목이다', () => {
        expect(isNotableSymbol('AAPL')).toBe(true);
        expect(isNotableSymbol('XOM')).toBe(true);
    });

    it('한국 종목은 인기 목록에 있어도 주요 종목이 아니다', () => {
        expect(POPULAR_TICKERS).toContain('005930.KS');
        expect(isNotableSymbol('005930.KS')).toBe(false);
        expect(
            POPULAR_TICKERS.filter(symbol => /\.(KS|KQ)$/.test(symbol))
                .map(isNotableSymbol)
                .some(Boolean)
        ).toBe(false);
    });

    it('넓은 지수 ETF와 섹터 ETF는 주요 종목이 아니다', () => {
        for (const symbol of ['SPY', 'QQQ', 'IWM', 'VTI', 'DIA', 'XLK'])
            expect(isNotableSymbol(symbol)).toBe(false);
    });

    it('앱이 ETF로 아는 심볼은 손 목록에 없어도 주요 종목이 아니다(SCHE 회귀)', () => {
        expect(isNotableSymbol('SCHE')).toBe(false);
        const leaked = POPULAR_TICKERS.filter(
            symbol =>
                classifyAssetStrict(symbol) === 'etf' && isNotableSymbol(symbol)
        );
        expect(leaked).toEqual([]);
    });

    it('ETF 배당락 행은 주요 배당락 목록에서 빠진다', () => {
        const rows = [
            { exDate: '2026-12-10', symbol: 'SCHE' },
            { exDate: '2026-12-10', symbol: 'AAPL' },
        ].map(row => ({
            ...row,
            recordDate: null,
            paymentDate: null,
            declarationDate: null,
            amount: 1,
            adjAmount: null,
            yieldPct: null,
            frequency: null,
        })) satisfies FmpDividendsCalendarRow[];
        expect(
            selectNotableDividends(rows, '2026-12-10').map(row => row.symbol)
        ).toEqual(['AAPL']);
    });

    it('목록에 없는 종목은 주요 종목이 아니다', () => {
        expect(isNotableSymbol('CIEN')).toBe(false);
        expect(isNotableSymbol('')).toBe(false);
    });
});

describe('EXCLUDED_FUND_SYMBOLS', () => {
    it('모든 항목이 인기 목록이나 섹터 ETF에 실제로 있다(낡은 항목 방지)', () => {
        const known = new Set<string>([
            ...POPULAR_TICKERS,
            ...SECTOR_ETFS.map(etf => etf.symbol),
        ]);
        expect(
            [...EXCLUDED_FUND_SYMBOLS].filter(symbol => !known.has(symbol))
        ).toEqual([]);
    });

    it('섹터 ETF 11개를 모두 포함한다', () => {
        expect(SECTOR_ETFS).toHaveLength(11);
        for (const etf of SECTOR_ETFS)
            expect(EXCLUDED_FUND_SYMBOLS.has(etf.symbol)).toBe(true);
    });
});

describe('selectNotableEarnings (실제 응답)', () => {
    it('그날 발표하는 주요 종목만 남기고 우선순위 순으로 돌려준다', () => {
        expect(
            selectNotableEarnings(EARNINGS, '2026-12-10').map(r => r.symbol)
        ).toEqual(['PL', 'COST']);
    });

    it('날짜가 다른 행은 제외한다', () => {
        expect(selectNotableEarnings(EARNINGS, '2026-12-11')).toEqual([]);
        expect(selectNotableEarnings(EARNINGS, '2026-12-12')).toEqual([]);
    });

    it('예상치를 그대로 싣는다', () => {
        const cost = selectNotableEarnings(EARNINGS, '2026-12-10').find(
            r => r.symbol === 'COST'
        );
        expect(cost?.epsEstimated).toBe(4.95);
    });
});

describe('selectNotableDividends (실제 응답)', () => {
    it('주요 종목만 남기고 펀드(BCAT)는 뺀다', () => {
        const symbols = selectNotableDividends(DIVIDENDS, '2026-12-11').map(
            r => r.symbol
        );
        expect(symbols).toEqual(['BKNG', 'WMT', 'WMB', 'ADP']);
        expect(symbols).not.toContain('BCAT');
    });

    it('배당락일이 다른 행은 제외한다', () => {
        expect(
            selectNotableDividends(DIVIDENDS, '2026-12-10').map(r => r.symbol)
        ).toEqual(['OXY', 'TSM']);
    });
});

describe('개수 상한과 중복', () => {
    const base = EARNINGS[0];
    const many = POPULAR_TICKERS.filter(isNotableSymbol)
        .slice(0, 40)
        .map(symbol => ({ ...base, symbol, date: '2026-12-10' }));

    it('주요 종목이 많아도 기본 15개로 자른다', () => {
        expect(NOTABLE_LIMIT).toBe(15);
        expect(selectNotableEarnings(many, '2026-12-10')).toHaveLength(15);
    });

    it('상한을 인자로 바꿀 수 있고 앞쪽 우선순위부터 남는다', () => {
        const all = selectNotableEarnings(many, '2026-12-10', 40);
        expect(selectNotableEarnings(many, '2026-12-10', 3)).toEqual(
            all.slice(0, 3)
        );
    });

    it('같은 심볼이 여러 행이면 첫 행만 남는다', () => {
        const first = { ...base, symbol: 'AAPL', epsEstimated: 1.11 };
        const second = { ...base, symbol: 'AAPL', epsEstimated: 2.22 };
        const result = selectNotableEarnings([first, second], '2026-12-10');
        expect(result).toHaveLength(1);
        expect(result[0]?.epsEstimated).toBe(1.11);
    });

    it('입력 배열을 바꾸지 않는다', () => {
        const input = [...many];
        selectNotableEarnings(input, '2026-12-10');
        expect(input).toEqual(many);
    });
});
