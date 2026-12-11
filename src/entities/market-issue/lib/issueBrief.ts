import type {
    MarketIssueBriefArticle,
    MarketIssueBriefInput,
    MarketIssueTopic as CoreIssueTopic,
    RunMarketIssueBriefResult,
} from '@y0ngha/siglens-core';
import { MS_PER_HOUR, MS_PER_MINUTE } from '@/shared/config/time';
import { seoCopyCheck } from '@/shared/lib/seoCopyCheck';
import {
    ISSUE_SIMILARITY_THRESHOLD,
    maxSimilarityToRecent,
} from '@/shared/lib/textSimilarity';
import type {
    IssueTimelineArticle,
    MarketIssueBriefSave,
    MarketIssueRecord,
    MarketIssueVerification,
} from '../model';
import { issueMarketForCore } from './issueKoreaImplication';
import {
    firstSeenLabel,
    reactionLines,
    type IssueLabelTranslator,
} from './issueReactionLabels';
import { isIssueIndexable } from './issueVisibility';

/**
 * 이슈 제목 길이(코드포인트). 상한은 core 검사의 40자(`MARKET_ISSUE_BRIEF_MAX_TITLE_LENGTH`)보다 넉넉히 두고(폭주한 값만
 * 막는다), 하한은 "미국 도매물가 급등"(10자) 같은 명사구가 걸리지 않는 선이다. 시장 글의 제목 범위(15~60)는 날짜·수치가
 * 든 문장이라 이슈에 맞지 않는다.
 */
export const ISSUE_TITLE_RANGE = { min: 6, max: 60 } as const;

/** 근접 중복을 비교할 직전 이슈 요약의 수와 기간(일). */
export const ISSUE_SIMILARITY_RECENT_LIMIT = 10;
export const ISSUE_SIMILARITY_RECENT_DAYS = 14;

/** core가 거절한 횟수가 이 값에 닿으면 이 이슈의 브리프는 더 쓰지 않는다(화면에 올리지 않은 채 둔다). */
export const ISSUE_BRIEF_MAX_REJECTIONS = 3;

/** 마지막 시도 뒤 이 시간이 지나야 다시 쓴다(15분 tick마다 두드리지 않는다). 공급자 오류가 쌓이면 이 값에서 배로 늘린다. */
export const ISSUE_BRIEF_RETRY_GAP_MS = 30 * MS_PER_MINUTE;

/** 공급자 오류·시간 초과가 이 횟수에 닿으면 이 이슈의 브리프는 더 쓰지 않는다. 거절 횟수와 따로 센다. */
export const ISSUE_BRIEF_MAX_PROVIDER_FAILURES = 6;

/** 공급자 오류 뒤 재시도 간격의 상한. 30분 · 2^n(n = 연속 공급자 오류 수)이 이 값에서 멈춘다. */
export const ISSUE_BRIEF_MAX_RETRY_GAP_MS = 6 * MS_PER_HOUR;

/** 브리프 입력에 싣는 기사 수 상한. 많으면 처음과 마지막 쪽을 절반씩 둔다. */
export const ISSUE_BRIEF_MAX_ARTICLES = 12;

/** 거절 사유로 남기는 결함 수와 한 줄 길이 상한. */
const MAX_PROBLEMS = 5;
const MAX_PROBLEM_LENGTH = 160;

/** core 브리프가 받는 주제인가(`other`는 판정 대상이 아니라 이슈가 될 수 없다). */
function coreTopicOf(topic: MarketIssueRecord['topic']): CoreIssueTopic | null {
    return topic === 'other' ? null : topic;
}

/**
 * 이번 tick에 브리프를 쓸 차례인가: 발행됐고(`published`) 아직 검증된 브리프가 없고, 거절이 상한 전이고, 마지막 시도 뒤
 * 간격이 지났다. 후보·내려간 이슈는 쓰지 않는다 — 내려간 이슈에 늦게 브리프를 달아 화면에 올리는 것은 의미가 없다.
 */
export function isBriefDue(issue: MarketIssueRecord, now: Date): boolean {
    if (issue.status !== 'published') return false;
    if (issue.verification.briefVerified) return false;
    if (coreTopicOf(issue.topic) === null) return false;
    const state = issue.verification.brief;
    if (state === undefined) return true;
    if (state.rejections >= ISSUE_BRIEF_MAX_REJECTIONS) return false;
    const providerFailures = state.providerFailures ?? 0;
    if (providerFailures >= ISSUE_BRIEF_MAX_PROVIDER_FAILURES) return false;
    return (
        now.getTime() - Date.parse(state.lastAttemptAt) >=
        briefRetryGapMs(providerFailures)
    );
}

/**
 * 다음 시도까지의 간격: 30분 · 2^n(n = 연속 공급자 오류 수), 상한 6시간. 공급자가 길게 죽은 날 같은 이슈를 30분마다
 * 계속 두드려 호출과 비용을 쌓지 않으려는 백오프다(거절만 있으면 n = 0이라 30분 그대로).
 */
export function briefRetryGapMs(providerFailures: number): number {
    return Math.min(
        ISSUE_BRIEF_RETRY_GAP_MS * 2 ** providerFailures,
        ISSUE_BRIEF_MAX_RETRY_GAP_MS
    );
}

/** 많으면 시간순으로 앞쪽과 뒤쪽을 절반씩(처음 사건과 최근 전개) 남긴다. */
function pickArticles(
    articles: readonly IssueTimelineArticle[]
): IssueTimelineArticle[] {
    if (articles.length <= ISSUE_BRIEF_MAX_ARTICLES) return [...articles];
    const half = ISSUE_BRIEF_MAX_ARTICLES / 2;
    return [...articles.slice(0, half), ...articles.slice(-half)];
}

