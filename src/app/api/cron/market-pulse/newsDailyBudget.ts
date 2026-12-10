import { getRedisClient } from '@/shared/cache/redisClient';
import { SECONDS_PER_HOUR } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { NewsAnalyzeBudget } from './types';

/** UTC 날짜가 키라 다음 날 새로 열리고, TTL은 그 하루(와 시계 어긋남)를 덮는다. */
const BUDGET_TTL_SECONDS = 36 * SECONDS_PER_HOUR;

const keyFor = (now: Date): string =>
    `market-pulse:news-analyzed:${now.toISOString().slice(0, 10)}`;

/**
 * 뉴스 보강의 하루 카운터. Redis가 없거나 던지면 `used`는 0이라 상한 없이 tick별 한도만 적용된다 —
 * 상한은 비용 안전장치이지 정확성 장치가 아니라 막히는 쪽보다 열리는 쪽이 낫다.
 */
export function createRedisNewsBudget(): NewsAnalyzeBudget {
    return {
        async used(now) {
            const redis = getRedisClient();
            if (redis === null) return 0;
            try {
                const value = await redis.get<number | string | null>(
                    keyFor(now)
                );
                const count = Number(value ?? 0);
                return Number.isFinite(count) ? count : 0;
            } catch (error) {
                console.error(
                    '[market-pulse] news budget read failed:',
                    redactDbErrorForLog(error)
                );
                return 0;
            }
        },
        async record(now, count) {
            const redis = getRedisClient();
            if (redis === null || count <= 0) return;
            try {
                const key = keyFor(now);
                await redis
                    .multi()
                    .incrby(key, count)
                    .expire(key, BUDGET_TTL_SECONDS)
                    .exec();
            } catch (error) {
                console.error(
                    '[market-pulse] news budget write failed:',
                    redactDbErrorForLog(error)
                );
            }
        },
    };
}
