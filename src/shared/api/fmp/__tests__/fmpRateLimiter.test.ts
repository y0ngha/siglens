import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    __resetFmpRateLimiterForTests,
    FMP_BATCH_MAX_WAIT_MS,
    FMP_FOREGROUND_MAX_WAIT_MS,
    FMP_RATE_BURST,
    FMP_RATE_PER_MINUTE,
    FMP_USAGE_LOG_INTERVAL_MS,
    waitForFmpSlot,
} from '@/shared/api/fmp/fmpRateLimiter';
import { MS_PER_MINUTE, MS_PER_SECOND } from '@/shared/config/time';
import { runAsBatchWork, runWithRenderBudget } from '@/shared/lib/renderBudget';

/** FMP 플랜 한도(분당). */
const FMP_PLAN_LIMIT_PER_MINUTE = 300;
const MS_PER_SLOT = MS_PER_MINUTE / FMP_RATE_PER_MINUTE;

describe('waitForFmpSlot', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        __resetFmpRateLimiterForTests();
        vi.spyOn(console, 'info').mockImplementation(() => {});
    });

    afterEach(() => {
        __resetFmpRateLimiterForTests();
        vi.unstubAllEnvs();
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    /** `count`건을 보내고, 풀린 건수를 세는 카운터를 돌려준다. */
    function send(
        count: number,
        run: (fn: () => Promise<void>) => Promise<void> = fn => fn()
    ): { released: number } {
        const counter = { released: 0 };
        Array.from({ length: count }, () =>
            run(waitForFmpSlot).then(() => {
                counter.released += 1;
            })
        );
        return counter;
    }

    it('플랜 한도까지 채우지 않아 같은 키를 쓰는 다른 앱의 몫을 남긴다', () => {
        expect(FMP_PLAN_LIMIT_PER_MINUTE - FMP_RATE_PER_MINUTE).toBeGreaterThan(
            FMP_RATE_BURST
        );
    });

    it('배치 호출이 몰리면 1분에 정한 만큼만 보낸다', async () => {
        const batch = send(1_000, runAsBatchWork);
        await vi.advanceTimersByTimeAsync(MS_PER_MINUTE - 1);

        expect(batch.released).toBeLessThanOrEqual(
            FMP_RATE_PER_MINUTE + FMP_RATE_BURST
        );
        expect(batch.released).toBeGreaterThanOrEqual(
            FMP_RATE_PER_MINUTE + FMP_RATE_BURST - 1
        );
    });

    it('사람이 기다리는 호출, 페이지 렌더, 배치 순서로 보낸다', async () => {
        send(FMP_RATE_BURST);
        const batch = send(1, runAsBatchWork);
        const render = send(1, runWithRenderBudget);
        const interactive = send(1);

        await vi.advanceTimersByTimeAsync(MS_PER_SLOT);
        expect([interactive.released, render.released, batch.released]).toEqual(
            [1, 0, 0]
        );

        await vi.advanceTimersByTimeAsync(MS_PER_SLOT);
        expect([interactive.released, render.released, batch.released]).toEqual(
            [1, 1, 0]
        );

        await vi.advanceTimersByTimeAsync(MS_PER_SLOT);
        expect([interactive.released, render.released, batch.released]).toEqual(
            [1, 1, 1]
        );
    });

    it('렌더는 10초까지만 기다리고 한도를 넘겨 보낸다(던지지 않는다)', async () => {
        const render = send(1_000, runWithRenderBudget);

        await vi.advanceTimersByTimeAsync(FMP_FOREGROUND_MAX_WAIT_MS - 1);
        expect(render.released).toBeLessThan(1_000);

        await vi.advanceTimersByTimeAsync(1);
        expect(render.released).toBe(1_000);
    });

    it('배치는 1분까지 기다린다', async () => {
        const batch = send(1_000, runAsBatchWork);

        await vi.advanceTimersByTimeAsync(FMP_BATCH_MAX_WAIT_MS - 1);
        expect(batch.released).toBeLessThan(1_000);

        await vi.advanceTimersByTimeAsync(1);
        expect(batch.released).toBe(1_000);
    });

    it('빌드 단계에서는 기다리지 않는다', async () => {
        vi.stubEnv('NEXT_PHASE', 'phase-production-build');
        const build = send(FMP_RATE_BURST * 10);

        await vi.advanceTimersByTimeAsync(0);

        expect(build.released).toBe(FMP_RATE_BURST * 10);
    });

    it('모듈이 둘로 평가돼도 같은 자리를 나눠 쓴다', async () => {
        vi.resetModules();
        const other = await import('@/shared/api/fmp/fmpRateLimiter');
        send(FMP_RATE_BURST);
        const counter = { released: 0 };
        void other.waitForFmpSlot().then(() => {
            counter.released += 1;
        });

        await vi.advanceTimersByTimeAsync(0);
        expect(counter.released).toBe(0);

        await vi.advanceTimersByTimeAsync(MS_PER_SLOT);
        expect(counter.released).toBe(1);
    });

    it('간격이 지난 뒤의 첫 호출이 지난 호출량을 한 줄로 남긴다', async () => {
        send(FMP_RATE_BURST + 2);
        await vi.advanceTimersByTimeAsync(FMP_USAGE_LOG_INTERVAL_MS - 1);
        await waitForFmpSlot();
        expect(console.info).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(1);
        await waitForFmpSlot();

        expect(console.info).toHaveBeenCalledTimes(1);
        expect(console.info).toHaveBeenCalledWith('[fmp-rate]', {
            seconds: FMP_USAGE_LOG_INTERVAL_MS / MS_PER_SECOND,
            calls: FMP_RATE_BURST + 3,
            waited: 2,
            maxWaitMs: 2 * MS_PER_SLOT,
            overflowed: 0,
        });
    });

    it('한도를 넘겨 보낸 호출을 로그에 센다', async () => {
        const count = 100;
        send(count, runWithRenderBudget);
        await vi.advanceTimersByTimeAsync(FMP_USAGE_LOG_INTERVAL_MS);
        await waitForFmpSlot();

        // 최대 대기와 같은 순간에 차는 마지막 자리는 쓰지 못한다(기다리던 호출이 모두 떠난 뒤다).
        const admitted =
            FMP_RATE_BURST + FMP_FOREGROUND_MAX_WAIT_MS / MS_PER_SLOT - 1;
        expect(console.info).toHaveBeenCalledWith(
            '[fmp-rate]',
            expect.objectContaining({
                calls: count,
                maxWaitMs: FMP_FOREGROUND_MAX_WAIT_MS,
                overflowed: count - admitted,
            })
        );
    });
});
