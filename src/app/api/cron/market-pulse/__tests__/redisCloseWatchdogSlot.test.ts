const mocks = vi.hoisted(() => ({
    tryAcquire: vi.fn(),
    release: vi.fn(),
    getRedisClient: vi.fn(),
    keyFn: undefined as ((arg: string) => string) | undefined,
    ttl: 0,
}));

vi.mock('@/shared/cache/createRedisSlot', () => ({
    createRedisSlot: (keyFn: (arg: string) => string, ttl: number) => {
        mocks.keyFn = keyFn;
        mocks.ttl = ttl;
        return { tryAcquire: mocks.tryAcquire, release: mocks.release };
    },
}));
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: mocks.getRedisClient,
}));

import { redisCloseWatchdogSlot } from '../redisCloseWatchdogSlot';

describe('redisCloseWatchdogSlot', () => {
    beforeEach(() => vi.clearAllMocks());

    it('Redis가 있으면 세션 날짜로 자리를 잡는다', async () => {
        mocks.getRedisClient.mockReturnValue({});
        mocks.tryAcquire.mockResolvedValue(true);

        const claimed = await redisCloseWatchdogSlot.claimAlert('2026-12-10');

        expect(claimed).toBe(true);
        expect(mocks.tryAcquire).toHaveBeenCalledWith('2026-12-10');
    });

    it('Redis가 없으면 자리를 주지 않는다(15분마다 같은 메일이 반복되지 않게)', async () => {
        mocks.getRedisClient.mockReturnValue(null);

        const claimed = await redisCloseWatchdogSlot.claimAlert('2026-12-10');

        expect(claimed).toBe(false);
        expect(mocks.tryAcquire).not.toHaveBeenCalled();
    });

    it('돌려줄 때도 같은 키다', async () => {
        await redisCloseWatchdogSlot.releaseAlert('2026-12-10');

        expect(mocks.release).toHaveBeenCalledWith('2026-12-10');
    });

    it('키는 감시 전용이고 TTL은 그날 저녁과 다음 날을 덮는다', () => {
        expect(mocks.keyFn?.('2026-12-10')).toBe(
            'market-pulse:close-watchdog:2026-12-10'
        );
        expect(mocks.ttl).toBe(36 * 3600);
    });
});
