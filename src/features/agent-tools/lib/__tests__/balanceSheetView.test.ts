import type { BalanceSheetRow } from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import {
    latestBalanceSheet,
    netCashView,
} from '@/features/agent-tools/lib/balanceSheetView';

const row = (overrides: Partial<BalanceSheetRow> = {}): BalanceSheetRow => ({
    fiscalYear: '2026',
    period: 'Q3',
    date: '2026-09-27',
    reportedCurrency: 'USD',
    totalAssets: 359_241_000_000,
    totalCurrentAssets: 152_987_000_000,
    totalLiabilities: 285_508_000_000,
    totalCurrentLiabilities: 176_392_000_000,
    cashAndShortTermInvestments: 65_171_000_000,
    totalDebt: 101_304_000_000,
    netDebt: 47_476_000_000,
    totalStockholdersEquity: 73_733_000_000,
    currentRatio: 0.87,
    ...overrides,
});

describe('latestBalanceSheet', () => {
    it('picks the first (newest) row and keeps its period labels', () => {
        const newer = row();
        const older = row({ period: 'Q2', date: '2026-06-28' });
        expect(latestBalanceSheet([newer, older], 'USD')).toEqual({
            periodEnd: '2026-09-27',
            fiscalYear: '2026',
            period: 'Q3',
            currency: 'USD',
            cashAndShortTermInvestments: 65_171_000_000,
            totalDebt: 101_304_000_000,
            netDebt: 47_476_000_000,
            totalAssets: 359_241_000_000,
            totalLiabilities: 285_508_000_000,
            totalEquity: 73_733_000_000,
        });
    });

    it('uses the row reporting currency over the listing currency', () => {
        const view = latestBalanceSheet(
            [row({ reportedCurrency: 'TWD' })],
            'USD'
        );
        expect(view?.currency).toBe('TWD');
    });

    it('falls back to the listing currency when the row has none', () => {
        const view = latestBalanceSheet(
            [row({ reportedCurrency: null })],
            'KRW'
        );
        expect(view?.currency).toBe('KRW');
    });

    it('returns null when there is no row', () => {
        expect(latestBalanceSheet([], 'USD')).toBeNull();
    });

    it('returns null when every amount of the newest row is null', () => {
        const empty = row({
            cashAndShortTermInvestments: null,
            totalDebt: null,
            netDebt: null,
            totalAssets: null,
            totalLiabilities: null,
            totalStockholdersEquity: null,
        });
        expect(latestBalanceSheet([empty], 'USD')).toBeNull();
    });

    it('keeps a row where only some amounts are null', () => {
        const partial = row({ totalDebt: null, netDebt: null });
        const view = latestBalanceSheet([partial], 'USD');
        expect(view?.cashAndShortTermInvestments).toBe(65_171_000_000);
        expect(view?.totalDebt).toBeNull();
    });
});

describe('netCashView', () => {
    const viewOf = (overrides: Partial<BalanceSheetRow>) =>
        netCashView(latestBalanceSheet([row(overrides)], 'USD'));

    /** 금액의 통화와 기준일은 잔고 행의 것이다. */
    const basis = { currency: 'USD', periodEnd: '2026-09-27' };

    it('상장 통화가 아니라 보고 통화를 싣는다', () => {
        expect(viewOf({ reportedCurrency: 'TWD' })).toMatchObject({
            currency: 'TWD',
            periodEnd: '2026-09-27',
        });
    });

    it('netDebt가 양수면 순부채, 음수면 순현금이고 금액에는 부호가 없다', () => {
        expect(viewOf({})).toEqual({
            amount: 47_476_000_000,
            position: 'net debt',
            ...basis,
        });
        expect(
            viewOf({ netDebt: -30_000_000_000, totalDebt: 35_171_000_000 })
        ).toEqual({
            amount: 30_000_000_000,
            position: 'net cash',
            ...basis,
        });
    });

    it('0이면 어느 쪽도 아니다', () => {
        expect(viewOf({ netDebt: 0, totalDebt: 65_171_000_000 })).toEqual({
            amount: 0,
            position: null,
            ...basis,
        });
    });

    it('단기 투자를 넣으면 쪽이 바뀔 때만 그 값을 함께 싣는다', () => {
        expect(viewOf({ netDebt: 12, totalDebt: 40_000_000_000 })).toEqual({
            amount: 12,
            position: 'net debt',
            ...basis,
            withShortTermInvestments: {
                amount: 25_171_000_000,
                position: 'net cash',
            },
        });
        expect(viewOf({ netDebt: 12, totalDebt: 65_171_000_000 })).toEqual({
            amount: 12,
            position: 'net debt',
            ...basis,
            withShortTermInvestments: { amount: 0, position: null },
        });
    });

    it('공급자의 netDebt가 이미 단기 투자를 뺀 값이면 두 번째 읽기를 싣지 않는다', () => {
        // 한국 종목의 공급자는 netDebt를 총부채 - (현금 + 단기 투자)로 준다. 두 읽기가 같은 값이다.
        expect(
            viewOf({
                totalDebt: 100_000_000_000,
                netDebt: 100_000_000_000 - 65_171_000_000,
            })
        ).toEqual({
            amount: 34_829_000_000,
            position: 'net debt',
            ...basis,
        });
    });

    it('현금이나 총부채를 모르면 netDebt만으로 말한다', () => {
        const own = {
            amount: 47_476_000_000,
            position: 'net debt',
            ...basis,
        };
        expect(viewOf({ cashAndShortTermInvestments: null })).toEqual(own);
        expect(viewOf({ totalDebt: null })).toEqual(own);
    });

    it('netDebt나 잔고를 모르면 다른 칸으로 대신 계산하지 않고 null이다', () => {
        expect(viewOf({ netDebt: null })).toBeNull();
        expect(netCashView(null)).toBeNull();
    });
});
