const redis = vi.hoisted(() => ({
    get: vi.fn(),
    set: vi.fn(),
    client: null as { get: unknown; set: unknown } | null,
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: () => redis.client,
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { redisExpectationCache } from '@/entities/market-expectations/api/expectationCache';
import type { ZqRaw } from '@/entities/market-expectations/model';
import { SECONDS_PER_HOUR } from '@/shared/config/time';

const NOW = new Date('2026-12-10T22:05:00Z');
const hoursAgo = (hours: number): string =>
    new Date(NOW.getTime() - hours * 3_600_000).toISOString();

const raw = (asOf: string): ZqRaw => ({ asOf, contracts: [], missing: [] });

beforeEach(() => {
    redis.get.mockReset();
    redis.set.mockReset();
    redis.client = { get: redis.get, set: redis.set };
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe('가족별 최신값', () => {
    it('가족 키에 3시간 TTL로 쓴다', async () => {
        redis.set.mockResolvedValue('OK');
        const latest = { asOf: NOW.toISOString(), items: [] };

        const written = await redisExpectationCache.writeLatest(
            'policy_rate',
            latest
        );

        expect(written).toBe(true);
        expect(redis.set).toHaveBeenCalledWith(
            'mx:latest:v1:policy_rate',
            latest,
            {
                ex: 3 * SECONDS_PER_HOUR,
            }
        );
    });

    it('저장된 값을 그대로 읽는다', async () => {
        const latest = { asOf: NOW.toISOString(), items: [] };
        redis.get.mockResolvedValue(latest);

        expect(await redisExpectationCache.readLatest('macro_print')).toEqual(
            latest
        );
        expect(redis.get).toHaveBeenCalledWith('mx:latest:v1:macro_print');
    });

    it('모양이 다른 값은 없는 것으로 본다', async () => {
        redis.get.mockResolvedValue({ items: 'nope' });

        expect(
            await redisExpectationCache.readLatest('macro_print')
        ).toBeNull();
    });

    it('읽기가 던지면 null이다(캐시 장애가 수집을 막지 않는다)', async () => {
        redis.get.mockRejectedValue(new Error('timeout'));

        expect(
            await redisExpectationCache.readLatest('macro_print')
        ).toBeNull();
    });

    it('쓰기가 던지면 false다', async () => {
        redis.set.mockRejectedValue(new Error('timeout'));

        expect(
            await redisExpectationCache.writeLatest('macro_print', {
                asOf: NOW.toISOString(),
                items: [],
            })
        ).toBe(false);
    });

    it('Redis가 없으면 읽기는 null, 쓰기는 false다', async () => {
        redis.client = null;

        expect(
            await redisExpectationCache.readLatest('macro_print')
        ).toBeNull();
        expect(
            await redisExpectationCache.writeLatest('macro_print', {
                asOf: NOW.toISOString(),
                items: [],
            })
        ).toBe(false);
        // 클라이언트가 없는 것은 장애가 아니다: 호출을 시도했다가 던져서 오류 로그를 남기면 안 된다.
        expect(console.error).not.toHaveBeenCalled();
        expect(redis.get).not.toHaveBeenCalled();
        expect(redis.set).not.toHaveBeenCalled();
    });

    it('asOf가 없는 값은 없는 것으로 본다', async () => {
        redis.get.mockResolvedValue({ items: [] });

        expect(
            await redisExpectationCache.readLatest('macro_print')
        ).toBeNull();
    });

    it('키가 없으면 null이다', async () => {
        redis.get.mockResolvedValue(null);

        expect(
            await redisExpectationCache.readLatest('macro_print')
        ).toBeNull();
    });
});

describe('ZQ 마지막 정상 원본', () => {
    it('26시간 TTL로 쓴다', async () => {
        redis.set.mockResolvedValue('OK');
        const value = raw(NOW.toISOString());

        await redisExpectationCache.writeZqRaw(value);

        expect(redis.set).toHaveBeenCalledWith('mx:zq:raw', value, {
            ex: 26 * SECONDS_PER_HOUR,
        });
    });

    it('26시간 안이면 읽는다', async () => {
        const value = raw(hoursAgo(25.9));
        redis.get.mockResolvedValue(value);

        expect(await redisExpectationCache.readZqRaw(NOW)).toEqual(value);
    });

    it('26시간을 넘으면 키가 남아 있어도 쓰지 않는다', async () => {
        redis.get.mockResolvedValue(raw(hoursAgo(26.1)));

        expect(await redisExpectationCache.readZqRaw(NOW)).toBeNull();
    });

    it('정확히 26시간이면 아직 쓴다(경계 포함)', async () => {
        const value = raw(hoursAgo(26));
        redis.get.mockResolvedValue(value);

        expect(await redisExpectationCache.readZqRaw(NOW)).toEqual(value);
    });

    it('키가 없으면 null이다', async () => {
        redis.get.mockResolvedValue(null);

        expect(await redisExpectationCache.readZqRaw(NOW)).toBeNull();
    });

    it('contracts가 배열이 아니면 쓰지 않는다', async () => {
        redis.get.mockResolvedValue({ asOf: hoursAgo(1), contracts: 'x' });

        expect(await redisExpectationCache.readZqRaw(NOW)).toBeNull();
    });

    it('asOf가 문자열이 아니면 날짜로 읽히더라도 쓰지 않는다', async () => {
        // 배열은 문자열로 바뀌어 `Date.parse`가 읽는다 — 타입 검사가 없으면 새 값으로 통과한다.
        redis.get.mockResolvedValue({ asOf: [hoursAgo(1)], contracts: [] });

        expect(await redisExpectationCache.readZqRaw(NOW)).toBeNull();
    });

    it('asOf를 읽을 수 없는 값은 쓰지 않는다', async () => {
        redis.get.mockResolvedValue({ asOf: 'yesterday', contracts: [] });

        expect(await redisExpectationCache.readZqRaw(NOW)).toBeNull();
    });
});

describe('느리게 바뀌는 출처의 사본', () => {
    it('이름으로 키를 나눠 TTL과 함께 쓴다', async () => {
        redis.set.mockResolvedValue('OK');

        await redisExpectationCache.writeSource('cftc', [], 21_600);

        expect(redis.set).toHaveBeenCalledWith(
            'mx:source:v1:cftc',
            { items: [] },
            { ex: 21_600 }
        );
    });

    it('항목 배열을 읽고, 없으면 null이다', async () => {
        redis.get.mockResolvedValueOnce({ items: [{ subject: 'x' }] });
        redis.get.mockResolvedValueOnce(null);

        expect(await redisExpectationCache.readSource('fred')).toEqual([
            { subject: 'x' },
        ]);
        expect(await redisExpectationCache.readSource('fred')).toBeNull();
    });
});
