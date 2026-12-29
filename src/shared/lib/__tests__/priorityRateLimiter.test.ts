import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    createPriorityRateLimiter,
    type RateLimitSlot,
} from '@/shared/lib/priorityRateLimiter';

const PRIORITIES = ['first', 'second'] as const;
/** 분당 60건이면 1초에 한 자리가 찬다. */
const PER_MINUTE = 60;
const LONG_WAIT_MS = 1_000_000;

describe('createPriorityRateLimiter', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    /** 풀린 호출의 이름을 순서대로 모은다. */
    function recorder(limiter: {
        take(
            priority: (typeof PRIORITIES)[number],
            maxWaitMs: number
        ): Promise<RateLimitSlot>;
    }) {
        const released: string[] = [];
        return {
            released,
            take: (
                name: string,
                priority: (typeof PRIORITIES)[number] = 'first',
                maxWaitMs = LONG_WAIT_MS
            ): Promise<RateLimitSlot> =>
                limiter.take(priority, maxWaitMs).then(slot => {
                    released.push(name);
                    return slot;
                }),
        };
    }

    it('쌓아 둔 자리만큼은 기다리지 않고, 다음 호출은 자리가 찰 때 풀린다', async () => {
        const { released, take } = recorder(
            createPriorityRateLimiter(PRIORITIES, {
                perMinute: PER_MINUTE,
                burst: 2,
            })
        );

        const slots = [take('a'), take('b'), take('c')];
        await vi.advanceTimersByTimeAsync(0);
        expect(released).toEqual(['a', 'b']);

        await vi.advanceTimersByTimeAsync(999);
        expect(released).toEqual(['a', 'b']);

        await vi.advanceTimersByTimeAsync(1);
        expect(released).toEqual(['a', 'b', 'c']);
        expect(await Promise.all(slots)).toEqual([
            { waitedMs: 0, overflowed: false },
            { waitedMs: 0, overflowed: false },
            { waitedMs: 1000, overflowed: false },
        ]);
    });

    it('기다리는 호출이 끊이지 않아도 1분에 burst + perMinute개까지만 풀린다', async () => {
        const { released, take } = recorder(
            createPriorityRateLimiter(PRIORITIES, {
                perMinute: PER_MINUTE,
                burst: 5,
            })
        );

        Array.from({ length: 200 }, (_, i) => take(String(i)));
        await vi.advanceTimersByTimeAsync(60_000);

        expect(released).toHaveLength(5 + PER_MINUTE);
        expect(released).toEqual(
            Array.from({ length: 5 + PER_MINUTE }, (_, i) => String(i))
        );
    });

    it('앞선 우선순위가 먼저 풀리고, 같은 우선순위는 부른 순서대로 풀린다', async () => {
        const { released, take } = recorder(
            createPriorityRateLimiter(PRIORITIES, {
                perMinute: PER_MINUTE,
                burst: 1,
            })
        );

        take('burst');
        take('low-1', 'second');
        take('low-2', 'second');
        take('high-1', 'first');
        take('high-2', 'first');
        await vi.advanceTimersByTimeAsync(4_000);

        expect(released).toEqual([
            'burst',
            'high-1',
            'high-2',
            'low-1',
            'low-2',
        ]);
    });

    it('최대 대기를 넘기면 거절하지 않고 overflowed로 풀리며, 자리를 쓰지 않는다', async () => {
        const { released, take } = recorder(
            createPriorityRateLimiter(PRIORITIES, {
                perMinute: PER_MINUTE,
                burst: 1,
            })
        );

        take('burst');
        const impatient = take('impatient', 'second', 500);
        take('patient', 'second');
        await vi.advanceTimersByTimeAsync(500);

        expect(released).toEqual(['burst', 'impatient']);
        expect(await impatient).toEqual({ waitedMs: 500, overflowed: true });

        await vi.advanceTimersByTimeAsync(500);
        expect(released).toEqual(['burst', 'impatient', 'patient']);
    });

    it('오래 쉬어도 burst보다 많이 쌓지 않는다', async () => {
        const { released, take } = recorder(
            createPriorityRateLimiter(PRIORITIES, {
                perMinute: PER_MINUTE,
                burst: 2,
            })
        );

        await vi.advanceTimersByTimeAsync(600_000);
        ['a', 'b', 'c'].forEach(name => take(name));
        await vi.advanceTimersByTimeAsync(0);

        expect(released).toEqual(['a', 'b']);
    });

    it('시스템 시계가 뒤로 가도 쌓인 자리를 잃지 않는다', async () => {
        const { released, take } = recorder(
            createPriorityRateLimiter(PRIORITIES, {
                perMinute: PER_MINUTE,
                burst: 1,
            })
        );

        vi.setSystemTime(Date.now() - 3_600_000);
        take('a');
        await vi.advanceTimersByTimeAsync(0);

        expect(released).toEqual(['a']);
    });
});
