import { showsKoreaImplication } from '@/entities/market-issue/lib/issueKoreaImplication';
import {
    toReactionRows,
    type IssueLabelTranslator,
} from '@/entities/market-issue/lib/issueReactionLabels';
import type {
    IssueTimelineArticle,
    MarketIssueExplainer,
    MarketIssueRecord,
} from '@/entities/market-issue/model';

/**
 * `get_market_issue`가 돌려줄 이슈 한 건의 압축 보기. 화면(`MarketIssuePage`)과 같은 읽기 모델(`IssuePageData`)과 같은 반응 표
 * 함수(`toReactionRows`)를 쓴다 — 모델이 보는 이름·숫자가 화면과 같다. 없는 값은 **키 자체를 싣지 않는다**(빈 배열을 "기사가
 * 없다"로 읽지 않게).
 *
 * 순수 함수라 서버 전용 모듈을 끌어오지 않는다. 결과 상한(6,000자)을 넘기지 않게 해설 본문은 단계적으로 줄인다.
 */

/** 이슈 결과에 싣는 최근 기사 수. */
const ISSUE_ARTICLE_LIMIT = 5;
/** 해설 구역 수 상한과, 구역 본문을 줄이는 단계(문자). 결과가 예산을 넘으면 다음 단계로 내려간다. */
const ISSUE_EXPLAINER_SECTION_LIMIT = 4;
const ISSUE_EXPLAINER_BODY_STEPS: readonly number[] = [700, 400, 220, 0];
/** 이슈 결과 전체의 목표 크기(문자). 실행기 상한(6,000)보다 낮게 두어 봉투와 `notes` 몫을 남긴다. */
const ISSUE_RESULT_BUDGET_CHARS = 5_000;

function clip(text: string, max: number): string {
    const chars = [...text];
    return chars.length <= max ? text : `${chars.slice(0, max - 1).join('')}…`;
}

interface IssueViewInput {
    issue: MarketIssueRecord;
    articles: readonly IssueTimelineArticle[];
    url: string;
    labels: IssueLabelTranslator;
}

function explainerView(
    explainer: MarketIssueExplainer,
    bodyChars: number
): Record<string, unknown> {
    return {
        title: explainer.titleKo,
        summary: explainer.summaryKo,
        ...(bodyChars === 0
            ? {}
            : {
                  sections: explainer.sections
                      .slice(0, ISSUE_EXPLAINER_SECTION_LIMIT)
                      .map(section => ({
                          heading: section.heading,
                          body: clip(section.body, bodyChars),
                      })),
              }),
        sources: explainer.sources.map(source => ({
            publisher: source.publisher,
            title: source.title,
            url: source.url,
        })),
    };
}

/** 이슈 한 건의 상세. 해설 본문이 예산을 넘기면 구역 본문을 줄이고, 그래도 넘으면 구역을 뺀다. */
export function buildIssueDetail(input: IssueViewInput): {
    issue: Record<string, unknown>;
    hasExplainer: boolean;
    hasReaction: boolean;
} {
    const { issue, articles, url, labels } = input;
    const reaction = toReactionRows(issue.reaction, labels).map(row => ({
        metric: row.label,
        change: row.value,
    }));
    const koreaImplication = showsKoreaImplication(issue)
        ? issue.verification.koreaImplication
        : undefined;
    const recent = articles
        .slice(-ISSUE_ARTICLE_LIMIT)
        .reverse()
        .map(article => ({
            outlet: article.outlet,
            title: article.titleKo,
            publishedAt: article.publishedAt,
            url: article.url,
        }));
    const { explainer } = issue.verification;
    const base = {
        slug: issue.slug,
        market: issue.market,
        title: issue.titleKo,
        summary: issue.summaryKo,
        stage: issue.stage,
        status: issue.status,
        topic: issue.topic,
        firstSeen: issue.firstSeen,
        lastSeen: issue.lastSeen,
        url,
        ...(reaction.length === 0 ? {} : { reaction }),
        ...(koreaImplication === undefined ? {} : { koreaImplication }),
        ...(recent.length === 0 ? {} : { articles: recent }),
    };
    if (explainer === undefined)
        return {
            issue: base,
            hasExplainer: false,
            hasReaction: reaction.length > 0,
        };
    const fitted = ISSUE_EXPLAINER_BODY_STEPS.map(bodyChars => ({
        ...base,
        explainer: explainerView(explainer, bodyChars),
    }));
    const chosen =
        fitted.find(
            candidate =>
                JSON.stringify(candidate).length <= ISSUE_RESULT_BUDGET_CHARS
        ) ?? fitted[fitted.length - 1];
    return {
        issue: chosen,
        hasExplainer: true,
        hasReaction: reaction.length > 0,
    };
}
