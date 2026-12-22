const { mockPeekForCaller } = vi.hoisted(() => ({
    mockPeekForCaller: vi.fn(),
}));
vi.mock('@/entities/analysis/server/peekOverallForCaller', () => ({
    peekOverallForCaller: mockPeekForCaller,
}));

import { GET } from '@/app/api/analysis/overall-peek/route';

describe('GET /api/analysis/overall-peek', () => {
    beforeEach(() => {
        mockPeekForCaller.mockReset();
    });

    it('쿼리를 그대로 넘기고 결과를 private·no-store로 돌려준다', async () => {
        mockPeekForCaller.mockResolvedValue({
            result: { headlineKo: '저장된 종합' },
            plain: '쉬운 글',
        });

        const response = await GET(
            new Request(
                'http://localhost/api/analysis/overall-peek?symbol=AAPL&tf=1Hour&model=deepseek-v4.1-flash&reasoning=1&locale=ko'
            )
        );

        expect(mockPeekForCaller).toHaveBeenCalledWith({
            symbol: 'AAPL',
            timeframe: '1Hour',
            modelId: 'deepseek-v4.1-flash',
            reasoning: true,
            locale: 'ko',
        });
        await expect(response.json()).resolves.toEqual({
            result: { headlineKo: '저장된 종합' },
            plain: '쉬운 글',
        });
        // tier마다 결과가 달라 공유 캐시에 두지 않는다.
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    });

    it('reasoning이 없으면 끈 값이고, 미스는 result: null이다', async () => {
        mockPeekForCaller.mockResolvedValue({ result: null, plain: null });

        const response = await GET(
            new Request(
                'http://localhost/api/analysis/overall-peek?symbol=AAPL'
            )
        );

        expect(mockPeekForCaller).toHaveBeenCalledWith(
            expect.objectContaining({ reasoning: false, timeframe: null })
        );
        await expect(response.json()).resolves.toEqual({
            result: null,
            plain: null,
        });
    });
});
