// 생성 자리는 실물을 만료가 있는 가짜 Redis 위에서 돌린다.
vi.mock('@/shared/cache/redisClient', async () => {
    const { slotRedis } = await import('@/shared/test-utils/fakeSlotRedis');
    return { getRedisClient: () => slotRedis.client };
});

import { macroBriefingSlot } from '@/entities/economy/api/macroBriefingSlot';
import { slotRedis } from '@/shared/test-utils/fakeSlotRedis';

const KEY = 'hub-prewarm:macro-briefing-slot';

describe('macroBriefingSlot', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        slotRedis.reset();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('성공하면 쿨다운 없이 비운다 — 하루 단위 캐시가 다음 생성을 막는다', async () => {
        const lease = await macroBriefingSlot.claim();
        expect(slotRedis.stateOf(KEY)).toBe('generating');
        await lease?.complete();

        expect(slotRedis.stateOf(KEY)).toBeNull();
    });

    it('실패하면 12분 동안 잡히지 않는다', async () => {
        await (await macroBriefingSlot.claim())?.fail();

        await expect(macroBriefingSlot.claim()).resolves.toBeNull();
        expect(slotRedis.stateOf(KEY)).toBe('backoff');
        expect(slotRedis.secondsLeft(KEY)).toBe(720);
    });
});
