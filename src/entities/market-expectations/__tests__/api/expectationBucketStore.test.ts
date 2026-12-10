const redis = vi.hoisted(() => ({
    get: vi.fn(),
    set: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: () => ({ get: redis.get, set: redis.set }),
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { redisBucketStore } from '@/entities/market-expectations/api/expectationBucketStore';
import { SECONDS_PER_DAY } from '@/shared/config/time';

beforeEach(() => {
    redis.get.mockReset();
    redis.set.mockReset();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('redisBucketStore', () => {
    it('저장된 서명을 mx 네임스페이스 키에서 읽는다', async () => {
        redis.get.mockResolvedValue({ 'kalshi:a:H0': 60 });

        expect(await redisBucketStore.read()).toEqual({ 'kalshi:a:H0': 60 });
        expect(redis.get).toHaveBeenCalledWith('mx:bucketsig:v1');
    });

    it('빈 서명도 서명이다(null과 구분한다)', async () => {
        redis.get.mockResolvedValue({});

        expect(await redisBucketStore.read()).toEqual({});
    });

    it('기록이 없으면 null이다', async () => {
        redis.get.mockResolvedValue(null);

        expect(await redisBucketStore.read()).toBeNull();
    });

    it('값이 숫자가 아닌 기록은 null로 본다', async () => {
        redis.get.mockResolvedValue({ 'kalshi:a:H0': '60' });

        expect(await redisBucketStore.read()).toBeNull();
    });

    it('2일 TTL로 쓴다', async () => {
        redis.set.mockResolvedValue('OK');

        await redisBucketStore.write({ 'kalshi:a:H0': 60 });

        expect(redis.set).toHaveBeenCalledWith(
            'mx:bucketsig:v1',
            { 'kalshi:a:H0': 60 },
            { ex: 2 * SECONDS_PER_DAY }
        );
    });

    it('쓰기가 실패하면 경고를 남긴다', async () => {
        redis.set.mockRejectedValue(new Error('down'));
        vi.spyOn(console, 'error').mockImplementation(() => {});

        await redisBucketStore.write({});

        expect(vi.mocked(console.warn)).toHaveBeenCalledWith(
            expect.stringContaining('bucket signature not stored')
        );
    });
});
