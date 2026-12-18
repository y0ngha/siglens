const { redis, mockGetRedisClient } = vi.hoisted(() => ({
    redis: { set: vi.fn(), get: vi.fn() },
    mockGetRedisClient: vi.fn(),
}));
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: mockGetRedisClient,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    isTurnStopRequested,
    requestTurnStop,
} from '@/app/api/ai/chat/turnStop';

describe('turnStop', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetRedisClient.mockReturnValue(redis);
        redis.set.mockReset().mockResolvedValue('OK');
        redis.get.mockReset().mockResolvedValue(null);
    });

    it('중지 요청은 주체 키에 요청 시각을 15분 동안 남긴다', async () => {
        expect(await requestTurnStop('guest:g1', 1_000)).toBe(true);
        expect(redis.set).toHaveBeenCalledWith(
            'agent:turn-stop:guest:g1',
            '1000',
            { ex: 900 }
        );
    });

    it('표시 시각이 턴 시작 시각 이후일 때만 중지로 본다', async () => {
        redis.get.mockResolvedValue('2000');
        expect(await isTurnStopRequested('u1', 1_999)).toBe(true);
        expect(await isTurnStopRequested('u1', 2_000)).toBe(true);
        expect(await isTurnStopRequested('u1', 2_001)).toBe(false);
        expect(redis.get).toHaveBeenCalledWith('agent:turn-stop:u1');
    });

    it('표시가 없으면 중지가 아니다', async () => {
        expect(await isTurnStopRequested('u1', 0)).toBe(false);
    });

    it('Redis가 없거나 실패하면 저장은 false, 읽기는 중지 아님으로 넘긴다', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        mockGetRedisClient.mockReturnValue(null);
        expect(await requestTurnStop('u1', 1)).toBe(false);
        expect(await isTurnStopRequested('u1', 0)).toBe(false);
        mockGetRedisClient.mockReturnValue(redis);
        redis.set.mockRejectedValue(new Error('down'));
        redis.get.mockRejectedValue(new Error('down'));
        expect(await requestTurnStop('u1', 1)).toBe(false);
        expect(await isTurnStopRequested('u1', 0)).toBe(false);
    });
});
