import type { ChatQualityRepository } from '@/entities/chat-quality/api';
import {
    buildChatQualityReport,
    QUALITY_WINDOW_DAYS,
} from '@/entities/chat-quality/lib/buildChatQualityReport';
import { renderChatQualitySection } from '@/entities/chat-quality/templates/operator-mail/renderChatQualitySection';
import { buildFeedbackDigest } from '@/entities/feedback/lib/buildFeedbackDigest';
import { FEEDBACK_RETENTION_MS } from '@/entities/feedback/lib/constants';
import type { FeedbackRepository } from '@/entities/feedback/lib/types';
import { renderFeedbackDigest } from '@/entities/feedback/templates/operator-mail/renderFeedbackDigest';
import { GUEST_CHAT_LOG_EFFECTIVE_AT } from '@/shared/config/guestChatLog';
import {
    KST_OFFSET_HOURS,
    MS_PER_DAY,
    MS_PER_HOUR,
} from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { EmailMessage } from '@/shared/email/types';

export interface FeedbackDigestDeps {
    repository: Pick<
        FeedbackRepository,
        'listAiFeedbackSince' | 'deleteOlderThan'
    >;
    notifier: (message: Omit<EmailMessage, 'to'>) => Promise<boolean>;
    /**
     * 주간 대화 품질 구역(§7-3). 없거나 `enabled`가 거짓이면 구역을 만들지 않는다. `random`은 표본 추출용(테스트가 고정한다).
     */
    chatQuality?: {
        readonly enabled: boolean;
        readonly repository: ChatQualityRepository;
        readonly random: () => number;
    };
}

type OperatorMail = Omit<EmailMessage, 'to'>;

/** 주간 구역을 붙이는 요일(KST 월요일). 크론이 09:05 KST에 돌아 월요일 아침에 지난 7일을 본다. */
const QUALITY_WEEKDAY_KST = 1;

/**
 * 지금이 KST 기준 주간 점검 요일이고, 비회원 대화 저장이 시작된 뒤(처리방침 v17 시행일)인가. 시행 전에는 읽을 행도 없고
 * 점검을 알린 방침도 아직 효력이 없다.
 */
export function isChatQualityDay(now: Date): boolean {
    return (
        now.getTime() >= Date.parse(GUEST_CHAT_LOG_EFFECTIVE_AT) &&
        new Date(now.getTime() + KST_OFFSET_HOURS * MS_PER_HOUR).getUTCDay() ===
            QUALITY_WEEKDAY_KST
    );
}

type QualitySection = ReturnType<typeof renderChatQualitySection>;

/** 주간 구역을 만든다. 실패해도 일일 요약을 막지 않도록 여기서 삼키고 `null`을 돌려준다. */
async function buildQualitySection(
    now: Date,
    config: NonNullable<FeedbackDigestDeps['chatQuality']>
): Promise<QualitySection | null> {
    try {
        const windowMs = QUALITY_WINDOW_DAYS * MS_PER_DAY;
        const start = new Date(now.getTime() - windowMs);
        const [current, previous] = await Promise.all([
            config.repository.loadWindow(start, now),
            config.repository.loadWindow(
                new Date(start.getTime() - windowMs),
                start
            ),
        ]);
        return renderChatQualitySection(
            buildChatQualityReport({
                now,
                current,
                previous,
                random: config.random,
            })
        );
    } catch (error) {
        console.error(
            '[feedback-digest] chat quality failed:',
            redactDbErrorForLog(error)
        );
        return null;
    }
}

/** 피드백 요약(없을 수 있다)과 주간 구역(없을 수 있다)을 한 통으로 합친다. 둘 다 없으면 `null`. */
function composeMail(
    feedbackMail: OperatorMail | null,
    quality: QualitySection | null
): OperatorMail | null {
    if (feedbackMail === null && quality === null) return null;
    if (quality === null) return feedbackMail;
    if (feedbackMail === null)
        return {
            subject: quality.subject,
            text: quality.text,
            html: quality.html,
        };
    return {
        ...feedbackMail,
        text: `${feedbackMail.text}\n\n${quality.text}`,
        html: `${feedbackMail.html}<hr>${quality.html}`,
    };
}

/**
 * 일일 요약 한 번: 지난 24시간 👍/👎를 운영자에게 메일로 보내고(0건이면 생략),
 * 보관 기간(365일)이 지난 피드백 행을 삭제한다.
 *
 * 요약과 파기는 서로 독립이다 — 메일 단계가 실패해도 파기는 계속 시도한다
 * (파기가 처리방침의 약속이다). 둘 다 멱등이라 락이 필요 없다: 요약은 읽기,
 * 파기는 조건 삭제다.
 */
export async function runFeedbackDigest(
    now: Date,
    deps: FeedbackDigestDeps
): Promise<void> {
    try {
        const rows = await deps.repository.listAiFeedbackSince(
            new Date(now.getTime() - MS_PER_DAY)
        );
        const feedbackMail =
            rows.length === 0
                ? null
                : renderFeedbackDigest(buildFeedbackDigest(rows), now);
        const quality =
            deps.chatQuality?.enabled === true && isChatQualityDay(now)
                ? await buildQualitySection(now, deps.chatQuality)
                : null;
        const mail = composeMail(feedbackMail, quality);
        if (mail === null) {
            console.log('[feedback-digest] nothing to send in the last 24h');
        } else {
            const sent = await deps.notifier(mail);
            console.log(
                `[feedback-digest] digest ${sent ? 'sent' : 'not sent'}: ${rows.length} rows, quality section ${quality === null ? 'no' : 'yes'}`
            );
        }
    } catch (error) {
        console.error(
            '[feedback-digest] digest failed:',
            redactDbErrorForLog(error)
        );
    }

    try {
        const purged = await deps.repository.deleteOlderThan(
            new Date(now.getTime() - FEEDBACK_RETENTION_MS)
        );
        console.log(`[feedback-digest] purged ${purged} rows past retention`);
    } catch (error) {
        console.error(
            '[feedback-digest] purge failed:',
            redactDbErrorForLog(error)
        );
    }
}
