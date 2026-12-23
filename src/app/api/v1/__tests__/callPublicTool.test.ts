const { mockConsume, mockExecute } = vi.hoisted(() => ({
    mockConsume: vi.fn(),
    mockExecute: vi.fn(),
}));
vi.mock(
    '@/entities/siglens-api-key/server/rateLimit',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/siglens-api-key/server/rateLimit')
        >()),
        consumeRateLimit: mockConsume,
    })
);
vi.mock('@/app/api/v1/executePublicTool', () => ({
    executePublicTool: mockExecute,
}));

import type { AgentToolSpec } from '@y0ngha/siglens-core';
import { callPublicTool } from '@/app/api/v1/callPublicTool';

const spec: AgentToolSpec = {
    name: 'get_quote',
    description: 'quote',
    costClass: 'free',
    inputSchema: {
        type: 'object',
        properties: { symbols: { type: 'array', items: { type: 'string' } } },
        required: ['symbols'],
        additionalProperties: false,
    },
};
const principal = {
    keyId: 'k1',
    keyName: 'n',
    keyPrefix: 'slk_abcdef',
    userId: 'user-7',
    tier: 'pro' as const,
};
const signal = new AbortController().signal;
const call = (args: Record<string, unknown>) =>
    callPublicTool({ spec, args, principal, locale: 'en', signal });

describe('callPublicTool', () => {
    beforeEach(() => {
        mockConsume.mockReset().mockResolvedValue({
            allowed: true,
            window: 'minute',
            limit: 60,
            remaining: 41,
            resetAtEpochSeconds: 1_792_000_020,
            retryAfterSeconds: 20,
        });
        mockExecute
            .mockReset()
            .mockResolvedValue({ ok: true, data: 1, truncated: false });
    });

    it('스키마에 맞지 않는 인자는 한도를 소비하거나 실행하기 전에 invalid_args로 거절한다', async () => {
        const { result, limitHeaders } = await call({ userId: 'x' });
        expect(result).toMatchObject({
            ok: false,
            status: 400,
            code: 'invalid_args',
        });
        expect(limitHeaders).toEqual({});
        expect(mockConsume).not.toHaveBeenCalled();
        expect(mockExecute).not.toHaveBeenCalled();
    });

    it('위반이 많아도 오류에는 처음 20개만 싣는다', async () => {
        const { result } = await call({ symbols: Array(500).fill(1) });
        expect(result).toMatchObject({ ok: false, code: 'invalid_args' });
        const { details } = result as {
            details: { issues: { path: string }[] };
        };
        expect(details.issues).toHaveLength(20);
    });

    it('회원의 data 버킷을 소비하고, 넘었으면 실행하지 않고 재시도 시각을 돌려준다', async () => {
        mockConsume.mockResolvedValue({
            allowed: false,
            window: 'minute',
            limit: 60,
            remaining: 0,
            resetAtEpochSeconds: 1_792_000_020,
            retryAfterSeconds: 17,
        });
        const { result } = await call({ symbols: ['AAPL'] });
        expect(result).toMatchObject({
            ok: false,
            status: 429,
            code: 'rate_limited',
            headers: { 'Retry-After': '17' },
        });
        expect(mockConsume).toHaveBeenCalledWith('user-7', 'data');
        expect(mockExecute).not.toHaveBeenCalled();
    });

    it('통과하면 호출자의 신원·언어·중단 신호로 실행하고 남은 한도 헤더를 함께 준다', async () => {
        const { result, limitHeaders } = await call({ symbols: ['AAPL'] });
        expect(result).toEqual({ ok: true, data: 1, truncated: false });
        expect(limitHeaders['X-RateLimit-Remaining']).toBe('41');
        expect(mockExecute).toHaveBeenCalledWith(
            spec,
            { symbols: ['AAPL'] },
            principal,
            'en',
            signal
        );
    });
});
