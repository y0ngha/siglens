import { handleLeasedCron } from '@/app/api/cron/leasedCron';
import { isMarketReportEnabled } from '@/shared/config/marketArticle';
import { MS_PER_MINUTE, SECONDS_PER_MINUTE } from '@/shared/config/time';
import { createMarketReportDeps } from './createDeps';
import { resolveReportNow } from './reportNow';
import { runMarketReport } from './runMarketReport';

/**
 * 미국 장 마감 글 크론 — EventBridge가 평일 20:20~22:55 UTC에 매시 20분·45분·55분에 부른다(`cron(20,45,55 20-22 ? * MON-FRI *)`).
 * 서머타임(EDT)과 표준시(EST) 두 벌을 한 규칙으로 덮고, 어느 tick이 마감 + 40분 이후인지는 `sessionGate`가 ET 벽시계로
 * 판정한다. 끝난 세션·휴장일·너무 이른 tick은 아무것도 하지 않고 끝난다.
 *
 * 락 TTL 15분은 데드라인 12분 + 마지막 작업 한 건의 최악 시간이다. 킬 스위치(`MARKET_REPORT_ENABLED=false`)가 꺼지면
 * 락만 잡았다 풀고 아무것도 부르지 않는다.
 */
/** 락 TTL. 데드라인 + 마지막 작업 한 건의 최악 시간보다 커야 한다(작업 도중 락이 풀려 두 tick이 겹치지 않게). */
const LEASE_TTL_SECONDS = 15 * SECONDS_PER_MINUTE;

/** 이 시간이 지나면 새 작업을 시작하지 않는다. 진행 중인 한 건은 끝까지 간다. */
const DEADLINE_MS = 12 * MS_PER_MINUTE;

export function PATCH(request: Request): Promise<Response> {
    return handleLeasedCron(request, {
        name: 'market-report',
        leaseTtlSeconds: LEASE_TTL_SECONDS,
        deadlineMs: DEADLINE_MS,
        run: async ({ isDeadlineReached }) => {
            // 모델 호출 도중에도 데드라인에서 끊는다. 락 TTL이 데드라인보다 3분 길어 끊긴 뒤 정리할 시간이 있다.
            const deadlineSignal = AbortSignal.timeout(DEADLINE_MS);
            if (!isMarketReportEnabled()) return { skipped: 'disabled' };
            return runMarketReport(createMarketReportDeps(), {
                now: resolveReportNow(new Date()),
                isDeadlineReached,
                deadlineSignal,
            });
        },
    });
}
