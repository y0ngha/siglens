import { MS_PER_MINUTE } from '@/shared/config/time';

/** {@link createPriorityRateLimiter} 설정. */
export interface PriorityRateLimiterOptions {
    /** 자리가 채워지는 속도(분당). */
    perMinute: number;
    /** 한가할 때 쌓아 두는 자리 수. 이만큼은 몰려 와도 기다리지 않는다. */
    burst: number;
}

/** 자리 하나를 받은 결과. */
export interface RateLimitSlot {
    /** 기다린 시간(ms). */
    waitedMs: number;
    /** 최대 대기를 채우도록 자리가 나지 않아 한도를 넘겨 보내는 호출인가. */
    overflowed: boolean;
}

export interface PriorityRateLimiter<P extends string> {
    /**
     * 자리가 날 때까지 기다린다. **거절하지 않는다** — `maxWaitMs`가 지나면 `overflowed: true`로 풀린다.
     */
    take(priority: P, maxWaitMs: number): Promise<RateLimitSlot>;
}

interface Waiter {
    /** 우선순위 번호. 작을수록 먼저 풀린다. */
    rank: number;
    admit(): void;
}

/**
 * 토큰 버킷 속도 제한기. 어느 60초를 잘라도 자리는 `burst + perMinute`개를 넘지 않는다.
 *
 * 기다리는 호출은 `priorities`에 적은 순서로 풀리고, 같은 우선순위 안에서는 부른 순서대로 풀린다(FIFO).
 * 시계는 `Date.now`와 `setTimeout`이다. 프로세스 안에서만 센다.
 *
 * @param priorities 먼저 보낼 순서
 */
export function createPriorityRateLimiter<P extends string>(
    priorities: readonly P[],
    { perMinute, burst }: PriorityRateLimiterOptions
): PriorityRateLimiter<P> {
    const msPerSlot = MS_PER_MINUTE / perMinute;
    /** 기다리는 호출. 부른 순서를 지킨다. */
    const waiters = new Set<Waiter>();
    const state = {
        slots: burst,
        refilledAt: Date.now(),
        timer: null as ReturnType<typeof setTimeout> | null,
    };

    const refill = (): void => {
        const now = Date.now();
        // 시스템 시계가 뒤로 가도 자리가 줄지 않는다.
        const elapsedMs = Math.max(0, now - state.refilledAt);
        state.slots = Math.min(burst, state.slots + elapsedMs / msPerSlot);
        state.refilledAt = now;
    };

    const nextWaiter = (): Waiter | undefined =>
        [...waiters].reduce<Waiter | undefined>(
            (first, waiter) =>
                first === undefined || waiter.rank < first.rank
                    ? waiter
                    : first,
            undefined
        );

    const drain = (): void => {
        state.timer = null;
        refill();
        let waiter = nextWaiter();
        while (waiter !== undefined && state.slots >= 1) {
            waiters.delete(waiter);
            state.slots -= 1;
            waiter.admit();
            waiter = nextWaiter();
        }
        if (waiter !== undefined) scheduleDrain();
    };

    const scheduleDrain = (): void => {
        if (state.timer !== null) return;
        state.timer = setTimeout(
            drain,
            Math.ceil((1 - state.slots) * msPerSlot)
        );
    };

    return {
        take: (priority, maxWaitMs) => {
            refill();
            if (state.slots >= 1 && waiters.size === 0) {
                state.slots -= 1;
                return Promise.resolve({ waitedMs: 0, overflowed: false });
            }
            const startedAt = Date.now();
            return new Promise<RateLimitSlot>(resolve => {
                const settle = (overflowed: boolean): void =>
                    resolve({ waitedMs: Date.now() - startedAt, overflowed });
                const waiter: Waiter = {
                    rank: priorities.indexOf(priority),
                    admit: () => {
                        clearTimeout(expiry);
                        settle(false);
                    },
                };
                const expiry = setTimeout(() => {
                    waiters.delete(waiter);
                    settle(true);
                }, maxWaitMs);
                waiters.add(waiter);
                scheduleDrain();
            });
        },
    };
}
