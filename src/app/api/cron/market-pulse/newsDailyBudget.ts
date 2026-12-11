import { getRedisClient } from '@/shared/cache/redisClient';
import { SECONDS_PER_HOUR } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { NewsAnalyzeBudget, NewsBudgetScope } from './types';

/** UTC 날짜가 키라 다음 날 새로 열리고, TTL은 그 하루(와 시계 어긋남)를 덮는다. */
const BUDGET_TTL_SECONDS = 36 * SECONDS_PER_HOUR;

const keyFor = (now: Date, scope?: NewsBudgetScope): string =>
    `market-pulse:news-analyzed${scope === undefined ? '' : `:${scope}`}:${now.toISOString().slice(0, 10)}`;

/**
 * 뉴스 보강의 하루 카운터. Redis가 없거나 던지면 `used`는 0이라 상한 없이 tick별 한도만 적용된다 —
 * 상한은 비용 안전장치이지 정확성 장치가 아니라 막히는 쪽보다 열리는 쪽이 낫다.
 */
export function createRedisNewsBudget(): NewsAnalyzeBudget {
    return {
        async used(now, scope) {
            const redis = getRedisClient();
            if (redis === null) return 0;
            try {
                const value = await redis.get<number | string | null>(
                    keyFor(now, scope)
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
        async record(now, count, scope) {
            const redis = getRedisClient();
            if (redis === null || count <= 0) return;
            try {
                // 한국 몫은 전체 카운터에도 더한다: 전체는 늘 미국·한국 합이라 800 상한이 둘을 함께 센다.
                const keys =
                    scope === undefined
                        ? [keyFor(now)]
                        : [keyFor(now), keyFor(now, scope)];
                const tx = redis.multi();
                for (const key of keys) {
                    tx.incrby(key, count).expire(key, BUDGET_TTL_SECONDS);
                }
                await tx.exec();
            } catch (error) {
                console.error(
                    '[market-pulse] news budget write failed:',
                    redactDbErrorForLog(error)
                );
            }
        },
    };
}
