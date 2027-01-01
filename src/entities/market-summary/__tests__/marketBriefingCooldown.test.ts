// 생성 자리는 실물을 만료가 있는 가짜 Redis 위에서 돌린다.
vi.mock('@/shared/cache/redisClient', async () => {
    const { slotRedis } = await import('@/shared/test-utils/fakeSlotRedis');
    return { getRedisClient: () => slotRedis.client };
});

import { slotRedis } from '@/shared/test-utils/fakeSlotRedis';
import { marketBriefingSlot } from '../api/marketBriefingCooldown';

/**
 * 크론과 방문자가 **같은 키**를 잡는다 — 한쪽이 만든 시간엔 다른 쪽이 만들지 않는다.
 * 키 철자는 이 모듈로 옮기기 전 크론이 쓰던 것 그대로여야 배포 순간의 쿨다운이 이어진다.
 */
const US_KEY = 'hub-prewarm:market-briefing-cooldown:us';

describe('marketBriefingSlot', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        slotRedis.reset();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('시장마다 따로이고, 성공 뒤에는 1시간 쿨다운이 선다', async () => {
        await (await marketBriefingSlot.claim('us'))?.complete();

        expect(slotRedis.stateOf(US_KEY)).toBe('cooldown');
        expect(slotRedis.secondsLeft(US_KEY)).toBe(3600);
        await expect(marketBriefingSlot.claim('us')).resolves.toBeNull();
        await expect(marketBriefingSlot.claim('kr')).resolves.not.toBeNull();
    });

    it('배포 전 형식(`1`)으로 남은 쿨다운도 이어진다', async () => {
        slotRedis.seed(US_KEY, '1', 100);

        await expect(marketBriefingSlot.read('us')).resolves.toEqual({
            state: 'cooldown',
            value: '1',
        });
    });
});
