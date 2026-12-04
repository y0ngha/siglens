import 'server-only';
import { getRedisClient } from '@/shared/cache/redisClient';
import { SECONDS_PER_DAY } from '@/shared/config/time';

/**
 * 회사 계정 검색이 결론을 미룬 횟수(종목당). 결론을 미룬 검색은 하루 뒤 다시 하는데, 회사 홈페이지를 끝내 읽을 수 없는
 * 종목(자동 요청을 막는 사이트)은 그대로 두면 매일 검색 단위와 X 조회를 쓴다 — 이 횟수가
 * {@link X_SEARCH_DEFERRALS_MAX}에 닿으면 호출부가 "받아들일 계정이 없다"로 결론을 낸다.
 */
export const X_SEARCH_DEFERRALS_MAX = 3;

const KEY_PREFIX = 'x:company-search-deferrals:v1';
/** 횟수를 기억하는 기간. 미룬 검색은 하루 간격으로 다시 하므로 세 번은 이 안에 든다. */
const DEFERRALS_TTL_SECONDS = 30 * SECONDS_PER_DAY;
const LOG_TAG = '[xPosts]';

function logFailure(step: string, error: unknown): void {
    console.error(`${LOG_TAG} search deferral ${step} failed`, {
        errorName: error instanceof Error ? error.name : 'unknown',
    });
}

/**
 * 이 종목의 미룬 횟수를 하나 올리고 올린 뒤의 값을 돌려준다. 세지 못하면(Redis 없음·실패) 0이다 — 호출부는 결론을
 * 내지 않고 한 번 더 미룬다(세지 못한 채 "계정 없음"으로 굳히지 않는다).
 */
export async function countXSearchDeferral(symbol: string): Promise<number> {
    const redis = getRedisClient();
    if (redis === null) return 0;
    const key = `${KEY_PREFIX}:${symbol}`;
    try {
        const count = await redis.incrby(key, 1);
        await redis.expire(key, DEFERRALS_TTL_SECONDS, 'NX');
        return count;
    } catch (error) {
        logFailure('count', error);
        return 0;
    }
}

/** 이 종목의 미룬 횟수를 지운다(검색이 결론을 냈다). 실패해도 던지지 않는다. */
export async function clearXSearchDeferrals(symbol: string): Promise<void> {
    const redis = getRedisClient();
    if (redis === null) return;
    try {
        await redis.del(`${KEY_PREFIX}:${symbol}`);
    } catch (error) {
        logFailure('clear', error);
    }
}
