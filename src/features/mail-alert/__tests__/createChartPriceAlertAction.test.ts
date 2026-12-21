const m = vi.hoisted(() => ({
    launched: { value: true },
    flow: vi.fn(),
    deps: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock(
    '@/entities/mail-alert/lib/priceAlertConstants',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/mail-alert/lib/priceAlertConstants')
        >()),
        isPriceAlertLaunched: () => m.launched.value,
    })
);
vi.mock('@/entities/mail-alert/server/createChartPriceAlertFlow', () => ({
    createChartPriceAlertFlow: m.flow,
}));
vi.mock('@/entities/mail-alert/server/createPriceAlertDeps', () => ({
    createPriceAlertDeps: m.deps,
}));
vi.mock('@/entities/auth/server/resolveCallerTier', () => ({
    resolveCallerTier: vi.fn(),
}));
vi.mock('@/entities/analysis/analysisHistoryRepository', () => ({
    DrizzleAnalysisHistoryRepository: vi.fn(),
}));
vi.mock('@/entities/ticker/server/resolveAssetInfo', () => ({
    resolveAssetInfoOrNull: vi.fn(),
}));
vi.mock('@/shared/api/guestId', () => ({
    readGuestId: vi.fn(),
    mintGuestIdOnResponse: vi.fn(),
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: {} }),
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createChartPriceAlertAction } from '@/features/mail-alert/actions/createChartPriceAlertAction';

const UNAVAILABLE = {
    result: { status: 'unavailable' },
    token: null,
    accountEmail: null,
};
const OUTCOME = {
    result: { status: 'needs_code' },
    token: 'signed',
    accountEmail: null,
};

describe('createChartPriceAlertAction', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        m.launched.value = true;
        m.deps.mockResolvedValue({ currentUser: async () => null });
        m.flow.mockResolvedValue(OUTCOME);
    });

    it('종목과 종류만 받아 대문자 심볼로 흐름에 넘긴다', async () => {
        expect(await createChartPriceAlertAction('aapl', 'support')).toBe(
            OUTCOME
        );
        expect(m.flow).toHaveBeenCalledWith(
            expect.anything(),
            'AAPL',
            'support'
        );
    });

    it.each([
        ['심볼이 문자열이 아님', 1, 'support'],
        ['심볼이 너무 김', 'A'.repeat(17), 'support'],
        ['심볼 형식이 틀림', '??', 'support'],
        ['종류가 목록 밖', 'AAPL', 'price_below'],
        ['종류가 문자열이 아님', 'AAPL', { price: 1 }],
    ])(
        '입력 검증: %s → 의존성도 만들지 않고 unavailable',
        async (_n, symbol, kind) => {
            expect(await createChartPriceAlertAction(symbol, kind)).toEqual(
                UNAVAILABLE
            );
            expect(m.deps).not.toHaveBeenCalled();
            expect(m.flow).not.toHaveBeenCalled();
        }
    );

    it('공개 전에는 아무것도 하지 않는다', async () => {
        m.launched.value = false;

        expect(await createChartPriceAlertAction('AAPL', 'support')).toEqual(
            UNAVAILABLE
        );
        expect(m.deps).not.toHaveBeenCalled();
    });

    it('흐름이 던져도 던지지 않고 unavailable이며 오류는 로그에 남긴다', async () => {
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});
        m.flow.mockRejectedValue(new Error('db down'));

        expect(await createChartPriceAlertAction('AAPL', 'support')).toEqual(
            UNAVAILABLE
        );
        expect(consoleError).toHaveBeenCalledWith(
            '[createChartPriceAlertAction] failed:',
            expect.anything()
        );
        consoleError.mockRestore();
    });
});
