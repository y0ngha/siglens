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
import type { DrizzleGeneratedGuideRepository } from '@/entities/macro-explainer/api/generatedGuideRepository';
import { renderPublishedList } from '@/entities/macro-explainer/templates/operator-mail/renderPublishedList';
import type { DrizzleMarketWrapStatsRepository } from '@/entities/mail-alert/server/marketWrapStats';
import type { MarketArticleRepository } from '@/entities/market-article/api/marketArticleRepository';
import type { MarketIssueRepository } from '@/entities/market-issue/api/marketIssueRepository';
import { GUEST_CHAT_LOG_EFFECTIVE_AT } from '@/shared/config/guestChatLog';
import {
    KST_OFFSET_HOURS,
    MS_PER_DAY,
    MS_PER_HOUR,
} from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { EmailMessage } from '@/shared/email/types';
import { renderSeoWeekly, summarizeSeoWeek } from './seoWeekly';

interface WeeklySection {
    readonly subject: string;
    readonly text: string;
    readonly html: string;
}

export interface FeedbackDigestDeps {
    repository: Pick<
        FeedbackRepository,
        'listAiFeedbackSince' | 'deleteOlderThan'
    >;
    notifier: (message: Omit<EmailMessage, 'to'>) => Promise<boolean>;
    /**
     * 주간 대화 품질 구역. 없거나 `enabled`가 거짓이면 구역을 만들지 않는다. `random`은 표본 추출용(테스트가 고정한다).
     */
    chatQuality?: {
        readonly enabled: boolean;
        readonly repository: ChatQualityRepository;
        readonly random: () => number;
    };
    /**
     * 주간 "이번 주 발행 목록"(운영자 주간 메일의 한 구역). 해설 크론이 켜져 있거나(`enabled`) 이번 주에 발행된 글이 있으면 구역을 만든다.
     * `secret`이 없으면 내리기 링크 없이 목록만 싣는다. 없거나 둘 다 해당 없으면 구역을 만들지 않는다.
     */
    explainers?: {
        readonly enabled: boolean;
        readonly repository: Pick<
            DrizzleGeneratedGuideRepository,
            'listPublishedSince'
        >;
        readonly secret: string | null;
        readonly siteUrl: string;
    };
    /**
     * 주간 "SEO 발행 현황"(spec §14-6, §11): 종류별 발행·색인·사이트맵 수, 자가 점검에 걸린 글, 검증 통과율과 `data_only`
     * 비율, 이슈 건수, 아침 요약 메일 구독 현황. 없으면 구역을 만들지 않는다. 대화 문장은 읽지 않는다.
     */
    seo?: {
        readonly articles: Pick<MarketArticleRepository, 'listWeeklyRows'>;
        readonly issues: Pick<MarketIssueRepository, 'listWeeklyActivity'>;
        readonly guides: Pick<
            DrizzleGeneratedGuideRepository,
            'listPublishedSince' | 'listHeldBackSince' | 'listNoindexSince'
        >;
        readonly marketWrap: Pick<
            DrizzleMarketWrapStatsRepository,
            'subscriptionStats'
        >;
    };
}

type OperatorMail = Omit<EmailMessage, 'to'>;

/** 주간 구역을 붙이는 요일(KST 월요일). 크론이 09:05 KST에 돌아 월요일 아침에 지난 7일을 본다. */
const QUALITY_WEEKDAY_KST = 1;

/** 지금이 KST 기준 주간 구역을 붙이는 요일(월요일)인가. */
function isWeeklyDayKst(now: Date): boolean {
    return (
        new Date(now.getTime() + KST_OFFSET_HOURS * MS_PER_HOUR).getUTCDay() ===
        QUALITY_WEEKDAY_KST
    );
}

/** 주간 발행 목록이 보는 기간(지난 7일). 해설은 주 1편까지라 한 번 메일에 한 편이 실린다. */
const PUBLISHED_WINDOW_MS = 7 * MS_PER_DAY;

/**
 * 지금이 KST 기준 주간 점검 요일이고, 비회원 대화 저장이 시작된 뒤(처리방침 v17 시행일)인가. 시행 전에는 읽을 행도 없고
 * 점검을 알린 방침도 아직 효력이 없다.
 */
