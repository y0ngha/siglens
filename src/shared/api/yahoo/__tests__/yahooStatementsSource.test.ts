const { mockTimeSeries } = vi.hoisted(() => ({ mockTimeSeries: vi.fn() }));
vi.mock('@/shared/api/yahoo/createYahooClient', () => ({
    getYahooClient: () => ({ fundamentalsTimeSeries: mockTimeSeries }),
}));

import {
    _resetYahooStatementsCacheForTest,
    getYahooIncomeStatement,
    getYahooStatements,
} from '@/shared/api/yahoo/yahooStatementsSource';

describe('yahooStatementsSource 매출', () => {
    beforeEach(() => {
        _resetYahooStatementsCacheForTest();
        mockTimeSeries.mockReset();
    });

    it('totalRevenue가 없으면 operatingRevenue를 매출로 쓴다', async () => {
        mockTimeSeries.mockResolvedValue([
            { operatingRevenue: 300, netIncome: 30 },
            { operatingRevenue: 333, netIncome: 44 },
        ]);
        const { income } = await getYahooStatements('005930.KS', 'annual');
        // 최신 기간이 먼저다.
        expect(income.map(row => row.totalRevenue)).toEqual([333, 300]);
        await expect(
            getYahooIncomeStatement('000660.KS', 'quarter')
        ).resolves.toMatchObject([
            { totalRevenue: 333 },
            { totalRevenue: 300 },
        ]);
    });

    it('totalRevenue가 오면 그 값을 쓴다', async () => {
        mockTimeSeries.mockResolvedValue([
            { totalRevenue: 110, operatingRevenue: 100 },
        ]);
        await expect(
            getYahooIncomeStatement('005930.KS', 'annual')
        ).resolves.toMatchObject([{ totalRevenue: 110 }]);
    });

    it('둘 다 없으면 매출을 지어내지 않는다', async () => {
        mockTimeSeries.mockResolvedValue([{ netIncome: 5 }]);
        const [row] = await getYahooIncomeStatement('006800.KS', 'annual');
        expect(row).toEqual({ netIncome: 5 });
    });
});
