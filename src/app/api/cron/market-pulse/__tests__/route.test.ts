const { handleLeasedCron } = vi.hoisted(() => ({
    handleLeasedCron: vi.fn(),
}));

vi.mock('@/app/api/cron/leasedCron', () => ({ handleLeasedCron }));
vi.mock('@/shared/api/marketPulseEnabled', () => ({
    isMarketPulseEnabled: vi.fn(),
}));
vi.mock('@/app/api/cron/market-pulse/createDeps', () => ({
    createMarketPulseDeps: vi.fn(),
}));
vi.mock('@/app/api/cron/market-pulse/runMarketPulse', () => ({
    runMarketPulse: vi.fn(),
}));

import { createMarketPulseDeps } from '@/app/api/cron/market-pulse/createDeps';
import {
    LEASE_SAFETY_MARGIN_MS,
    LEASE_TTL_SECONDS,
    canStartCallBeforeLeaseEnds,
} from '@/app/api/cron/market-pulse/leaseTiming';
import { PATCH } from '@/app/api/cron/market-pulse/route';
import { runMarketPulse } from '@/app/api/cron/market-pulse/runMarketPulse';
import { isMarketPulseEnabled } from '@/shared/api/marketPulseEnabled';
import { MARKET_ISSUE_BRIEF_CALL_TIMEOUT_MS } from '@/shared/config/marketIssues';
import { MS_PER_MINUTE } from '@/shared/config/time';
import { defined } from '@/shared/test-utils/defined';

const request = () =>
    new Request('https://siglens.io/api/cron/market-pulse', {
        method: 'PATCH',
    });

interface CapturedOptions {
    name: string;
    leaseTtlSeconds: number;
    deadlineMs: number;
    run: (context: { isDeadlineReached: () => boolean }) => Promise<unknown>;
}

function capturedOptions(): CapturedOptions {
    return handleLeasedCron.mock.calls.find(
        ([, options]) => options.name === 'market-pulse'
    )?.[1];
}

describe('PATCH /api/cron/market-pulse', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        handleLeasedCron.mockResolvedValue(new Response(null, { status: 202 }));
        vi.mocked(isMarketPulseEnabled).mockReturnValue(true);
        vi.mocked(createMarketPulseDeps).mockReturnValue({} as never);
        vi.mocked(runMarketPulse).mockResolvedValue({} as never);
    });

    it('락 틀에 위임하고 틀의 응답을 그대로 돌려준다', async () => {
        const response = await PATCH(request());

        expect(response.status).toBe(202);
        expect(handleLeasedCron).toHaveBeenCalledWith(
            expect.any(Request),
            expect.any(Object)
        );
    });

    it('락 TTL은 14분(tick 간격보다 짧게), 데드라인은 10분이다', async () => {
        await PATCH(request());

        const options = capturedOptions();
        expect(options.leaseTtlSeconds).toBe(14 * 60);
        expect(options.deadlineMs).toBe(10 * MS_PER_MINUTE);
        expect(options.leaseTtlSeconds * 1000).toBeGreaterThan(
            options.deadlineMs
        );
        expect(options.leaseTtlSeconds).toBeLessThan(15 * 60);
    });

    it('스위치가 꺼져 있으면 의존성을 만들거나 부르지 않고 skipped를 돌려준다', async () => {
        vi.mocked(isMarketPulseEnabled).mockReturnValue(false);
        await PATCH(request());

        const result = await capturedOptions().run({
            isDeadlineReached: () => false,
        });

        expect(result).toEqual({ skipped: 'disabled' });
        expect(createMarketPulseDeps).not.toHaveBeenCalled();
        expect(runMarketPulse).not.toHaveBeenCalled();
    });

    it('켜져 있으면 현재 시각과 마감 판정을 실행기에 넘긴다', async () => {
        const deps = { marker: 'deps' };
        vi.mocked(createMarketPulseDeps).mockReturnValue(deps as never);
        vi.mocked(runMarketPulse).mockResolvedValue({ slotAt: 'x' } as never);
        await PATCH(request());
        const isDeadlineReached = () => false;

        const result = await capturedOptions().run({ isDeadlineReached });

        expect(result).toEqual({ slotAt: 'x' });
        expect(runMarketPulse).toHaveBeenCalledWith(deps, {
            now: expect.any(Date),
            isDeadlineReached,
            isHardDeadlineReached: expect.any(Function),
            leaseSafeUntilMs: expect.any(Number),
        });
    });

    it('락 안전 시각은 run 진입 + 락 TTL(840초) - 여유(30초)이고, 브리프 상한 360초면 450초가 마지막 시작이다', async () => {
        vi.useFakeTimers();
        try {
            vi.mocked(createMarketPulseDeps).mockReturnValue({} as never);
            let safeUntil: number | undefined;
            vi.mocked(runMarketPulse).mockImplementation(
                async (_deps, options) => {
                    safeUntil = options.leaseSafeUntilMs;
                    return {} as never;
                }
            );
            await PATCH(request());
            const entered = Date.now();

            await capturedOptions().run({ isDeadlineReached: () => false });

            expect(safeUntil).toBe(entered + 810_000);
            expect(
                canStartCallBeforeLeaseEnds(
                    defined(safeUntil),
                    entered + 450_000,
                    MARKET_ISSUE_BRIEF_CALL_TIMEOUT_MS
                )
            ).toBe(true);
            expect(
                canStartCallBeforeLeaseEnds(
                    defined(safeUntil),
                    entered + 450_001,
                    MARKET_ISSUE_BRIEF_CALL_TIMEOUT_MS
                )
            ).toBe(false);
        } finally {
            vi.useRealTimers();
        }
    });

    it('브리프 상한은 실호출 90초 x 4번 사슬을 담고, 그 사슬이 락 TTL 안에 끝나는 시작 시각이 남는다', () => {
        const REAL_CALL_MS = 90_000;
        const lastStartMs =
            LEASE_TTL_SECONDS * 1000 -
            LEASE_SAFETY_MARGIN_MS -
            MARKET_ISSUE_BRIEF_CALL_TIMEOUT_MS;

        expect(MARKET_ISSUE_BRIEF_CALL_TIMEOUT_MS).toBeGreaterThanOrEqual(
            4 * REAL_CALL_MS
        );
        // 마지막 시작 시각이 뉴스 단계의 보통 소요(1분 안팎)보다 한참 뒤라 브리프가 밀리지 않는다.
        expect(lastStartMs).toBeGreaterThanOrEqual(5 * 60_000);
    });

    it('하드 마감은 실행 시작 11분 뒤에 선다', async () => {
        vi.useFakeTimers();
        try {
            vi.mocked(createMarketPulseDeps).mockReturnValue({} as never);
            let hardDeadline: (() => boolean) | undefined;
            vi.mocked(runMarketPulse).mockImplementation(
                async (_deps, options) => {
                    hardDeadline = options.isHardDeadlineReached;
                    return {} as never;
                }
            );
            await PATCH(request());

            await capturedOptions().run({ isDeadlineReached: () => false });
            expect(hardDeadline?.()).toBe(false);

            vi.advanceTimersByTime(11 * 60_000);

            expect(hardDeadline?.()).toBe(true);
        } finally {
            vi.useRealTimers();
        }
    });
});
