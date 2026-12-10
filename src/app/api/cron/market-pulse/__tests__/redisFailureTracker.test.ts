const mocks = vi.hoisted(() => ({
    getRedisClient: vi.fn(),
    tryAcquire: vi.fn(),
    release: vi.fn(),
    exec: vi.fn(),
    incr: vi.fn(),
    expire: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: mocks.getRedisClient,
}));
vi.mock('@/shared/cache/createRedisSlot', () => ({
    createRedisSlot: (keyFn: (arg: string) => string) => ({
        tryAcquire: (arg: string) => mocks.tryAcquire(keyFn(arg)),
        release: (arg: string) => mocks.release(keyFn(arg)),
    }),
}));

import { createRedisFailureTracker } from '../redisFailureTracker';

describe('createRedisFailureTracker', () => {
    const tx = {
        incr: mocks.incr,
        expire: mocks.expire,
        exec: mocks.exec,
    };
    const redis = { multi: vi.fn(() => tx), del: vi.fn() };

    beforeEach(() => {
        vi.clearAllMocks();
        mocks.incr.mockReturnValue(tx);
        mocks.expire.mockReturnValue(tx);
        mocks.getRedisClient.mockReturnValue(redis);
    });

    it('실패를 셀 때마다 한 트랜잭션으로 카운터를 올리고 TTL을 새로 건다', async () => {
        mocks.exec.mockResolvedValue([3, 1]);

        const count = await createRedisFailureTracker().recordFailure();

        expect(count).toBe(3);
        expect(redis.multi).toHaveBeenCalledTimes(1);
        expect(mocks.exec).toHaveBeenCalledTimes(1);
        expect(mocks.incr).toHaveBeenCalledWith(
            'market-pulse:snapshot-failures'
        );
        expect(mocks.expire).toHaveBeenCalledWith(
            'market-pulse:snapshot-failures',
            2 * 3600
        );
    });

    it('성공하면 카운터를 지운다', async () => {
        await createRedisFailureTracker().recordSuccess();

        expect(redis.del).toHaveBeenCalledWith(
            'market-pulse:snapshot-failures'
        );
    });

    it('Redis가 없으면 횟수가 0이라 알림이 서지 않는다', async () => {
        mocks.getRedisClient.mockReturnValue(null);
        const tracker = createRedisFailureTracker();

        await expect(tracker.recordFailure()).resolves.toBe(0);
        await expect(tracker.recordSuccess()).resolves.toBeUndefined();
    });

    it('하루 알림 자리는 UTC 날짜 키로 잡는다', async () => {
        mocks.tryAcquire.mockResolvedValue(true);

        const claimed = await createRedisFailureTracker().claimDailyAlert(
            new Date('2026-12-10T23:59:00Z')
        );

        expect(claimed).toBe(true);
        expect(mocks.tryAcquire).toHaveBeenCalledWith(
            'market-pulse:snapshot-alert:2026-12-10'
        );
    });

    it('트랜잭션 결과가 숫자가 아니면 0으로 보고 알림을 세우지 않는다', async () => {
        mocks.exec.mockResolvedValue([null, 1]);

        await expect(createRedisFailureTracker().recordFailure()).resolves.toBe(
            0
        );
    });

    it('하루 알림 자리 반납은 같은 UTC 날짜 키를 지운다', async () => {
        await createRedisFailureTracker().releaseDailyAlert(
            new Date('2026-12-10T23:59:00Z')
        );

        expect(mocks.release).toHaveBeenCalledWith(
            'market-pulse:snapshot-alert:2026-12-10'
        );
    });
});
