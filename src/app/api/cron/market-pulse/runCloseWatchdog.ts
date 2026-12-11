import {
    buildFailureMail,
    type FailureNotice,
} from '@/app/api/cron/market-report/notifyFailure';
import { sessionClockAt } from '@/app/api/cron/market-report/sessionGate';
import { MS_PER_MINUTE } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { MarketPulseDeps, StepResult } from './types';

/**
 * 장 마감 뒤 이만큼(분) 지나도 글 행이 없으면 알린다(spec §9: "장 마감 뒤 60분 안에 글이 없으면 운영자 메일").
 * `market-report` 크론은 마감 20분 뒤부터 쓰므로, 이 시각까지 행이 없으면 그 크론이 돌지 않았거나 수집이 계속 실패했다는 뜻이다.
 */
export const CLOSE_WATCHDOG_DELAY_MINUTES = 60;

export type CloseWatchdogResult = StepResult<{
    sessionDate: string;
    alerted: boolean;
}>;

/**
 * `market-report`와 따로 도는 감시. 같은 크론이 스스로 죽으면 `no_row` 알림도 못 나가므로, 15분마다 도는 `market-pulse`가
 * 한 번 더 본다. 거래일이고 마감 60분이 지났고(그 ET 날짜 안에서) 장 마감 글 행이 하나도 없으면 세션당 한 번만 메일을 보낸다.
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
    if (
        now.getTime() <
        clock.closeAtMs + CLOSE_WATCHDOG_DELAY_MINUTES * MS_PER_MINUTE
    )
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