/**
 * core 브리프 입력. 숫자는 전부 표시용 문자열이라 모델은 베끼기만 한다(core가 입력에 없는 숫자를 막는다).
 * 주제가 `other`면 `null`이다(`isBriefDue`가 이미 걸러 호출되지 않는다).
 */
export function buildIssueBriefInput(
    issue: MarketIssueRecord,
    articles: readonly IssueTimelineArticle[],
    t: IssueLabelTranslator
): MarketIssueBriefInput | null {
    const topic = coreTopicOf(issue.topic);
    if (topic === null) return null;
    const briefArticles: MarketIssueBriefArticle[] = pickArticles(articles).map(
        article => ({
            id: article.id,
            publisher: article.outlet,
            title: article.titleKo,
            summary: article.summaryKo ?? '',
        })
    );
    return {
        topic,
        // core가 한국 투자자 의미 칸을 미국 시장 구조 이슈에만 허용한다.
        market: issueMarketForCore(issue),
        stage: issue.stage,
        titleKo: issue.titleKo,
        eventKey: issue.eventKey,
        firstSeenLabel: firstSeenLabel(new Date(issue.firstSeen), t),
        reactions: reactionLines(issue.reaction, t),
        articles: briefArticles,
    };
}

function truncate(value: string): string {
    return value.length <= MAX_PROBLEM_LENGTH
        ? value
        : `${value.slice(0, MAX_PROBLEM_LENGTH - 1)}…`;
}

/** 마지막 시도의 결함을 `종류: 문구` 줄로. 초안이 아예 없던 시도(읽을 수 없는 답)는 그 사실을 한 줄로 남긴다. */
function problemsOf(result: RunMarketIssueBriefResult): string[] {
    const last = result.verification.attempts.at(-1);
    if (last === undefined) return ['no_attempt'];
    if (last.brief === null) return ['unreadable_draft'];
    const issues = [
        ...(last.check?.issues ?? []),
        ...(last.review?.issues ?? []),
    ];
    if (issues.length === 0) return ['review_failed'];
    return issues
        .slice(0, MAX_PROBLEMS)
        .map(issue => truncate(`${issue.kind}: ${issue.excerpt}`));
}

export type BriefOutcome =
    | { kind: 'verified'; save: MarketIssueBriefSave }
    | { kind: 'rejected'; verification: MarketIssueVerification };

/**
 * core 결과를 저장할 값으로 바꾼다. **`published`이면서 브리프가 있을 때만** 검증된 것이다 — 그 밖은 전부 거절이고
 * 이슈는 숨은 채로 남는다(fail-closed). 검증된 브리프는 제목과 요약을 이슈에 쓰고 색인 대상 여부(매체 3곳, 기사 5건)를
 * 이 시점의 개수로 다시 계산한다.
 */
export function briefOutcome(
    issue: MarketIssueRecord,
    result: RunMarketIssueBriefResult,
    now: Date,
    recentSummaries: readonly string[] = []
): BriefOutcome {
    const prior = issue.verification.brief;
    const rejections = prior?.rejections ?? 0;
    const lastAttemptAt = now.toISOString();
    const { brief } = result;
    if (result.status === 'published' && brief !== null) {
        const seo = seoCopyCheck({
            title: brief.title,
            description: brief.summary,
            similarity: maxSimilarityToRecent(brief.summary, recentSummaries),
            ranges: { title: ISSUE_TITLE_RANGE },
            similarityThreshold: ISSUE_SIMILARITY_THRESHOLD,
        });
        // 다시 쓴 브리프에 한국 의미가 없으면 지난번 값이 남지 않게 지운다(브리프와 같은 시점의 값이어야 한다).
        const { koreaImplication: _prior, ...priorVerification } =
            issue.verification;
        const koreaImplication = brief.koreaImplication?.trim();
        const verification: MarketIssueVerification = {
            ...priorVerification,
            briefVerified: true,
            brief: {
                rejections,
                lastAttemptAt,
                promptVersions: `${result.promptVersions.write}/${result.promptVersions.review}`,
                problems: [],
            },
            seo: { reasons: seo.reasons, similarity: seo.similarity },
            ...(koreaImplication ? { koreaImplication } : {}),
        };
        return {
            kind: 'verified',
            save: {
                titleKo: brief.title,
                summaryKo: brief.summary,
                verification,
                indexable: isIssueIndexable({
                    status: issue.status,
                    summaryKo: brief.summary,
                    verification,
                    outletCount: issue.outletCount,
                    articleCount: issue.articleCount,
                }),
            },
        };
    }
    return {
        kind: 'rejected',
        verification: {
            ...issue.verification,
            brief: {
                rejections: rejections + 1,
                lastAttemptAt,
                promptVersions: prior?.promptVersions ?? null,
                problems: problemsOf(result),
            },
        },
    };
}

/**
 * 공급자 오류(던짐)로 끝난 시도의 기록. 거절 횟수는 올리지 않는다(모델이 못 쓴 것이 아니라 호출이 안 된 것이라 거절
 * 상한을 갉지 않는다). 대신 공급자 오류를 따로 세어(`providerFailures`) 백오프와 상한(6회)에 쓴다.
 */
export function providerFailureVerification(
    issue: MarketIssueRecord,
    now: Date
): MarketIssueVerification {
    const prior = issue.verification.brief;
    return {
        ...issue.verification,
        brief: {
            rejections: prior?.rejections ?? 0,
            providerFailures: (prior?.providerFailures ?? 0) + 1,
            lastAttemptAt: now.toISOString(),
            promptVersions: prior?.promptVersions ?? null,
            problems: ['provider_error'],
        },
    };
}
