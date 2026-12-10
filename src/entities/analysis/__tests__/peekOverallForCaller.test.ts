const { mockPeek, mockResolveTier, mockIsE2E } = vi.hoisted(() => ({
    mockPeek: vi.fn(),
    mockResolveTier: vi.fn(),
    mockIsE2E: vi.fn(() => false),
}));
vi.mock('server-only', () => ({}));
const { mockPeekOptions } = vi.hoisted(() => ({
    mockPeekOptions: vi.fn(async (..._args: unknown[]) => ({})),
}));
vi.mock('@/entities/market-expectations/api/resolvePeekMarketOptions', () => ({
    resolvePeekMarketOptions: mockPeekOptions,
}));

vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    peekOverallAnalysisCache: mockPeek,
}));
vi.mock('@/entities/auth/server/resolveCallerTier', () => ({
    resolveCallerTier: mockResolveTier,
}));
vi.mock('@/shared/api/e2eEnv', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/api/e2eEnv')>()),
    isE2E: mockIsE2E,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { peekOverallForCaller } from '../server/peekOverallForCaller';

const PEEK_OPTIONS = {
    marketContext: {
        events: [
            {
                label: 'FOMC 금리 결정',
                at: '2026-12-11T19:00:00.000Z',
                outcomes: [{ name: '동결', prob: 0.9 }],
                sourceKind: 'futures' as const,
            },
        ],
    },
    assetClass: 'equity' as const,
};
const RESULT = { headlineKo: '저장된 종합' };
const VALID = {
    symbol: 'aapl',
    timeframe: '1Day',
    modelId: 'deepseek-v4.1-flash',
    reasoning: true,
    locale: 'ko',
};

describe('peekOverallForCaller', () => {
    beforeEach(() => {
        mockPeek.mockReset();
        mockResolveTier.mockReset();
        mockIsE2E.mockReturnValue(false);
    });

    it('엿보기 키를 쓰는 쪽과 같게 맞춘다 — 대문자 심볼, 실제 tier, tier로 거른 깊은 생각, 로케일', async () => {
        mockResolveTier.mockResolvedValue('member');
        mockPeek.mockResolvedValue(RESULT);

        await expect(peekOverallForCaller(VALID)).resolves.toBe(RESULT);
        expect(mockPeek).toHaveBeenCalledWith(
            'AAPL',
            'AAPL',
            '1Day',
            'deepseek-v4.1-flash',
            true,
            'member',
            undefined,
            'ko',
            {}
        );
    });

    it('맥락이 있으면 대문자 심볼로 만든 맥락·자산 종류를 core에 넘긴다', async () => {
        mockResolveTier.mockResolvedValue('free');
        mockPeek.mockResolvedValue(null);
        mockPeekOptions.mockResolvedValueOnce(PEEK_OPTIONS);

        await peekOverallForCaller(VALID);

        expect(mockPeekOptions).toHaveBeenCalledWith('AAPL');
        expect(mockPeek).toHaveBeenCalledWith(
            'AAPL',
            'AAPL',
            '1Day',
            'deepseek-v4.1-flash',
            false,
            'free',
            undefined,
            'ko',
            PEEK_OPTIONS
        );
    });

    it('회원의 분봉은 실제 tier로 엿봐 비회원 기본값 때문에 비지 않는다', async () => {
        mockResolveTier.mockResolvedValue('member');
        mockPeek.mockResolvedValue(RESULT);

        await peekOverallForCaller({ ...VALID, timeframe: '1Hour' });

        expect(mockPeek).toHaveBeenCalledWith(
            'AAPL',
            'AAPL',
            '1Hour',
            'deepseek-v4.1-flash',
            true,
            'member',
            undefined,
            'ko',
            {}
        );
    });

    it('비회원·무료는 깊은 생각을 보내도 끈 키를 읽는다', async () => {
        mockResolveTier.mockResolvedValue('free');
        mockPeek.mockResolvedValue(null);

        await peekOverallForCaller(VALID);

        expect(mockPeek).toHaveBeenCalledWith(
            'AAPL',
            'AAPL',
            '1Day',
            'deepseek-v4.1-flash',
            false,
            'free',
            undefined,
            'ko',
            {}
        );
    });

    it.each([
        ['심볼 형식', { symbol: '../x' }],
        ['심볼 길이', { symbol: 'A'.repeat(17) }],
        ['봉 주기', { timeframe: '7Min' }],
        ['모델', { modelId: 'not-a-model' }],
        ['로케일', { locale: 'fr' }],
    ])('%s가 어긋나면 I/O 없이 null이다', async (_label, patch) => {
        await expect(
            peekOverallForCaller({ ...VALID, ...patch })
        ).resolves.toBeNull();
        expect(mockResolveTier).not.toHaveBeenCalled();
        expect(mockPeek).not.toHaveBeenCalled();
    });

    it('E2E는 엿보지 않는다(받기 버튼 시나리오 유지)', async () => {
        mockIsE2E.mockReturnValue(true);

        await expect(peekOverallForCaller(VALID)).resolves.toBeNull();
        expect(mockPeek).not.toHaveBeenCalled();
    });

    it('읽기 오류는 던지지 않고 null이다(호출부는 받기 버튼)', async () => {
        mockResolveTier.mockResolvedValue('free');
        mockPeek.mockRejectedValue(new Error('redis down'));
        const errorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        await expect(peekOverallForCaller(VALID)).resolves.toBeNull();
        expect(errorSpy).toHaveBeenCalledWith(
            '[peekOverallForCaller] degraded to null',
            expect.objectContaining({ name: 'Error' })
        );
        errorSpy.mockRestore();
    });
});
