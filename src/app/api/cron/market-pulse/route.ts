import { handleLeasedCron } from '@/app/api/cron/leasedCron';
import { isMarketPulseEnabled } from '@/shared/api/marketPulseEnabled';
import { MS_PER_MINUTE, SECONDS_PER_MINUTE } from '@/shared/config/time';
import { createMarketPulseDeps } from './createDeps';
import { runMarketPulse } from './runMarketPulse';

/** 락 TTL. tick 간격(15분)보다 짧아야 하고, 데드라인 + 마지막 작업 한 건의 최악 시간보다 커야 한다. */
const LEASE_TTL_SECONDS = 14 * SECONDS_PER_MINUTE;

/** 이 시간이 지나면 새 카테고리를 시작하지 않는다. 진행 중인 한 건은 끝까지 간다. */
const DEADLINE_MS = 10 * MS_PER_MINUTE;

/**
 * 시장 맥박 크론 — EventBridge가 15분마다 부른다(`cron(0/15 * * * ? *)`). 24/7로 거시 지표 스냅샷을 쌓고, 그 위에
 * 뉴스 적재(general·stock·crypto·forex)와 하루 한 번의 보관 기간 정리를 얹는다.
 *
 * 락 TTL 14분은 tick 간격(15분)보다 짧아 죽은 보유자가 다음 tick을 막지 않고, 데드라인 10분 + 마지막 카테고리 한 건의
 * 최악 시간(뉴스 한 카테고리 45초 안팎)을 덮는다. 킬 스위치(`MARKET_PULSE_ENABLED=false`)가 꺼지면 락만 잡았다 풀고
 * 아무것도 부르지 않는다.
 */
export function PATCH(request: Request): Promise<Response> {
    return handleLeasedCron(request, {
        name: 'market-pulse',
        leaseTtlSeconds: LEASE_TTL_SECONDS,
        deadlineMs: DEADLINE_MS,
        run: async ({ isDeadlineReached }) => {
            if (!isMarketPulseEnabled()) return { skipped: 'disabled' };
            return runMarketPulse(createMarketPulseDeps(), {
                now: new Date(),
                isDeadlineReached,
            });
        },
    });
}
