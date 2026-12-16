import type { BalanceSheetRow } from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import { latestBalanceSheet } from '@/features/agent-tools/lib/balanceSheetView';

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