export function isChatQualityDay(now: Date): boolean {
    return (
        now.getTime() >= Date.parse(GUEST_CHAT_LOG_EFFECTIVE_AT) &&
        isWeeklyDayKst(now)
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

/** 주간 발행 목록 구역을 만든다. 실패해도 일일 요약을 막지 않도록 삼키고 `null`을 돌려준다. */
async function buildExplainerSection(
    now: Date,
    config: NonNullable<FeedbackDigestDeps['explainers']>
): Promise<WeeklySection | null> {
    try {
        const items = await config.repository.listPublishedSince(
            new Date(now.getTime() - PUBLISHED_WINDOW_MS)
        );
        // 크론이 꺼져 있고 지난주에도 발행이 없으면 메일에 군더더기를 더하지 않는다.
        if (!config.enabled && items.length === 0) return null;
        const rendered = renderPublishedList(items, {
            siteUrl: config.siteUrl,
            secret: config.secret,
            now,
        });
        const kst = new Date(now.getTime() + KST_OFFSET_HOURS * MS_PER_HOUR)
            .toISOString()
            .slice(0, 10);
        return {
            subject: `[SIGLENS] 이번 주 발행 목록 ${kst}`,
            text: rendered.text,
            html: rendered.html,
        };
    } catch (error) {
        console.error(
            '[feedback-digest] explainer list failed:',
            redactDbErrorForLog(error)
        );
        return null;
    }
}

/** 주간 SEO·발행 현황 구역. 실패해도 일일 요약을 막지 않도록 삼키고 `null`을 돌려준다. */
async function buildSeoSection(
    now: Date,
    config: NonNullable<FeedbackDigestDeps['seo']>
): Promise<WeeklySection | null> {
    try {
        const since = new Date(now.getTime() - PUBLISHED_WINDOW_MS);
        const [articles, issues, published, noindex, heldBack, marketWrap] =
            await Promise.all([
                config.articles.listWeeklyRows(
                    since.toISOString().slice(0, 10)
                ),
                config.issues.listWeeklyActivity(since),
                config.guides.listPublishedSince(since),
                config.guides.listNoindexSince(since),
                config.guides.listHeldBackSince(since),
                config.marketWrap.subscriptionStats(since),
            ]);
        const rendered = renderSeoWeekly(
            summarizeSeoWeek({
                now,
                articles,
                issues,
                guides: { publishedCount: published.length, noindex, heldBack },
                marketWrap,
            })
        );
        const kst = new Date(now.getTime() + KST_OFFSET_HOURS * MS_PER_HOUR)
            .toISOString()
            .slice(0, 10);
        return {
            subject: `[SIGLENS] 이번 주 SEO 발행 현황 ${kst}`,
            text: rendered.text,
            html: rendered.html,
        };
    } catch (error) {
        console.error(
            '[feedback-digest] seo section failed:',
            redactDbErrorForLog(error)
        );
        return null;
    }
}

/**
 * 피드백 요약(없을 수 있다)과 주간 구역들(없을 수 있다)을 한 통으로 합친다. 모두 없으면 `null`.
 * 요약이 없으면 첫 구역의 제목을 메일 제목으로 쓴다.
 */
function composeMail(
    feedbackMail: OperatorMail | null,
    sections: readonly WeeklySection[]
): OperatorMail | null {
    const [first, ...rest] = sections;
    if (feedbackMail === null && first === undefined) return null;
    const head: OperatorMail =
        feedbackMail ??
        (first === undefined
            ? { subject: '', text: '', html: '' }
            : {
                  subject: first.subject,
                  text: first.text,
                  html: first.html,
              });
    const tail = feedbackMail === null ? rest : sections;
    return tail.reduce<OperatorMail>(
        (mail, section) => ({
            ...mail,
            text: `${mail.text}\n\n${section.text}`,
            html: `${mail.html}<hr>${section.html}`,
        }),
        head
    );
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
        const explainers =
            deps.explainers !== undefined && isWeeklyDayKst(now)
                ? await buildExplainerSection(now, deps.explainers)
                : null;
        const seoSection =
            deps.seo !== undefined && isWeeklyDayKst(now)
                ? await buildSeoSection(now, deps.seo)
                : null;
        const mail = composeMail(
            feedbackMail,
            [quality, explainers, seoSection].filter(
                (section): section is WeeklySection => section !== null
            )
        );
        if (mail === null) {
            console.log('[feedback-digest] nothing to send in the last 24h');
        } else {
            const sent = await deps.notifier(mail);
            console.log(
                `[feedback-digest] digest ${sent ? 'sent' : 'not sent'}: ${rows.length} rows, quality section ${quality === null ? 'no' : 'yes'}, explainer list ${explainers === null ? 'no' : 'yes'}, seo section ${seoSection === null ? 'no' : 'yes'}`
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
