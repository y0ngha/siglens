import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { EmailMessage } from '@/shared/email/types';
import { escapeHtml } from '@/shared/lib/escapeHtml';

/**
 * 운영자 알림의 종류(spec §9: 평소에는 메일이 없다).
 *
 * - `no_row`: 하루의 마지막 tick(22:20 UTC)까지 글 행이 하나도 없다.
 * - `data_only_streak`: 서술을 시도하고도 `data_only`로 끝난 세션이 이틀 이어졌다.
 * - `run_failed`: 서술 단계가 던졌다(공급자 장애 등). 다음 tick이 다시 시도한다.
 * - `seo_noindex`: 글은 발행됐지만 SEO 자가 점검(spec §14-5)에 걸려 색인하지 않는다. 이유와 유사도를 싣는다.
 * - `late_close`: 장 마감 60분 뒤까지 장 마감 글 행이 없다(market-pulse의 독립 감시, spec §9).
 */
export type FailureKind =
    | 'no_row'
    | 'data_only_streak'
    | 'run_failed'
    | 'seo_noindex'
    | 'late_close';

export interface FailureNotice {
    kind: FailureKind;
    /** 어느 시장의 글인가. 없으면 미국이다. */
    market?: 'us' | 'kr';
    /** 어느 글인가. 없으면 장 마감 글이다. */
    article?: 'close' | 'preopen';
    sessionDate: string;
    /** 사람이 읽는 한 줄 사유. 비밀·원문을 싣지 않는다. */
    detail: string;
}

export type OperatorNotifier = (
    message: Omit<EmailMessage, 'to'>
) => Promise<boolean>;

// 운영자 메일은 한국어 고정이다(`renderFeedbackDigest`·`buildVocNotification`의 운영자 메일과 같다). 화면 문구가 아니라 카탈로그 대상이 아니다.
const ARTICLE_LABEL = {
    us: { close: '미국 장 마감 글', preopen: '미국 장 시작 전 글' },
    kr: { close: '한국 장 마감 글', preopen: '한국 장 시작 전 글' },
} as const;

/** 운영자가 로그에서 찾을 접두. 한국 글은 별도 크론이라 접두가 다르다. */
const LOG_TAG = { us: '[market-report]', kr: '[market-report-kr]' } as const;

const HEADLINE: Record<FailureKind, string> = {
    no_row: '시장 글이 아직 없어요',
    data_only_streak: '표만 나간 날이 이틀 이어졌어요',
    run_failed: '시장 글을 만들다 실패했어요',
    seo_noindex: '검색에 노출하지 않고 발행했어요',
    late_close: '장이 끝난 지 한 시간이 넘었는데 글이 없어요',
};

export function buildFailureMail(
    notice: FailureNotice
): Omit<EmailMessage, 'to'> {
    const headline = HEADLINE[notice.kind];
    const market = notice.market ?? 'us';
    const lines = [
        `${notice.sessionDate} ${ARTICLE_LABEL[market][notice.article ?? 'close']}: ${headline}.`,
        notice.detail,
        `로그에서 ${LOG_TAG[market]}를 찾아 보세요.`,
    ];
    return {
        subject: `[siglens] ${notice.sessionDate} ${headline}`,
        text: lines.join('\n'),
        html: lines.map(line => `<p>${escapeHtml(line)}</p>`).join(''),
    };
}

/**
 * 알림을 한 번 보낸다. `alreadyAlerted`면 보내지 않는다(세션당 한 번: `verification.alerted`).
 * 던지지 않는다 — 알림 실패가 글 발행을 막으면 안 된다.
 *
 * @returns 메일이 수락됐으면 true. 이미 보냈거나, 수신 주소가 없거나, 전송이 실패하면 false.
 */
export async function notifyFailureOnce(
    notifier: OperatorNotifier,
    notice: FailureNotice,
    alreadyAlerted: boolean
): Promise<boolean> {
    if (alreadyAlerted) return false;
    try {
        const sent = await notifier(buildFailureMail(notice));
        console.log(
            `${LOG_TAG[notice.market ?? 'us']} alert ${notice.kind} ${sent ? 'sent' : 'not sent'} (${notice.sessionDate})`
        );
        return sent;
    } catch (error) {
        console.error(
            `${LOG_TAG[notice.market ?? 'us']} alert failed:`,
            redactDbErrorForLog(error)
        );
        return false;
    }
}
