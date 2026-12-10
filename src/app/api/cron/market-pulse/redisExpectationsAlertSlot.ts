import { createRedisSlot } from '@/shared/cache/createRedisSlot';
import { SECONDS_PER_HOUR } from '@/shared/config/time';
import type { ExpectationsDeps } from './types';

/** 하루 한 번 표식. UTC 날짜가 키라 다음 날 새로 열리고, TTL은 그 하루를 덮는다. */
const DAILY_ALERT_TTL_SECONDS = 36 * SECONDS_PER_HOUR;

const utcDay = (now: Date): string => now.toISOString().slice(0, 10);

const slot = createRedisSlot(
    (day: string) => `market-pulse:expectations-alert:${day}`,
    DAILY_ALERT_TTL_SECONDS,
    '[market-pulse] expectations alert slot'
);

export const redisExpectationsAlertSlot: ExpectationsDeps['alertSlot'] = {
    claim: now => slot.tryAcquire(utcDay(now)),
    release: now => slot.release(utcDay(now)),
};
