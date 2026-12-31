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
    const counted = { counts: 'cash and short-term investments', ...basis };

    it('상장 통화가 아니라 보고 통화를 싣는다', () => {
        expect(viewOf({ reportedCurrency: 'TWD' })).toEqual({
            amount: 36_133_000_000,
            position: 'net debt',
            ...counted,
            currency: 'TWD',
        });
    });

    it('두 읽기가 같은 쪽이면 단기 투자까지 센 금액만 부호 없이 싣는다', () => {
        expect(viewOf({})).toEqual({
            amount: 36_133_000_000,
            position: 'net debt',
            ...counted,
        });
        expect(
            viewOf({ netDebt: -10_000_000_000, totalDebt: 35_171_000_000 })
        ).toEqual({
            amount: 30_000_000_000,
            position: 'net cash',
            ...counted,
        });
    });

    it('현금만 세면 쪽이 바뀔 때 그 값을 cashOnly에 싣는다', () => {
        expect(viewOf({ netDebt: 12, totalDebt: 40_000_000_000 })).toEqual({
            amount: 25_171_000_000,
            position: 'net cash',
            ...counted,
            cashOnly: { amount: 12, position: 'net debt' },
        });
    });

    it.each([
        [
            '현금 칸이 0으로 채워진 행',
            {
                cashAndShortTermInvestments: 0,
                totalDebt: 10_000_000_000,
                netDebt: -30_000_000_000,
            },
            { amount: 30_000_000_000, position: 'net cash' },
        ],
        [
            '총부채 칸이 0으로 채워진 행',
            {
                cashAndShortTermInvestments: 50_000_000_000,
                totalDebt: 0,
                netDebt: 20_000_000_000,
            },
            { amount: 20_000_000_000, position: 'net debt' },
        ],
        [
            '현금이 현금과 단기 투자의 합보다 1 많은 행',
            { totalDebt: 100_000_000_000, netDebt: 34_828_999_999 },
            { amount: 34_828_999_999, position: 'net debt' },
        ],
        [
            '현금이 -1인 행',
            { totalDebt: 100_000_000_000, netDebt: 100_000_000_001 },
            { amount: 100_000_000_001, position: 'net debt' },
        ],
    ])(
        '세 금액이 서로 어긋나면 공급자의 값으로 답한다: %s',
        (_row, overrides, reading) => {
            expect(viewOf(overrides)).toEqual({
                ...reading,
                counts: 'provider net debt',
                ...basis,
            });
        }
    );

    it('현금이 정확히 0이거나 단기 투자가 없어 합과 같으면 어긋난 행이 아니다', () => {
        expect(
            viewOf({ totalDebt: 40_000_000_000, netDebt: 40_000_000_000 })
        ).toEqual({
            amount: 25_171_000_000,
            position: 'net cash',
            ...counted,
            cashOnly: { amount: 40_000_000_000, position: 'net debt' },
        });
        expect(
            viewOf({ totalDebt: 100_000_000_000, netDebt: 34_829_000_000 })
        ).toEqual({
            amount: 34_829_000_000,
            position: 'net debt',
            ...counted,
        });
    });

    it('한쪽만 정확히 0이면 쪽이 다른 것이고, 둘 다 0이면 같은 것이다', () => {
        expect(viewOf({ netDebt: 12, totalDebt: 65_171_000_000 })).toEqual({
            amount: 0,
            position: null,
            ...counted,
            cashOnly: { amount: 12, position: 'net debt' },
        });
        expect(viewOf({ netDebt: 0, totalDebt: 40_000_000_000 })).toEqual({
            amount: 25_171_000_000,
            position: 'net cash',
            ...counted,
            cashOnly: { amount: 0, position: null },
        });
        expect(viewOf({ netDebt: 0, totalDebt: 65_171_000_000 })).toEqual({
            amount: 0,
            position: null,
            ...counted,
        });
    });

    it('한국 종목처럼 공급자의 netDebt가 이미 단기 투자를 뺀 값이면 cashOnly가 없다', () => {
        expect(
            viewOf({
                reportedCurrency: 'KRW',
                cashAndShortTermInvestments: 1_845_200_000_000,
                totalDebt: 912_400_000_000,
                netDebt: 912_400_000_000 - 1_845_200_000_000,
            })
        ).toEqual({
            amount: 932_800_000_000,
            position: 'net cash',
            ...counted,
            currency: 'KRW',
        });
    });

    it('현금이나 총부채를 모르면 공급자의 netDebt로 답하고 그렇다고 밝힌다', () => {
        const provider = {
            amount: 47_476_000_000,
            position: 'net debt',
            counts: 'provider net debt',
            ...basis,
        };
        expect(viewOf({ cashAndShortTermInvestments: null })).toEqual(provider);
        expect(viewOf({ totalDebt: null })).toEqual(provider);
    });

    it('netDebt만 모르면 현금과 총부채로 답하고 cashOnly는 없다', () => {
        expect(viewOf({ netDebt: null })).toEqual({
            amount: 36_133_000_000,
            position: 'net debt',
            ...counted,
        });
    });

    it('netDebt도 모르고 현금이나 총부채도 모르거나, 잔고가 없으면 null이다', () => {
        expect(
            viewOf({ netDebt: null, cashAndShortTermInvestments: null })
        ).toBeNull();
        expect(viewOf({ netDebt: null, totalDebt: null })).toBeNull();
        expect(
            viewOf({
                netDebt: null,
                totalDebt: null,
                cashAndShortTermInvestments: null,
            })
        ).toBeNull();
        expect(netCashView(null)).toBeNull();
    });
});
