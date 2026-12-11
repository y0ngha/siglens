import { handleLeasedCron } from '@/app/api/cron/leasedCron';
import { isMarketPulseEnabled } from '@/shared/api/marketPulseEnabled';
import { createMarketPulseDeps } from './createDeps';
import {
    DEADLINE_MS,
    HARD_DEADLINE_MS,
    LEASE_TTL_SECONDS,
    leaseSafeUntilMs,
} from './leaseTiming';
import { runMarketPulse } from './runMarketPulse';

/**
 * 시장 맥박 크론 — EventBridge가 15분마다 부른다(`cron(0/15 * * * ? *)`). 24/7로 거시 지표 스냅샷을 쌓고, 그 위에
 * 뉴스 적재(general·stock·crypto·forex)와 하루 한 번의 보관 기간 정리를 얹는다.
 *
 * 락 TTL 14분은 tick 간격(15분)보다 짧아 죽은 보유자가 다음 tick을 막지 않고, 데드라인 10분 + 마지막 카테고리 한 건의
 * 최악 시간(뉴스 한 카테고리 45초 안팎)을 덮는다. 시장 기대 단계는 뉴스보다 앞서 돌며 정상 최악이 약 2분이다
 * (Kalshi 16개 시리즈를 4개씩 × 호출당 8초 ≈ 32초 + Yahoo + FRED·CFTC + DB 쓰기; Deribit·펀딩은 `CRYPTO_DERIVS_ENABLED`가 꺼져 부르지 않는다). 느린 출처가 있어도 단계는
 * 150초 상한에서 `timeout`으로 끝나 락을 넘기지 않는다. 뉴스 데드라인(10분)은 락을 잡은 때부터 재므로 기대 단계 시간도
 * 그 안에 들어가고, 최악 경로는 스냅샷 + 기대(상한 150초) + 뉴스 카테고리 한 건 45초가 10분 데드라인을 넘더라도
 * 하드 마감(11분 시작 + 150초 = 810초)과 뉴스 마지막 한 건(10분 + 45초)이 모두 14분(840초) 안이다.
 *
 * 주요 이슈 브리프는 한 건의 사슬(모델 호출 최대 4번)이 최대 360초(`MARKET_ISSUE_BRIEF_CALL_TIMEOUT_MS`)라 하드 마감(660초)만으로는
 * 락 안에 끝난다는 보장이 없다(660 + 360 = 1020초 > 840초). 그래서 호출마다 `leaseSafeUntilMs(840초 - 여유 30초 = 810초)`에서 호출
 * 상한을 뺀 시각, 즉 `run` 진입 450초 이후에는 새 브리프를 시작하지 않는다(`canStartCallBeforeLeaseEnds`). 450초에 시작한
 * 브리프가 상한까지 가도 810초에 끝나고, 시도 기록 저장과 락 해제에 30초가 남는다. 상수는 `leaseTiming.ts`에 한 벌만 둔다
 * (라우트 파일은 핸들러 외 export를 둘 수 없다). 스위치(`MARKET_PULSE_ENABLED`, 기본 꺼짐)가 꺼져 있으면 락만 잡았다 풀고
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
                leaseSafeUntilMs: leaseSafeUntilMs(startedAt),
            });
        },
    });
}
