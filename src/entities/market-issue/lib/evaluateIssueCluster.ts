import {
    evaluateMarketIssue,
    MARKET_ISSUE_THRESHOLDS,
    type MarketIssueEvaluation,
    type MarketIssueReaction,
} from '@y0ngha/siglens-core';
import {
    MARKET_ISSUE_REEVALUATE_WINDOW_MS,
    type MarketIssueMarket,
    MARKET_ISSUE_SCHEDULED_AFTER_MS,
} from '@/shared/config/marketIssues';
import { MS_PER_HOUR } from '@/shared/config/time';
import type {
    IssueClusterArticle,
    MarketIssueRecord,
    MarketIssueTopic,
} from '../model';
import {
    clusterEventKey,
    clusterTopic,
    type IssueCluster,
} from './clusterIssueArticles';
import {
    measureIssueReactions,
    type MeasureReactionsInput,
} from './measureIssueReactions';
import { normalizeOutlet } from './normalizeOutlet';
import { hasOfficialSource } from './officialSource';
import {
    findScheduledRelease,
    type ScheduledRelease,
} from './scheduledReleases';

const isPublished = (
    issue: MarketIssueRecord | null
): issue is MarketIssueRecord => issue?.status === 'published';

/**
 * 이 묶음을 판정할 기준 시각(첫 보도): 반응의 기준·창이 여기서 시작한다. 판정할 이유가 없으면 `null`.
 *
 * - 새 묶음·후보: 매체 창(`outletWindowHours`) 안의 첫 기사. 창이 미끄러지면 기준도 같이 움직인다(처음 한 매체가 하루
 *   앞서 미리 보도했다고 영원히 확인이 안 되는 일을 막는다).
 * - 발행된 이슈: 새 기사가 있거나 마지막 보도 뒤 2시간 안일 때만(반응이 쌓이는 동안) 판정한다. 기준은 **저장된 첫 보도
 *   시각(`firstSeen`)으로 고정**이다. 최근 기사로 기준을 옮기면 반응 창이 사건 뒤쪽으로 밀려 이미 지난 큰 움직임이
 *   창 밖으로 빠지고, 강도가 `previous.peak`보다 낮게 나와 사건이 계속되는 중에도 `ease`로 뒤집힌다(기사가 2시간
 *   넘게 띄엄띄엄 올 때). 새 기사도 없고 2시간도 지났으면 판정하지 않는다(국면을 그대로 둔다).
 */
export function pickEvaluationAnchor(
    cluster: IssueCluster,
    issue: MarketIssueRecord | null,
    now: Date
): Date | null {
    const nowMs = now.getTime();
    const times = (articles: readonly IssueClusterArticle[]): number[] =>
        articles
            .map(article => article.publishedAt.getTime())
            .filter(time => time <= nowMs);
    const candidates = isPublished(issue)
        ? [
              ...times(cluster.newArticles),
              ...times(cluster.articles).filter(
                  time => time >= nowMs - MARKET_ISSUE_REEVALUATE_WINDOW_MS
              ),
          ]
        : times(cluster.articles).filter(
              time =>
                  time >=
                  nowMs -
                      MARKET_ISSUE_THRESHOLDS.outletWindowHours * MS_PER_HOUR
          );
    if (candidates.length === 0) return null;
    if (isPublished(issue)) return new Date(issue.firstSeen);
    return new Date(Math.min(...candidates));
}

export interface ClusterDecision {
    anchor: Date;
    topic: MarketIssueTopic;
    eventKey: string | null;
    scheduled: boolean;
    evaluation: MarketIssueEvaluation;
    reactions: MarketIssueReaction[];
    /** 묶음 기사 전체의 서로 다른 매체 수(하위 브랜드를 합친 뒤). 게이트는 core가 창 안에서 따로 센다. */
    outletCount: number;
    lastSeen: Date;
}

export interface EvaluateClusterInput {
    /** 어느 시장의 판정인가. 반응 지표·임계값(core `market`)이 시장마다 다르다. */
    market: MarketIssueMarket;
    cluster: IssueCluster;
    /** 이 묶음이 이어진 저장된 이슈. 새 묶음이면 `null`. */
    issue: MarketIssueRecord | null;
    anchor: Date;
    releases: readonly ScheduledRelease[];
    series: MeasureReactionsInput['series'];
    now: Date;
}

/**
 * 묶음 하나를 core `evaluateMarketIssue`로 판정한다.
 *
 * 입력을 만드는 규칙: 시장(`market`)은 core에 그대로 넘겨 임계값을 가르고(한국: 코스피·코스닥·원화 값), 매체는 하위 브랜드를 합친 이름으로, 반응은 보도 60분 전~60분 뒤(`measureIssueReactions`), 예정된
 * 일정은 묶음의 사건 키가 발표를 이름으로 가리킬 때만, 공식 출처는 거래소·감독기관 발행처만(제도 변경
 * `market_structure`만 core가 이 값을 읽는다). 이미 발행된 이슈는 `previous`(국면·강도 최고치)를 실어 확대·완화를 가른다. 후보(아직 통과한 적 없음)는
 * `previous` 없이 처음부터 판정한다.
 */
export function evaluateIssueCluster({
    market,
    cluster,
    issue,
    anchor,
    releases,
    series,
    now,
}: EvaluateClusterInput): ClusterDecision {
    const topic = clusterTopic(cluster.articles);
    const eventKey = clusterEventKey(issue?.eventKey ?? null, cluster.articles);
    const scheduledRelease = findScheduledRelease({
        topic,
        eventKey,
        articleTimes: cluster.articles.map(article => article.publishedAt),
        releases,
        now,
        afterMs: MARKET_ISSUE_SCHEDULED_AFTER_MS,
    });
    const { reactions, marketsClosed } = measureIssueReactions({
        series,
        anchor,
        now,
        market,
    });
    const outlets = cluster.articles.map(article =>
        normalizeOutlet(article.outlet)
    );
    const evaluation = evaluateMarketIssue({
        market,
        topic,
        scheduled: scheduledRelease !== null,
        // 제도 변경(`market_structure`)만 공식 출처로 통과하는 규칙은 core 게이트가 쥔다(다른 주제는 이 값을 읽지 않는다).
        officialSource: hasOfficialSource(
            cluster.articles.map(article => article.outlet)
        ),
        articles: cluster.articles.map((article, index) => ({
            outlet: outlets[index],
            publishedAt: article.publishedAt.toISOString(),
        })),
        reactions,
        marketsClosed,
        previous: isPublished(issue)
            ? { stage: issue.stage, peak: issue.verification.peak ?? 0 }
            : undefined,
        now: now.toISOString(),
    });
    return {
        anchor,
        topic,
        eventKey,
        scheduled: scheduledRelease !== null,
        evaluation,
        reactions,
        outletCount: new Set(outlets).size,
        lastSeen: new Date(
            Math.max(...cluster.articles.map(a => a.publishedAt.getTime()))
        ),
    };
}
