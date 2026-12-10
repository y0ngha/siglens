const slotMock = vi.hoisted(() => ({
    tryAcquire: vi.fn(),
    release: vi.fn(),
    keyFn: null as ((day: string) => string) | null,
    ttl: 0,
}));

vi.mock('@/shared/cache/createRedisSlot', () => ({
    createRedisSlot: (keyFn: (day: string) => string, ttl: number) => {
        slotMock.keyFn = keyFn;
        slotMock.ttl = ttl;
        return { tryAcquire: slotMock.tryAcquire, release: slotMock.release };
    },
}));

import { redisExpectationsAlertSlot } from '../redisExpectationsAlertSlot';

const NOW = new Date('2026-12-11T12:05:00Z');

describe('redisExpectationsAlertSlot', () => {
    it('UTC 날짜 키로 자리를 잡는다', async () => {
        slotMock.tryAcquire.mockResolvedValue(true);

        const claimed = await redisExpectationsAlertSlot.claim(NOW);

        expect(claimed).toBe(true);
        expect(slotMock.tryAcquire).toHaveBeenCalledWith('2026-12-11');
    });

    it('돌려줄 때도 같은 날짜 키다', async () => {
        await redisExpectationsAlertSlot.release(NOW);

        expect(slotMock.release).toHaveBeenCalledWith('2026-12-11');
    });

    it('키는 시장 기대 알림 전용이고 TTL은 그 하루를 덮는다', () => {
        expect(slotMock.keyFn?.('2026-12-11')).toBe(
            'market-pulse:expectations-alert:2026-12-11'
        );
        expect(slotMock.ttl).toBe(36 * 3600);
    });
});
