import { createRedisSlot } from '@/shared/cache/createRedisSlot';
import { getRedisClient } from '@/shared/cache/redisClient';
import { SECONDS_PER_HOUR } from '@/shared/config/time';
import type { SnapshotFailureTracker } from './types';

const FAILURE_COUNT_KEY = 'market-pulse:snapshot-failures';

/** 마지막 실패에서 이만큼 지나면 연속 실패를 잊는다. tick 4번(1시간) 사이를 덮되, 크론이 멈춘 뒤 옛 횟수가 남지 않게 한다. */
const FAILURE_COUNT_TTL_SECONDS = 2 * SECONDS_PER_HOUR;

/** 하루 한 번 표식. UTC 날짜가 키라 다음 날 새로 열리고, TTL은 그 하루를 덮는다. */
const DAILY_ALERT_TTL_SECONDS = 36 * SECONDS_PER_HOUR;

const utcDay = (now: Date): string => now.toISOString().slice(0, 10);

const dailyAlertSlot = createRedisSlot(
    (day: string) => `market-pulse:snapshot-alert:${day}`,
    DAILY_ALERT_TTL_SECONDS,
    '[market-pulse] alert slot'
);

/**
 * Redis 기반 추적기. Redis가 없으면 횟수가 서지 않아(`recordFailure` → 0) 알림이 나가지 않는다 — 알림 장치가 없어서
 * 메일 폭풍이 나는 쪽보다 조용한 쪽이 낫다.
 */
export function createRedisFailureTracker(): SnapshotFailureTracker {
    return {
        async recordSuccess() {
            await getRedisClient()?.del(FAILURE_COUNT_KEY);
        },
        async recordFailure() {
            const redis = getRedisClient();
            if (redis === null) return 0;
            // INCR과 EXPIRE를 한 트랜잭션으로 보낸다 — 따로 보내면 둘 사이에서 죽었을 때 TTL 없는 카운터가 남는다.
            const [count] = await redis
                .multi()
                .incr(FAILURE_COUNT_KEY)
                .expire(FAILURE_COUNT_KEY, FAILURE_COUNT_TTL_SECONDS)
                .exec<[number, number]>();
            return typeof count === 'number' ? count : 0;
        },
        claimDailyAlert(now) {
            return dailyAlertSlot.tryAcquire(utcDay(now));
        },
        releaseDailyAlert(now) {
            return dailyAlertSlot.release(utcDay(now));
        },
    };
}
