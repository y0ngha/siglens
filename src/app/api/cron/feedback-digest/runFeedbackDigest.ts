import { buildFeedbackDigest } from '@/entities/feedback/lib/buildFeedbackDigest';
import { FEEDBACK_RETENTION_MS } from '@/entities/feedback/lib/constants';
import type { FeedbackRepository } from '@/entities/feedback/lib/types';
import { renderFeedbackDigest } from '@/entities/feedback/templates/operator-mail/renderFeedbackDigest';
import type { DrizzleGeneratedGuideRepository } from '@/entities/macro-explainer/api/generatedGuideRepository';
import { renderPublishedList } from '@/entities/macro-explainer/templates/operator-mail/renderPublishedList';
import type { DrizzleMarketWrapStatsRepository } from '@/entities/mail-alert/server/marketWrapStats';
import type { MarketArticleRepository } from '@/entities/market-article/api/marketArticleRepository';
import type { MarketIssueRepository } from '@/entities/market-issue/api/marketIssueRepository';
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
const WEEKLY_WEEKDAY_KST = 1;

/** 지금이 KST 기준 주간 구역을 붙이는 요일(월요일)인가. */
function isWeeklyDayKst(now: Date): boolean {
    return (
        new Date(now.getTime() + KST_OFFSET_HOURS * MS_PER_HOUR).getUTCDay() ===
        WEEKLY_WEEKDAY_KST
    );
}

/** 주간 발행 목록이 보는 기간(지난 7일). 해설은 주 1편까지라 한 번 메일에 한 편이 실린다. */
const PUBLISHED_WINDOW_MS = 7 * MS_PER_DAY;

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

/**
 * 두 시장(미국·한국)의 주간 이슈 활동을 합친다. 시장마다 명시해 읽고(저장소는 시장 인자가 필수다) 더한다 — 한국 단계가 꺼져
 * 있으면 한국 쪽은 0건이다. 운영 메일은 시장 구분 없이 총수를 본다.
 */
async function listWeeklyIssueActivity(
    issues: Pick<MarketIssueRepository, 'listWeeklyActivity'>,
    since: Date
): Promise<{
    published: Awaited<
        ReturnType<MarketIssueRepository['listWeeklyActivity']>
    >['published'];
    retiredCount: number;
}> {
    const [us, kr] = await Promise.all([
        issues.listWeeklyActivity('us', since),
        issues.listWeeklyActivity('kr', since),
    ]);
    return {
        published: [...us.published, ...kr.published],
        retiredCount: us.retiredCount + kr.retiredCount,
    };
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
                listWeeklyIssueActivity(config.issues, since),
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
            [explainers, seoSection].filter(
                (section): section is WeeklySection => section !== null
            )
        );
        if (mail === null) {
            console.log('[feedback-digest] nothing to send in the last 24h');
        } else {
            const sent = await deps.notifier(mail);
            console.log(
                `[feedback-digest] digest ${sent ? 'sent' : 'not sent'}: ${rows.length} rows, explainer list ${explainers === null ? 'no' : 'yes'}, seo section ${seoSection === null ? 'no' : 'yes'}`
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
