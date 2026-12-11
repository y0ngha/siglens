import { handleLeasedCron } from '@/app/api/cron/leasedCron';
import { isMarketReportKrEnabled } from '@/shared/config/marketArticle';
import { MS_PER_MINUTE, SECONDS_PER_MINUTE } from '@/shared/config/time';
import { resolveReportNow } from '../market-report/reportNow';
import { createKrMarketReportDeps } from './createDeps';
import { runKrMarketReport } from './runKrMarketReport';

/**
 * 한국 장 마감·장 시작 전 글 크론 — EventBridge가 평일 08:00·08:30 KST(23:00·23:30 UTC 일~목)에 장 시작 전 글을, 15:50·16:50·
 * 17:50 KST(06:50·07:50·08:50 UTC 월~금)에 장 마감 글을 부른다(`infra/aws/24-market-report-cron.sh`). KST는 서머타임이
 * 없어 한 벌이다. 어느 tick이 어느 글의 창인지(휴장일·주말 포함)는 core 세션 게이트가 레포의 KRX 세션 명세(`KR_EQUITY_SESSION`)로
 * 판정하고, 창 밖 tick은 아무것도 하지 않고 끝난다.
 *
 * 미국 글 크론(`market-report`)과 락·킬 스위치가 따로다. `MARKET_REPORT_KR_ENABLED`가 꺼져 있으면(기본) 락만 잡았다 풀고
 * 아무것도 부르지 않는다. 락 TTL 15분은 데드라인 12분 + 마지막 작업 한 건의 최악 시간이다.
 */
/** 락 TTL. 데드라인 + 마지막 작업 한 건의 최악 시간보다 커야 한다(작업 도중 락이 풀려 두 tick이 겹치지 않게). */
const LEASE_TTL_SECONDS = 15 * SECONDS_PER_MINUTE;

/** 이 시간이 지나면 새 작업을 시작하지 않는다. 진행 중인 한 건은 끝까지 간다. */
const DEADLINE_MS = 12 * MS_PER_MINUTE;

export function PATCH(request: Request): Promise<Response> {
    return handleLeasedCron(request, {
        name: 'market-report-kr',
        leaseTtlSeconds: LEASE_TTL_SECONDS,
        deadlineMs: DEADLINE_MS,
        run: async ({ isDeadlineReached }) => {
            // 모델 호출 도중에도 데드라인에서 끊는다. 락 TTL이 데드라인보다 3분 길어 끊긴 뒤 정리할 시간이 있다.
            const deadlineSignal = AbortSignal.timeout(DEADLINE_MS);
            if (!isMarketReportKrEnabled()) return { skipped: 'disabled' };
            return runKrMarketReport(createKrMarketReportDeps(), {
                now: resolveReportNow(new Date()),
                isDeadlineReached,
                deadlineSignal,
            });
        },
    });
}
