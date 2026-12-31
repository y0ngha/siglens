const { mockPeekForCaller } = vi.hoisted(() => ({
    mockPeekForCaller: vi.fn(),
}));
vi.mock('@/entities/analysis/server/peekChartConclusionForCaller', () => ({
    peekChartConclusionForCaller: mockPeekForCaller,
}));

import { GET } from '@/app/api/analysis/chart-peek/route';

describe('GET /api/analysis/chart-peek', () => {
    beforeEach(() => {
        mockPeekForCaller.mockReset();
    });

    it('쿼리를 그대로 넘기고 결과를 private·no-store로 돌려준다', async () => {
        const peek = { trend: 'bullish', support: 95, resistance: 105 };
        mockPeekForCaller.mockResolvedValue(peek);

        const response = await GET(
            new Request(
                'http://localhost/api/analysis/chart-peek?symbol=AAPL&locale=en&profile=us-equity&kind=etf'
            )
        );

        expect(mockPeekForCaller).toHaveBeenCalledWith({
            symbol: 'AAPL',
            locale: 'en',
            marketProfile: 'us-equity',
            instrumentKind: 'etf',
        });
        await expect(response.json()).resolves.toEqual({ result: peek });
        // tier마다 가격이 가려지거나 보여 공유 캐시에 두지 않는다.
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    });

    it('빠진 값은 null로 넘기고, 미스는 result: null이다', async () => {
        mockPeekForCaller.mockResolvedValue(null);

        const response = await GET(
            new Request('http://localhost/api/analysis/chart-peek?symbol=AAPL')
        );

        expect(mockPeekForCaller).toHaveBeenCalledWith({
            symbol: 'AAPL',
            locale: null,
            marketProfile: null,
            instrumentKind: null,
        });
        await expect(response.json()).resolves.toEqual({ result: null });
    });
});
