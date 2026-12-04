const mocks = vi.hoisted(() => ({
    setMode: vi.fn(),
    findExcluded: vi.fn(),
    findHoldings: vi.fn(),
    findWatchlist: vi.fn(),
}));

vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: vi.fn(),
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: {}, sql: () => null })),
}));
vi.mock('@/shared/lib/logActionError', () => ({ logActionError: vi.fn() }));
vi.mock('@/entities/email-report/api', () => ({
    DrizzleEmailReportExclusionRepository: vi
        .fn()
        .mockImplementation(function () {
            return { findExcludedSymbols: mocks.findExcluded };
        }),
    DrizzleEmailReportSymbolPrefRepository: vi
        .fn()
        .mockImplementation(function () {
            return { setMode: mocks.setMode };
        }),
}));
vi.mock('@/entities/portfolio/api', () => ({
    DrizzlePortfolioRepository: vi.fn().mockImplementation(function () {
        return { findByUser: mocks.findHoldings };
    }),
}));
vi.mock('@/entities/watchlist/api', () => ({
    DrizzleWatchlistRepository: vi.fn().mockImplementation(function () {
        return { findByUser: mocks.findWatchlist };
    }),
}));

import type { MockedFunction } from 'vitest';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { setReportSymbolModeAction } from '@/entities/email-report/actions/setReportSymbolModeAction';
import { EMAIL_REPORT_MAX_SYMBOLS } from '@/entities/email-report/lib/emailReportConstants';
import { logActionError } from '@/shared/lib/logActionError';

const mockGetCurrentUser = getCurrentUser as MockedFunction<
    typeof getCurrentUser
>;
const AUTHED_USER = { id: 'user-9', email: 'test@example.com' } as never;

describe('setReportSymbolModeAction', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetCurrentUser.mockResolvedValue(AUTHED_USER);
        mocks.setMode.mockResolvedValue('saved');
        mocks.findHoldings.mockResolvedValue([
            { symbol: 'TSLA', quantity: '2', averagePrice: '200' },
        ]);
        mocks.findWatchlist.mockResolvedValue([
            { symbol: 'NVDA', createdAt: new Date('2026-11-02T00:00:00Z') },
            { symbol: 'AMD', createdAt: new Date('2026-11-01T00:00:00Z') },
        ]);
        mocks.findExcluded.mockResolvedValue(['AMD']);
    });

    it('비로그인이면 unauthenticated 오류이고 아무것도 읽거나 저장하지 않는다', async () => {
        mockGetCurrentUser.mockResolvedValue(null);

        const result = await setReportSymbolModeAction({
            symbol: 'NVDA',
            mode: 'detail',
        });

        expect(result).toMatchObject({
            status: 'error',
            code: 'unauthenticated',
        });
        expect(mocks.findHoldings).not.toHaveBeenCalled();
        expect(mocks.setMode).not.toHaveBeenCalled();
    });

    it.each([
        ['형상이 틀린 심볼', { symbol: 'A B;', mode: 'detail' }],
        ['모르는 보기', { symbol: 'NVDA', mode: 'full' }],
        ['null 입력', null],
    ])('%s은 invalid_symbol이고 저장하지 않는다', async (_, input) => {
        const result = await setReportSymbolModeAction(input as never);

        expect(result).toMatchObject({
            status: 'error',
            code: 'invalid_symbol',
        });
        expect(mocks.setMode).not.toHaveBeenCalled();
    });

    it('정규화한 심볼과 보기를, 지금 리포트에 담길 수 있는 종목 목록·상세 상한과 함께 회원 id로 저장한다', async () => {
        const result = await setReportSymbolModeAction({
            symbol: ' nvda ',
            mode: 'summary',
        });

        expect(result).toEqual({ status: 'ok' });
        expect(mocks.findHoldings).toHaveBeenCalledWith('user-9');
        expect(mocks.findWatchlist).toHaveBeenCalledWith('user-9');
        expect(mocks.findExcluded).toHaveBeenCalledWith('user-9');
        // 뺀 종목(AMD)은 담길 수 있는 목록에 없다. 순서는 보유 → 관심이다.
        expect(mocks.setMode).toHaveBeenCalledWith(
            'user-9',
            'NVDA',
            'summary',
            {
                maxDetail: EMAIL_REPORT_MAX_SYMBOLS,
                activeSymbols: ['TSLA', 'NVDA'],
                snapshotAt: expect.any(Date),
            }
        );
    });

    it('정리 기준 시각(snapshotAt)은 목록을 읽기 시작하기 전에 잰다', async () => {
        const start = Date.UTC(2026, 10, 25);
        vi.useFakeTimers({ toFake: ['Date'], now: start });
        let readStartedAt = Number.NaN;
        mocks.findHoldings.mockImplementation(async () => {
            readStartedAt = Date.now();
            // 목록 읽기가 시간이 걸린다 — 읽은 뒤에 잰 시각이면 읽기 시작보다 늦다.
            vi.setSystemTime(start + 10_000);
            return [{ symbol: 'TSLA', quantity: '2', averagePrice: '200' }];
        });
        try {
            await setReportSymbolModeAction({ symbol: 'NVDA', mode: 'detail' });
        } finally {
            vi.useRealTimers();
        }

        const call = mocks.setMode.mock.calls.find(
            ([, symbol, mode]) => symbol === 'NVDA' && mode === 'detail'
        );
        const snapshotAt = (call?.[3] as { snapshotAt: Date }).snapshotAt;
        expect(snapshotAt.getTime()).toBeLessThanOrEqual(readStartedAt);
    });

    it.each([
        ['보유·관심종목에 없는 종목', 'MSFT'],
        ['리포트에서 뺀 종목', 'AMD'],
    ])('%s은 not_in_report이고 저장하지 않는다', async (_, symbol) => {
        const result = await setReportSymbolModeAction({
            symbol,
            mode: 'detail',
        });

        expect(result).toMatchObject({
            status: 'error',
            code: 'not_in_report',
        });
        expect(mocks.setMode).not.toHaveBeenCalled();
    });

    it('직접 고른 상세가 이미 상한이면 detail_limit_reached와 상한이 든 문구를 돌려준다', async () => {
        mocks.setMode.mockResolvedValue('detail_limit_reached');

        const result = await setReportSymbolModeAction({
            symbol: 'NVDA',
            mode: 'detail',
        });

        expect(result).toMatchObject({
            status: 'error',
            code: 'detail_limit_reached',
        });
        expect(result.status === 'error' ? result.message : '').toContain(
            String(EMAIL_REPORT_MAX_SYMBOLS)
        );
    });

    it('저장소 예외는 던지지 않고 storage_unavailable로 돌려준다', async () => {
        const failure = new Error('db down');
        mocks.setMode.mockRejectedValue(failure);

        const result = await setReportSymbolModeAction({
            symbol: 'NVDA',
            mode: 'detail',
        });

        expect(result).toMatchObject({
            status: 'error',
            code: 'storage_unavailable',
        });
        expect(logActionError).toHaveBeenCalledWith(
            '[setReportSymbolModeAction] save failed',
            failure
        );
    });

    it('목록을 읽다 던져도 던지지 않고 storage_unavailable이다', async () => {
        mocks.findWatchlist.mockRejectedValue(new Error('db down'));

        await expect(
            setReportSymbolModeAction({ symbol: 'NVDA', mode: 'detail' })
        ).resolves.toMatchObject({
            status: 'error',
            code: 'storage_unavailable',
        });
        expect(mocks.setMode).not.toHaveBeenCalled();
    });
});
