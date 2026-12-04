vi.mock('server-only', () => ({}));

const { redis } = vi.hoisted(() => {
    const store = new Map<string, number>();
    return {
        redis: {
            store,
            available: true as boolean,
            failing: false as boolean,
            client: {
                incrby: vi.fn(async (key: string, n: number) => {
                    if (redis.failing) throw new Error('boom');
                    const next = (store.get(key) ?? 0) + n;
                    store.set(key, next);
                    return next;
                }),
                expire: vi.fn(
                    async (_key: string, _ttl: number, _option?: string) => 1
                ),
                del: vi.fn(async (key: string) => {
                    if (redis.failing) throw new Error('boom');
                    store.delete(key);
                    return 1;
                }),
            },
        },
    };
});
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: () => (redis.available ? redis.client : null),
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    clearXSearchDeferrals,
    countXSearchDeferral,
    X_SEARCH_DEFERRALS_MAX,
} from '../xSearchDeferrals';

const KEY = 'x:company-search-deferrals:v1:ZZZZ';

beforeEach(() => {
    redis.store.clear();
    redis.available = true;
    redis.failing = false;
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('회사 계정 검색의 미룬 횟수', () => {
    it('부를 때마다 하나씩 올린 값을 돌려주고, 상한은 3이다', async () => {
        expect(X_SEARCH_DEFERRALS_MAX).toBe(3);
        expect(await countXSearchDeferral('ZZZZ')).toBe(1);
        expect(await countXSearchDeferral('ZZZZ')).toBe(2);
        expect(await countXSearchDeferral('ZZZZ')).toBe(3);
        expect(redis.store.get(KEY)).toBe(3);
    });

    it('종목마다 따로 세고, 키에 30일 TTL을 건다(없는 키에만)', async () => {
        await countXSearchDeferral('ZZZZ');
        expect(await countXSearchDeferral('YYYY')).toBe(1);
        expect(redis.client.expire).toHaveBeenCalledWith(
            KEY,
            30 * 86_400,
            'NX'
        );
    });

    it('지우면 처음부터 다시 센다', async () => {
        await countXSearchDeferral('ZZZZ');
        await countXSearchDeferral('ZZZZ');
        await clearXSearchDeferrals('ZZZZ');
        expect(redis.store.has(KEY)).toBe(false);
        expect(await countXSearchDeferral('ZZZZ')).toBe(1);
    });

    it('세지 못하면 0이다 — 호출부가 결론을 내지 않는다(Redis 없음·실패)', async () => {
        redis.available = false;
        expect(await countXSearchDeferral('ZZZZ')).toBe(0);
        redis.available = true;
        redis.failing = true;
        expect(await countXSearchDeferral('ZZZZ')).toBe(0);
    });

    it('지우기는 Redis가 없거나 실패해도 던지지 않는다', async () => {
        redis.available = false;
        await expect(clearXSearchDeferrals('ZZZZ')).resolves.toBeUndefined();
        redis.available = true;
        redis.failing = true;
        await expect(clearXSearchDeferrals('ZZZZ')).resolves.toBeUndefined();
    });
});
