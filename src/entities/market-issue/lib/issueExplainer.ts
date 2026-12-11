import type {
    MacroExplainerDraft,
    MacroExplainerSource,
    RunMacroExplainerResult,
} from '@y0ngha/siglens-core';
import { resolveOfficialPublisher } from '@/entities/macro-explainer/lib/officialPublishers';
import { MS_PER_HOUR } from '@/shared/config/time';
import type {
    IssueTimelineArticle,
    MarketIssueExplainer,
    MarketIssueExplainerAttempt,
    MarketIssueRecord,
    MarketIssueTopic,
} from '../model';
import { isOfficialPublisher } from './officialSource';

/**
 * 공식 문서로 푸는 이슈 해설의 대상 주제. 제도 변경(`market_structure`: 거래 시간·결제·공매도)과 통화정책(`monetary_policy`)은
 * 감독기관·중앙은행이 직접 낸 문서가 있는 일이라 "공식 문서만 근거로 쓰는" 해설이 성립한다. 반응이 가격으로 나오는 다른 주제는
 * 근거가 보도뿐이라 대상이 아니다.
 */
export const ISSUE_EXPLAINER_TOPICS: readonly MarketIssueTopic[] = [
    'market_structure',
    'monetary_policy',
];

/** 한 이슈에 해설을 시도하는 횟수 상한. 닿으면 더 시도하지 않는다(모델 호출이 비용이다). */
export const ISSUE_EXPLAINER_MAX_ATTEMPTS = 3;

/** 시도 사이 간격. 공식 문서가 늦게 올라오거나 일시 오류인 경우를 하루에 한 번보다 촘촘히 두드리지 않는다. */
export const ISSUE_EXPLAINER_RETRY_GAP_MS = 12 * MS_PER_HOUR;

/** 근거로 받는 공식 문서 수 상한. 많이 읽는다고 글이 좋아지지 않고 호출 비용만 늘어난다. */
export const ISSUE_EXPLAINER_MAX_SOURCES = 3;

/** 이번 크론에서 해설을 쓰는 이슈 수 상한. 하루 한 번 도는 크론이라 데드라인 안에서 한 편씩 쓴다. */
export const ISSUE_EXPLAINER_PER_RUN = 1;

/** 해설을 써 볼 차례인가: 아직 해설이 없고, 시도가 상한 전이고, 마지막 시도 뒤 간격이 지났다. */
export function isExplainerDue(issue: MarketIssueRecord, now: Date): boolean {
    if (issue.status !== 'published') return false;
    if (!issue.verification.briefVerified) return false;
    if (!ISSUE_EXPLAINER_TOPICS.includes(issue.topic)) return false;
    if (issue.verification.explainer !== undefined) return false;
    const attempt = issue.verification.explainerAttempt;
    if (attempt === undefined) return true;
    if (attempt.attempts >= ISSUE_EXPLAINER_MAX_ATTEMPTS) return false;
    return (
        now.getTime() - Date.parse(attempt.lastAttemptAt) >=
        ISSUE_EXPLAINER_RETRY_GAP_MS
    );
}

/**
 * 이슈의 기사 중 **공식 발행처가 직접 낸 글**(`officialSource`의 허용 목록)의 주소 가운데 해설이 읽을 수 있는 것.
 * 두 겹이다: 발행처 이름이 허용 목록(감독기관·정부 부처)이고, 주소 호스트도 해설의 공식 문서 허용 목록에 있다. 이름만
 * 믿고 아무 주소나 받지 않는다(받는 쪽도 호스트를 다시 확인한다). 같은 주소는 한 번만, 먼저 보도된 순으로 상한까지.
 */
export function pickOfficialSourceUrls(
    articles: readonly IssueTimelineArticle[]
): string[] {
    const urls = articles
        .filter(
            article =>
                isOfficialPublisher(article.outlet) &&
                resolveOfficialPublisher(article.url) !== null
        )
        .map(article => article.url);
    return [...new Set(urls)].slice(0, ISSUE_EXPLAINER_MAX_SOURCES);
}

/** 시도 한 번을 기록에 더한다(횟수는 이전 기록에서 이어 센다). */
export function nextAttempt(
    issue: MarketIssueRecord,
    outcome: MarketIssueExplainerAttempt['outcome'],
    now: Date
): MarketIssueExplainerAttempt {
    return {
        attempts: (issue.verification.explainerAttempt?.attempts ?? 0) + 1,
        lastAttemptAt: now.toISOString(),
        outcome,
    };
}

/**
 * 검증·감사를 통과한 초안을 이슈 행에 저장할 값으로 바꾼다. 글이 실제로 기댄 문서(`sourcesUsed`)만 출처로 남긴다 —
 * 가져왔지만 쓰지 않은 문서를 근거인 것처럼 보이지 않는다.
 */
export function toIssueExplainer(
    draft: MacroExplainerDraft,
    sources: readonly MacroExplainerSource[],
    result: Pick<RunMacroExplainerResult, 'model' | 'promptVersions'>,
    now: Date
): MarketIssueExplainer {
    const used = new Set(draft.sourcesUsed);
    return {
        titleKo: draft.titleKo,
        summaryKo: draft.summaryKo,
        sections: draft.sections.map(section => ({
            heading: section.heading,
            body: section.body,
            sourceIds: [...section.sourceIds],
        })),
        sources: sources
            .filter(source => used.has(source.id))
            .map(source => ({
                id: source.id,
                publisher: source.publisher,
                url: source.url,
                title: source.title,
            })),
        generatedAt: now.toISOString(),
        model: result.model,
        promptVersions: `${result.promptVersions.write}/${result.promptVersions.verify}`,
    };
}
