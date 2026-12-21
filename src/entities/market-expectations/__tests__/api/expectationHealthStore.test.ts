const redis = vi.hoisted(() => ({
    get: vi.fn(),
    set: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: () => ({ get: redis.get, set: redis.set }),
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { redisHealthStore } from '@/entities/market-expectations/api/expectationHealthStore';
import { EMPTY_HEALTH } from '@/entities/market-expectations/lib/sourceHealth';
import { SECONDS_PER_DAY } from '@/shared/config/time';

beforeEach(() => {
    redis.get.mockReset();
    redis.set.mockReset();
});

describe('redisHealthStore', () => {
    it('저장된 상태를 읽는다', async () => {
        redis.get.mockResolvedValue({
            lastOkAt: '2026-12-10T10:00:00.000Z',
            failingSince: '2026-12-10T11:00:00.000Z',
        });

        expect(await redisHealthStore.read('fred')).toEqual({
            lastOkAt: '2026-12-10T10:00:00.000Z',
            failingSince: '2026-12-10T11:00:00.000Z',
        });
        expect(redis.get).toHaveBeenCalledWith('mx:health:v1:fred');
    });

    it('부분 단위는 부분 이름까지 키에 붙인다', async () => {
        redis.get.mockResolvedValue(null);

        await redisHealthStore.read('fred:T10YIE');

        expect(redis.get).toHaveBeenCalledWith('mx:health:v1:fred:T10YIE');
    });

    it('기록이 없으면 빈 상태다', async () => {
        redis.get.mockResolvedValue(null);

        expect(await redisHealthStore.read('zq')).toEqual(EMPTY_HEALTH);
    });

    it('필드 모양이 틀린 기록은 빈 상태로 본다', async () => {
        redis.get.mockResolvedValue({ lastOkAt: 5 });

        expect(await redisHealthStore.read('zq')).toEqual(EMPTY_HEALTH);
    });

    it('lastOkAt이 null인 기록도 그대로 읽는다', async () => {
        redis.get.mockResolvedValue({
            lastOkAt: null,
            failingSince: '2026-12-10T11:00:00.000Z',
        });

        expect(await redisHealthStore.read('fred')).toEqual({
            lastOkAt: null,
            failingSince: '2026-12-10T11:00:00.000Z',
        });
    });

    it('failingSince가 null인 기록도 그대로 읽는다', async () => {
        redis.get.mockResolvedValue({
            lastOkAt: '2026-12-10T10:00:00.000Z',
            failingSince: null,
        });

        expect(await redisHealthStore.read('fred')).toEqual({
            lastOkAt: '2026-12-10T10:00:00.000Z',
            failingSince: null,
        });
    });

    it('쓰기가 성공하면 경고를 남기지 않는다', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        redis.set.mockResolvedValue('OK');

        await redisHealthStore.write('kalshi', EMPTY_HEALTH);

        expect(warn).not.toHaveBeenCalled();
        vi.restoreAllMocks();
    });

    it('상태를 7일 TTL로 쓴다', async () => {
        redis.set.mockResolvedValue('OK');
        const state = {
            lastOkAt: null,
            failingSince: '2026-12-10T11:00:00.000Z',
        };

        await redisHealthStore.write('kalshi', state);

        expect(redis.set).toHaveBeenCalledWith('mx:health:v1:kalshi', state, {
            ex: 7 * SECONDS_PER_DAY,
        });
    });

    it('쓰기가 실패하면 알림이 서지 않는다는 경고를 남긴다', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
        redis.set.mockRejectedValue(new Error('down'));

        await redisHealthStore.write('kalshi', EMPTY_HEALTH);

        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('source alerts cannot fire')
        );
        vi.restoreAllMocks();
    });
});
