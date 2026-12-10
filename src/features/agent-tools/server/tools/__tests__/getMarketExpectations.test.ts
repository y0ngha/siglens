vi.mock('server-only', () => ({}));
vi.mock('@/entities/market-expectations/api/loadToolExpectations', () => ({
    loadToolExpectations: vi.fn(),
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadToolExpectations } from '@/entities/market-expectations/api/loadToolExpectations';
import { getMarketExpectationsTool } from '@/features/agent-tools/server/tools/getMarketExpectations';

const ctx = {
    userId: 'u',
    tier: 'member' as const,
    locale: 'ko' as const,
    signal: new AbortController().signal,
};
const rt = {
    analysisModel: 'deepseek-v4.1-flash' as const,
    ensureSymbolData: async (): Promise<void> => {},
};
const run = (args: Record<string, unknown>) =>
    getMarketExpectationsTool(args, ctx, rt);

const loadMock = vi.mocked(loadToolExpectations);

beforeEach(() => {
    loadMock.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('getMarketExpectationsTool', () => {
    it('주제와 대상을 읽어 asOf·페이지 주소·항목·missing으로 돌려준다', async () => {
        loadMock.mockResolvedValue({
            asOf: '2026-12-10T11:00:00.000Z',
            items: [],
            missing: ['rates'],
        });

        const result = await run({ topic: 'rates', subject: 'fomc' });

        expect(loadMock).toHaveBeenCalledWith({
            topic: 'rates',
            subject: 'fomc',
        });
        expect(result).toEqual({
            asOf: '2026-12-10T11:00:00.000Z',
            pageUrl: expect.stringMatching(/\/market\/expectations$/),
            items: [],
            missing: ['rates'],
        });
    });

    it.each([
        { topic: 'weather' },
        {},
        { topic: 'rates', subject: '' },
        { topic: 'rates', subject: '   ' },
        { topic: 'rates', subject: 3 },
        { topic: 'rates', subject: 'x'.repeat(41) },
    ])(
        '잘못된 인자 %j는 저장소를 읽지 않고 invalid_args로 거절한다',
        async args => {
            expect(await run(args)).toEqual({ error: 'invalid_args' });
            expect(loadMock).not.toHaveBeenCalled();
        }
    );

    it('읽기가 실패하면 빈 목록이 아니라 available:false로 돌려 "기대가 없다"로 읽히지 않게 한다', async () => {
        loadMock.mockRejectedValue(new Error('db down: secret'));

        const result = await run({ topic: 'macro' });

        expect(result).toEqual({
            available: false,
            reason: 'expectations_unavailable',
        });
        expect(JSON.stringify(result)).not.toContain('secret');
    });
});
