const { getterFor } = vi.hoisted(() => ({
    getterFor: vi.fn((symbol: string) => `price of ${symbol}`),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/entities/analysis/server/quotePriceGetter', () => ({
    quotePriceGetter: getterFor,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { overallFundamentalRunOptions } from '../overallFundamentalRunOptions';

describe('overallFundamentalRunOptions', () => {
    beforeEach(() => {
        getterFor.mockClear();
    });

    it.each([
        ['회사', 'stock'],
        ['종류를 모르는 종목', undefined],
    ] as const)('%s은 단독 분석과 같은 현재가 getter를 넘긴다', (_l, kind) => {
        expect(
            overallFundamentalRunOptions({
                symbol: 'AAPL',
                kind,
                assetClass: 'equity',
            })
        ).toEqual({ fundamental: { currentPrice: 'price of AAPL' } });
    });

    it.each([
        ['펀드', 'SPY', 'etf', 'equity', { skipFundamental: true }],
        ['코인', 'BTCUSD', 'crypto', 'crypto', {}],
    ] as const)(
        '%s는 getter를 만들지 않는다',
        (_label, symbol, kind, assetClass, expected) => {
            expect(
                overallFundamentalRunOptions({ symbol, kind, assetClass })
            ).toEqual(expected);
            expect(getterFor).not.toHaveBeenCalled();
        }
    );
});
