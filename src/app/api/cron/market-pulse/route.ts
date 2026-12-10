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
 * `run` 진입 시각(`startedAt`)부터 이 시간이 지나면 시장 기대 수집을 시작하지 않는다(하드). 락 획득과 `run` 진입 사이는
 * 짧은 지연이라 무시한다. 수집은 뉴스보다 앞서 돌아 보통 걸리지 않고, 스냅샷이 비정상으로
 * 늘어졌을 때만 막는다. 수집은 자체 상한 150초
 * (`EXPECTATIONS_STEP_TIMEOUT_MS`)가 있어 11분(660초)에 시작해도 810초에 끝나고, 락 TTL 14분(840초) 안이다.
 */
const HARD_DEADLINE_MS = 11 * MS_PER_MINUTE;

/**
 * 시장 맥박 크론 — EventBridge가 15분마다 부른다(`cron(0/15 * * * ? *)`). 24/7로 거시 지표 스냅샷을 쌓고, 그 위에
 * 뉴스 적재(general·stock·crypto·forex)와 하루 한 번의 보관 기간 정리를 얹는다.
 *
 * 락 TTL 14분은 tick 간격(15분)보다 짧아 죽은 보유자가 다음 tick을 막지 않고, 데드라인 10분 + 마지막 카테고리 한 건의
 * 최악 시간(뉴스 한 카테고리 45초 안팎)을 덮는다. 시장 기대 단계는 뉴스보다 앞서 돌며 정상 최악이 약 2분이다
 * (Kalshi 16개 시리즈를 4개씩 × 호출당 8초 ≈ 32초 + Yahoo + FRED·CFTC·Deribit·펀딩 + DB 쓰기). 느린 출처가 있어도 단계는
 * 150초 상한에서 `timeout`으로 끝나 락을 넘기지 않는다. 뉴스 데드라인(10분)은 락을 잡은 때부터 재므로 기대 단계 시간도
 * 그 안에 들어가고, 최악 경로는 스냅샷 + 기대(상한 150초) + 뉴스 카테고리 한 건 45초가 10분 데드라인을 넘더라도
 * 하드 마감(11분 시작 + 150초 = 810초)과 뉴스 마지막 한 건(10분 + 45초)이 모두 14분(840초) 안이다. 킬 스위치(`MARKET_PULSE_ENABLED=false`)가 꺼지면 락만 잡았다 풀고
 * 아무것도 부르지 않는다.
 */
export function PATCH(request: Request): Promise<Response> {
    return handleLeasedCron(request, {
        name: 'market-pulse',
        leaseTtlSeconds: LEASE_TTL_SECONDS,
        deadlineMs: DEADLINE_MS,
        run: async ({ isDeadlineReached }) => {
            if (!isMarketPulseEnabled()) return { skipped: 'disabled' };
            const startedAt = Date.now();
            return runMarketPulse(createMarketPulseDeps(), {
                now: new Date(),
                isDeadlineReached,
                isHardDeadlineReached: () =>
                    Date.now() - startedAt >= HARD_DEADLINE_MS,
            });
        },
    });
}
