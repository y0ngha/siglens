import 'server-only';
import { getRedisClient } from '@/shared/cache/redisClient';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { isRecord } from '@/shared/lib/isRecord';

/**
 * 시장 기대 Redis 키의 공통 입출력. 읽기·쓰기 실패는 삼키고 로그만 남긴다 — 이 캐시는 수집 결과의 사본이라 Redis가
 * 없거나 죽어도 다음 tick이 다시 채우고 페이지는 마지막 저장분(DB)으로 돌아간다.
 */

/** 값이 JSON 객체이면 돌려준다(Upstash가 JSON을 자동으로 풀어 준다). 키가 없거나 읽기 실패·모양 불일치면 `null`. */
export async function readRedisRecord(
    key: string
): Promise<Record<string, unknown> | null> {
    const redis = getRedisClient();
    if (redis === null) return null;
    try {
        const value = await redis.get<unknown>(key);
        return isRecord(value) ? value : null;
    } catch (error) {
        console.error(
            '[market-expectations] redis read failed:',
            key,
            redactDbErrorForLog(error)
        );
        return null;
    }
}

/** 값을 JSON으로 쓰고 TTL을 건다. 쓰였으면 true. */
export async function writeRedisRecord(
    key: string,
    value: object,
    ttlSeconds: number
): Promise<boolean> {
    const redis = getRedisClient();
    if (redis === null) return false;
    try {
        await redis.set(key, value, { ex: ttlSeconds });
        return true;
    } catch (error) {
        console.error(
            '[market-expectations] redis write failed:',
            key,
            redactDbErrorForLog(error)
        );
        return false;
    }
}

/** 키의 TTL을 `ttlSeconds`로 다시 건다(값은 그대로). 키가 있어 갱신됐으면 true, 키가 없거나 실패하면 false. */
export async function touchRedisRecord(
    key: string,
    ttlSeconds: number
): Promise<boolean> {
    const redis = getRedisClient();
    if (redis === null) return false;
    try {
        return (await redis.expire(key, ttlSeconds)) === 1;
    } catch (error) {
        console.error(
            '[market-expectations] redis expire failed:',
            key,
            redactDbErrorForLog(error)
        );
        return false;
    }
}
