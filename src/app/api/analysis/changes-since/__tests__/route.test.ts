const { mockPeek } = vi.hoisted(() => ({ mockPeek: vi.fn() }));
vi.mock(
    '@/entities/chat-conversation/server/peekChangesSinceForCaller',
    () => ({
        peekChangesSinceForCaller: mockPeek,
    })
);

import { GET } from '@/app/api/analysis/changes-since/route';

describe('GET /api/analysis/changes-since', () => {
    beforeEach(() => {
        mockPeek.mockReset();
    });

    it('쿼리를 그대로 넘기고 결과를 private·no-store로 돌려준다', async () => {
        const changes = { status: 'changes', items: [{ kind: 'trend' }] };
        mockPeek.mockResolvedValue(changes);

        const response = await GET(
            new Request(
                'http://localhost/api/analysis/changes-since?symbol=AAPL&analyzedAt=2026-12-18T15%3A00%3A00.000Z'
            )
        );

        expect(mockPeek).toHaveBeenCalledWith({
            symbol: 'AAPL',
            analyzedAt: '2026-12-18T15:00:00.000Z',
        });
        await expect(response.json()).resolves.toEqual({ result: changes });
        expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    });

    it('빠진 값은 null로 넘기고, 줄이 없으면 result: null이다', async () => {
        mockPeek.mockResolvedValue(null);

        const response = await GET(
            new Request(
                'http://localhost/api/analysis/changes-since?symbol=AAPL'
            )
        );

        expect(mockPeek).toHaveBeenCalledWith({
            symbol: 'AAPL',
            analyzedAt: null,
        });
        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toEqual({ result: null });
    });
});
