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

    it('중지 요청은 주체 키에 멈출 턴(또는 요청 시각)을 15분 동안 남긴다', async () => {
        expect(await requestTurnStop('guest:g1', { now: 1_000 })).toBe(true);
        expect(redis.set).toHaveBeenCalledWith(
            'agent:turn-stop:guest:g1',
            '1000',
            { ex: 900 }
        );
        expect(await requestTurnStop('u1', { turnStartedAt: 1_500 })).toBe(
            true
        );
        expect(redis.set).toHaveBeenCalledWith(
            'agent:turn-stop:u1',
            'turn:1500',
            { ex: 900 }
        );
    });

    it('턴을 가리키는 표시는 그 턴만 멈춘다 — 늦게 닿은 중지가 다음 턴을 멈추지 않는다', async () => {
        redis.get.mockResolvedValue('turn:1500');
        expect(await isTurnStopRequested('u1', 1_500)).toBe(true);
        expect(await isTurnStopRequested('u1', 1_400)).toBe(false);
        expect(await isTurnStopRequested('u1', 1_600)).toBe(false);
    });

    it('시각만 적힌 표시는 그 시각 이전에 시작한 턴만 멈춘다', async () => {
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
        expect(await requestTurnStop('u1', { now: 1 })).toBe(false);
        expect(await isTurnStopRequested('u1', 0)).toBe(false);
        mockGetRedisClient.mockReturnValue(redis);
        redis.set.mockRejectedValue(new Error('down'));
        redis.get.mockRejectedValue(new Error('down'));
        expect(await requestTurnStop('u1', { now: 1 })).toBe(false);
        expect(await isTurnStopRequested('u1', 0)).toBe(false);
    });
});
