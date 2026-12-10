import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { escapeHtml } from '@/shared/lib/escapeHtml';
import type { OperatorNotifier, SnapshotFailureTracker } from './types';

/** 이만큼 연속으로 스냅샷 tick이 실패하면(15분 × 4 = 1시간) 운영자에게 알린다. */
const SNAPSHOT_FAILURE_ALERT_THRESHOLD = 4;

// 운영자 메일은 한국어 고정이다(`market-report/notifyFailure.ts`와 같다). 화면 문구가 아니라 카탈로그 대상이 아니다.
function buildMail(
    consecutive: number,
    detail: string
): Parameters<OperatorNotifier>[0] {
    const lines = [
        `시장 시세 스냅샷에 ${consecutive}번 연속(15분 간격) 문제가 있었어요.`,
        ...(detail === '' ? [] : [detail]),
        '로그에서 [market-pulse]를 찾아 보세요. 같은 문제로는 하루에 한 번만 알려요.',
    ];
    return {
        subject: '[siglens] 시장 시세 수집에 1시간째 문제가 있어요',
        text: lines.join('\n'),
        html: lines.map(line => `<p>${escapeHtml(line)}</p>`).join(''),
    };
}

interface ReportInput {
    ok: boolean;
    now: Date;
    /** 실패 사유 한 줄(어느 소스가 비었는지 포함). 비밀·원문을 싣지 않는다. */
    detail: string;
    tracker: SnapshotFailureTracker;
    notify: OperatorNotifier;
}

/**
 * 스냅샷 단계의 결과를 기록하고, 연속 실패가 임계값에 닿으면 운영자에게 하루 한 번만 메일을 보낸다.
 * 던지지 않는다 — 알림 장치의 실패가 크론 본 작업을 막으면 안 된다.
 *
 * @returns 메일이 수락됐으면 true.
 */
export async function reportSnapshotOutcome({
    ok,
    now,
    detail,
    tracker,
    notify,
}: ReportInput): Promise<boolean> {
    try {
        if (ok) {
            await tracker.recordSuccess();
            return false;
        }
        const consecutive = await tracker.recordFailure();
        if (consecutive < SNAPSHOT_FAILURE_ALERT_THRESHOLD) return false;
        if (!(await tracker.claimDailyAlert(now))) return false;
        // 메일이 나가지 못하면(수신 주소 없음·전송 실패) 자리를 돌려줘 다음 tick이 다시 시도하게 한다.
        const sent = await notify(buildMail(consecutive, detail)).catch(
            () => false
        );
        if (!sent) await tracker.releaseDailyAlert(now);
        console.log(
            `[market-pulse] alert snapshot ${sent ? 'sent' : 'not sent'} (${consecutive} consecutive)`
        );
        return sent;
    } catch (error) {
        console.error(
            '[market-pulse] alert failed:',
            redactDbErrorForLog(error)
        );
        return false;
    }
}
