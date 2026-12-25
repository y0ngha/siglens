import {
    buildFailureMail,
    type FailureNotice,
} from '@/app/api/cron/market-report/notifyFailure';
import { sessionClockAt } from '@/app/api/cron/market-report/sessionGate';
import { MS_PER_MINUTE } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { MarketPulseDeps, StepResult } from './types';

/**
 * 장 마감 뒤 이만큼(분) 지나도 글 행이 없으면 알린다(spec §9는 60분이었다).
 * `market-report` 크론은 마감 40분 뒤부터 쓴다. 겨울(EST)의 tick은 마감 +45분과 +80분이라 90분이면 두 번째 시도 뒤다 —
 * 그때까지 행이 없으면 그 크론이 돌지 않았거나 수집이 계속 실패했다는 뜻이다.
 */
export const CLOSE_WATCHDOG_DELAY_MINUTES = 90;

/**
 * 이 UTC 시각 전에는 알리지 않는다. `market-report`의 첫 tick은 20:20 UTC, 둘째는 20:45라, 13:00 ET에 끝나는 조기 마감일(겨울
 * 18:00 UTC)에는 마감 90분 뒤에도 글을 쓸 기회가 아직 없었다 — 이 하한이 없으면 그런 날마다 틀린 알림이 나간다.
 */
const EARLIEST_ALERT_UTC_HOUR = 21;

/** 이 세션에서 글이 없다고 알려도 되는 가장 이른 시각(epoch ms). */
function alertDueAt(closeAtMs: number): number {
    return Math.max(
        closeAtMs + CLOSE_WATCHDOG_DELAY_MINUTES * MS_PER_MINUTE,
        new Date(closeAtMs).setUTCHours(EARLIEST_ALERT_UTC_HOUR, 0, 0, 0)
    );
}

export type CloseWatchdogResult = StepResult<{
    sessionDate: string;
    alerted: boolean;
}>;

/**
 * `market-report`와 따로 도는 감시. 같은 크론이 스스로 죽으면 `no_row` 알림도 못 나가므로, 15분마다 도는 `market-pulse`가
 * 한 번 더 본다. 거래일이고 `alertDueAt`이 지났고(그 ET 날짜 안에서) 장 마감 글 행이 하나도 없으면 세션당 한 번만 메일을 보낸다.
 *
 * 행이 있기만 하면(`failed`·`data_only` 포함) 조용하다 — 그 경우는 `market-report`가 자기 알림을 보낸다.
 * 던지지 않는다: 감시의 실패가 다른 단계를 막으면 안 된다.
 */
export async function runCloseWatchdog(
    deps: Pick<MarketPulseDeps, 'closeWatchdog' | 'notify'>,
    now: Date
): Promise<CloseWatchdogResult> {
    const { closeWatchdog } = deps;
    if (!closeWatchdog.isEnabled())
        return { status: 'skipped', reason: 'disabled' };
    const clock = sessionClockAt(now.getTime());
    if (!clock.tradingDay) return { status: 'skipped', reason: 'holiday' };
    if (now.getTime() < alertDueAt(clock.closeAtMs))
        return { status: 'skipped', reason: 'not-due' };

    const { sessionDate } = clock;
    try {
        if (await closeWatchdog.hasCloseRow(sessionDate))
            return { status: 'ok', sessionDate, alerted: false };
        if (!(await closeWatchdog.claimAlert(sessionDate)))
            return { status: 'ok', sessionDate, alerted: false };
        const notice: FailureNotice = {
            kind: 'late_close',
            sessionDate,
            detail: `장이 끝나고 ${CLOSE_WATCHDOG_DELAY_MINUTES}분이 지났는데 이 세션의 글 행이 하나도 없어요. 글 크론이 도는지, 글 스위치가 켜져 있는지 확인해 주세요.`,
        };
        const sent = await deps
            .notify(buildFailureMail(notice))
            .catch(() => false);
        // 메일이 나가지 못하면 자리를 돌려줘 다음 tick이 다시 시도하게 한다.
        if (!sent) await closeWatchdog.releaseAlert(sessionDate);
        console.log(
            `[market-pulse] close watchdog alert ${sent ? 'sent' : 'not sent'} (${sessionDate})`
        );
        return { status: 'ok', sessionDate, alerted: sent };
    } catch (error) {
        console.error(
            '[market-pulse] close watchdog failed:',
            redactDbErrorForLog(error)
        );
        return { status: 'failed', error: 'close watchdog failed' };
    }
}
