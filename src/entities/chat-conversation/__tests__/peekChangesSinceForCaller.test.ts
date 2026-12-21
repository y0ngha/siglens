const { mockLoad, mockResolveTier, mockIsE2E, mockLogError } = vi.hoisted(
    () => ({
        mockLoad: vi.fn(),
        mockResolveTier: vi.fn(),
        mockIsE2E: vi.fn(() => false),
        mockLogError: vi.fn(),
    })
);

vi.mock('server-only', () => ({}));
vi.mock('../server/loadChangesSinceLastAnalysis', () => ({
    CHANGES_SINCE_LAST_ANALYSIS_TIMEOUT_MS: 3_000,
    loadChangesSinceLastAnalysis: mockLoad,
}));
vi.mock('@/entities/auth/server/resolveCallerTier', () => ({
    resolveCallerTier: mockResolveTier,
}));
vi.mock('@/shared/api/e2eEnv', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/api/e2eEnv')>()),
    isE2E: mockIsE2E,
}));
vi.mock('@/shared/lib/logActionError', () => ({
    logActionError: mockLogError,
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { peekChangesSinceForCaller } from '../server/peekChangesSinceForCaller';

const ANALYZED_AT = '2026-12-18T15:00:00.000Z';
const CHANGES = { status: 'changes', items: [{ kind: 'trend' }] };

describe('peekChangesSinceForCaller', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockIsE2E.mockReturnValue(false);
        mockResolveTier.mockResolvedValue('free');
        mockLoad.mockResolvedValue(CHANGES);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('서버가 푼 호출자 등급과 정규화한 심볼·시각으로 계산해 결과를 돌려준다', async () => {
        mockResolveTier.mockResolvedValue('member');

        const result = await peekChangesSinceForCaller({
            symbol: 'aapl',
            analyzedAt: '2026-12-18T15:00:00Z',
        });

        expect(result).toBe(CHANGES);
        expect(mockLoad).toHaveBeenCalledWith({
            symbol: 'AAPL',
            analyzedAt: ANALYZED_AT,
            tier: 'member',
        });
    });

    it.each([
        ['심볼이 문자열이 아님', 123, ANALYZED_AT],
        ['심볼이 너무 김', 'A'.repeat(17), ANALYZED_AT],
        ['심볼 형식이 틀림', '??', ANALYZED_AT],
        ['시각이 문자열이 아님', 'AAPL', 1_766_000_000_000],
        ['시각이 너무 김', 'AAPL', `${ANALYZED_AT}${' '.repeat(40)}`],
        ['시각을 읽을 수 없음', 'AAPL', 'not-a-date'],
    ])('입력 검증: %s → 계산 없이 null', async (_name, symbol, analyzedAt) => {
        expect(
            await peekChangesSinceForCaller({ symbol, analyzedAt })
        ).toBeNull();
        expect(mockLoad).not.toHaveBeenCalled();
    });

    it('E2E에서는 계산하지 않는다', async () => {
        mockIsE2E.mockReturnValue(true);

        expect(
            await peekChangesSinceForCaller({
                symbol: 'AAPL',
                analyzedAt: ANALYZED_AT,
            })
        ).toBeNull();
        expect(mockLoad).not.toHaveBeenCalled();
    });

    it('3초를 넘기면 null이다', async () => {
        vi.useFakeTimers();
        mockLoad.mockReturnValue(new Promise(() => {}));

        const pending = peekChangesSinceForCaller({
            symbol: 'AAPL',
            analyzedAt: ANALYZED_AT,
        });
        await vi.advanceTimersByTimeAsync(3_000);

        expect(await pending).toBeNull();
    });

    it('계산이 던지면 null을 돌려주고 로그만 남긴다', async () => {
        const failure = new Error('db down');
        mockLoad.mockRejectedValue(failure);

        expect(
            await peekChangesSinceForCaller({
                symbol: 'AAPL',
                analyzedAt: ANALYZED_AT,
            })
        ).toBeNull();
        expect(mockLogError).toHaveBeenCalledWith(
            '[peekChangesSinceForCaller] failed',
            failure
        );
    });
});
