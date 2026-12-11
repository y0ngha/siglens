import { createRedisSlot } from '@/shared/cache/createRedisSlot';
import { getRedisClient } from '@/shared/cache/redisClient';
import { SECONDS_PER_HOUR } from '@/shared/config/time';
import type { CloseWatchdogDeps } from './types';

/** 세션 날짜(ET)가 키라 다음 세션에 새로 열리고, TTL은 그날 저녁과 다음 날을 덮는다. */
const ALERT_TTL_SECONDS = 36 * SECONDS_PER_HOUR;

const slot = createRedisSlot(
    (sessionDate: string) => `market-pulse:close-watchdog:${sessionDate}`,
    ALERT_TTL_SECONDS,
    '[market-pulse] close watchdog slot'
);

/**
 * 세션당 한 번 표식. `createRedisSlot`은 Redis가 없으면 자리를 준다(fail-open)지만, 이 감시는 15분마다 돌아 글이 생길 때까지
 * 같은 메일이 반복될 수 있으므로 Redis가 없으면 자리를 주지 않는다(알림 장치가 없을 때는 조용한 쪽이 낫다).
 */
export const redisCloseWatchdogSlot: Pick<
    CloseWatchdogDeps,
    'claimAlert' | 'releaseAlert'
> = {
    claimAlert: sessionDate =>
        getRedisClient() === null
            ? Promise.resolve(false)
            : slot.tryAcquire(sessionDate),
    releaseAlert: sessionDate => slot.release(sessionDate),
};
