import {
    MARKET_ISSUE_THRESHOLDS,
    type MarketIssueReactionMetric,
} from '@y0ngha/siglens-core';
import {
    clusterIssueArticles,
    type IssueCluster,
    type OpenIssueForClustering,
} from '@/entities/market-issue/lib/clusterIssueArticles';
import {
    evaluateIssueCluster,
    pickEvaluationAnchor,
    type ClusterDecision,
} from '@/entities/market-issue/lib/evaluateIssueCluster';
import {
    issueSlug,
    resolveIssueSlug,
} from '@/entities/market-issue/lib/issueSlug';
import { isIssueIndexable } from '@/entities/market-issue/lib/issueVisibility';
import type { ReactionPoint } from '@/entities/market-issue/lib/measureIssueReactions';
import { toScheduledReleases } from '@/entities/market-issue/lib/scheduledReleases';
import type {
    MarketIssueReactionEntry,
    MarketIssueRecord,
    MarketIssueUpsertInput,
} from '@/entities/market-issue/model';
import {
    MARKET_ISSUE_BASELINE_BEFORE_MS,
    MARKET_ISSUE_BASELINE_LOOKBACK_MS,
    MARKET_ISSUE_CALENDAR_LOOKBACK_MS,
    MARKET_ISSUE_MARKET,
    MARKET_ISSUE_REACTION_INSTRUMENTS,
} from '@/shared/config/marketIssues';
import { MS_PER_HOUR } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { runIssueBriefs, type BriefsSummary } from './runIssueBriefs';
import type { MarketPulseDeps, StepResult } from './types';

/** 이 단계가 쓰는 의존성만. */
type IssuesStepDeps = Pick<MarketPulseDeps, 'issues'>;

export interface IssuesSummary {
    /** 이번 tick에 만들어진 묶음 수(열린 이슈에 이어진 것 포함, 판정 대상이 아닌 것도). */
    clusters: number;
    /** 판정(core `evaluateMarketIssue`)까지 간 묶음 수. */
    evaluated: number;
    /** 새로 만든 이슈 수(통과 + 후보). */
    created: number;
    /** 기록한 국면 변경(시작·확대·완화) 수. */
    stageEvents: number;
    /** 48시간 새 기사 없음으로 내린 이슈 수. */
    retired: number;
    /** 묶음 하나의 판정·저장이 던져서 건너뛴 수. 다른 묶음은 계속 돈다. */
    failedClusters: number;
    /** 시간 상한에 걸려 판정하지 못한 묶음 수. 다음 tick이 이어 받는다. */
    skippedClusters: number;
    /** 브리프(제목과 요약) 단계 결과. 단계가 던지면 `null`(다른 결과는 그대로 남는다). */
    briefs: BriefsSummary | null;
}

export type IssuesResult = StepResult<IssuesSummary>;

const ISO_DATE_LENGTH = 10;
const utcDate = (time: number): string =>
    new Date(time).toISOString().slice(0, ISO_DATE_LENGTH);

function toReactionEntries(
    reactions: ClusterDecision['reactions']
): MarketIssueReactionEntry[] {
    return reactions.map(({ metric, value }) => ({ metric, value }));
}

function toOpenIssues(
    open: readonly MarketIssueRecord[],
    articlesByIssue: ReadonlyMap<string, OpenIssueForClustering['articles']>
): OpenIssueForClustering[] {
    return open.map(issue => ({
        id: issue.id,
        eventKey: issue.eventKey,
        titleKo: issue.titleKo,
        topic: issue.topic,
        firstSeen: new Date(issue.firstSeen),
        articles: articlesByIssue.get(issue.id) ?? [],
    }));
}

/** 지표별로 `[from, now]` 슬롯을 읽는다. 한 지표가 실패하면 그 지표만 비고(반응이 모자란 채로 판정) 로그를 남긴다. */
async function readSeries(
    deps: IssuesStepDeps,
    from: Date,
    to: Date
): Promise<Partial<Record<MarketIssueReactionMetric, ReactionPoint[]>>> {
    const metrics = Object.keys(
        MARKET_ISSUE_REACTION_INSTRUMENTS
    ) as MarketIssueReactionMetric[];
    const settled = await Promise.allSettled(
        metrics.map(metric =>
            deps.issues.readMacroRange(
                MARKET_ISSUE_REACTION_INSTRUMENTS[metric],
                from,
                to
            )
        )
    );
    const series: Partial<Record<MarketIssueReactionMetric, ReactionPoint[]>> =
        {};
    settled.forEach((result, index) => {
        const metric = metrics[index];
        if (result.status === 'fulfilled') {
            series[metric] = result.value.map(row => ({
                slotAt: row.slotAt,
                price: row.price,
                quoteAt: row.quoteAt,
            }));
            return;
        }
        console.error(
            `[market-pulse] issues series read failed (${metric}):`,
            redactDbErrorForLog(result.reason)
        );
    });
    return series;
}

/**
 * 판정 결과를 저장한다.
 *
 * - 통과: 발행(`published`)하고 국면을 기록한다. 이슈가 처음 통과하면 `start`, 이어서 `escalate`·`ease`다(국면이 안 바뀐
 *   판정은 기록하지 않는다). 강도 최고치(`peak`)를 판정 기록에 실어 다음 tick의 `previous`가 되게 한다.
 * - 후보(닫힌 시장이라 반응을 못 잼): 새 이슈는 `candidate`로 두어 화면에 올리지 않고, 다음 판정을 기다린다.
 * - 기각: 새 묶음은 아무것도 쓰지 않는다. 열린 이슈는 개수·마지막 기사 시각만 갱신하고 저장된 국면·판정은 그대로 둔다
 *   (core: 열린 이슈의 기각은 보도가 잠잠하다는 뜻이지 사건이 끝났다는 뜻이 아니다 — 끝은 48시간 규칙이 정한다).
 */
async function persistDecision(
    deps: IssuesStepDeps,
    cluster: IssueCluster,
    issue: MarketIssueRecord | null,
    decision: ClusterDecision,
    now: Date,
    takenSlugs: Set<string>
): Promise<{ created: boolean; stageEvents: number }> {
    const { evaluation } = decision;
    const isPass = evaluation.verdict === 'pass';
    if (issue === null && evaluation.verdict === 'reject') {
        return { created: false, stageEvents: 0 };
    }
    const first = cluster.articles[0];
    const firstSeen =
        issue === null ? first.publishedAt : new Date(issue.firstSeen);
    const reaction = toReactionEntries(decision.reactions);
    const prior = issue?.verification;
    // 발행된 이슈의 반응표는 가장 센 쪽(peak)을 둔다. 기준이 첫 보도로 고정돼도 시세 슬롯이 늦게 채워지거나 움직임이
    // 되돌아오면 작은 값이 나올 수 있는데, 그 값이 저장된 최고 반응표를 덮으면 화면 숫자가 줄어든다.
    const keepsPeakReaction =
        issue !== null &&
        issue.status === 'published' &&
        evaluation.strength < (prior?.peak ?? 0);
    // 열린 이슈의 기각·후보는 저장된 판정 상태를 그대로 둔다.
    const stored =
        issue !== null && !isPass && issue.status === 'published'
            ? issue
            : null;
    const slug =
        issue?.slug ??
        resolveIssueSlug({
            eventKey: decision.eventKey,
            titleKo: first.titleKo,
            firstSeen,
            existing: null,
            taken: new Set([
                ...takenSlugs,
                ...(await deps.issues.repo.listSlugsWithPrefix(
                    issueSlug({
                        eventKey: decision.eventKey,
                        titleKo: first.titleKo,
                        firstSeen,
                    })
                )),
            ]),
        });
    const input: MarketIssueUpsertInput = {
        slug,
        market: MARKET_ISSUE_MARKET,
        topic: decision.topic,
        eventKey: decision.eventKey,
        titleKo: issue?.titleKo ?? first.titleKo,
        summaryKo: null,
        stage: stored?.stage ?? evaluation.stage,
        status: isPass || stored !== null ? 'published' : 'candidate',
        scheduled: decision.scheduled || (issue?.scheduled ?? false),
        firstSeen,
        lastSeen: decision.lastSeen,
        articleCount: cluster.articles.length,
        outletCount: decision.outletCount,
        reaction:
            stored?.reaction ?? (keepsPeakReaction ? issue.reaction : reaction),
        verification: stored?.verification ?? {
            verdict: evaluation.verdict,
            reasons: [...evaluation.reasons],
            briefVerified: prior?.briefVerified ?? false,
            peak: Math.max(prior?.peak ?? 0, evaluation.strength),
            // 브리프 시도 기록을 잃으면 거절 횟수가 0으로 돌아가 같은 이슈를 끝없이 다시 쓴다.
            ...(prior?.brief === undefined ? {} : { brief: prior.brief }),
            // SEO 점검 결과도 잃으면 개수가 늘 때 다시 색인 대상이 된다(근접 중복으로 막은 이슈가 풀린다).
            ...(prior?.seo === undefined ? {} : { seo: prior.seo }),
            // 브리프·해설 단계가 나중에 채운 값들도 잃으면 화면의 구역이 판정 tick마다 사라졌다 돌아온다.
            ...(prior?.koreaImplication === undefined
                ? {}
                : { koreaImplication: prior.koreaImplication }),
            ...(prior?.explainer === undefined
                ? {}
                : { explainer: prior.explainer }),
            ...(prior?.explainerAttempt === undefined
                ? {}
                : { explainerAttempt: prior.explainerAttempt }),
        },
        indexable: false,
    };
    // 색인 대상 여부는 개수가 늘 때마다 다시 센다(브리프가 먼저 검증된 뒤 기사가 5건·매체가 3곳이 되는 경우). 요약은 저장된
    // 값이 그대로 남는다(`summaryKo`는 null이 덮지 못한다).
    input.indexable = isIssueIndexable({
        status: input.status,
        summaryKo: issue?.summaryKo ?? null,
        verification: input.verification,
        outletCount: input.outletCount,
        articleCount: input.articleCount,
    });
    // 이슈 행·기사 연결·국면 기록은 한 트랜잭션이다. 중간에 던지면 전부 되돌아가 다음 tick이 같은 입력으로 다시 한다.
    const { record, stageEventWritten } =
        await deps.issues.repo.saveClusterDecision({
            issue: input,
            newsIds: cluster.newArticles.map(article => article.id),
            stageEvent:
                isPass && evaluation.stageChanged
                    ? { stage: evaluation.stage, at: now, reaction }
                    : null,
        });
    takenSlugs.add(record.slug);
    return { created: issue === null, stageEvents: stageEventWritten ? 1 : 0 };
}

/**
 * 주요 이슈 단계 한 번. 시장 전체 일반 피드의 최근 6시간 기사(카드 분석이 `market` 범위·`other` 아닌 주제로 분류한 것)를
 * 열린 이슈와 새 묶음으로 나누고(`clusterIssueArticles`), 묶음마다 반응·예정 일정·공식 출처를 모아 core
 * `evaluateMarketIssue`로 판정해 저장한 뒤, 48시간 새 기사가 없는 이슈를 내린다.
 *
 * 격리: 묶음마다 자기 try/catch가 있어 한 묶음의 저장 실패가 나머지를 막지 않는다. `shouldStop`이 참이 되면(단계 시간
 * 상한) 새 묶음을 시작하지 않고 끝낸다 — 못 한 묶음은 다음 tick이 같은 입력으로 다시 한다(저장이 멱등이라 안전하다).
 * 이 함수가 던지면 호출자(`runMarketPulse`)가 한 번 더 감싼다.
 */
export async function runIssues(
    deps: IssuesStepDeps,
    now: Date,
    shouldStop: () => boolean,
    isHardDeadlineReached: () => boolean = () => false,
    canStartBriefCall: () => boolean = () => true
): Promise<IssuesResult> {
    if (!deps.issues.isEnabled())
        return { status: 'skipped', reason: 'disabled' };
    const { repo } = deps.issues;
    const windowMs = MARKET_ISSUE_THRESHOLDS.outletWindowHours * MS_PER_HOUR;

    const open = await repo.findOpen(MARKET_ISSUE_MARKET, now);
    const links = await repo.listArticlesOfIssues(open.map(issue => issue.id));
    const articlesByIssue = new Map<
        string,
        OpenIssueForClustering['articles'][number][]
    >();
    for (const { issueId, article } of links) {
        articlesByIssue.set(issueId, [
            ...(articlesByIssue.get(issueId) ?? []),
            article,
        ]);
    }
    const windowArticles = await deps.issues.listWindowArticles(
        new Date(now.getTime() - windowMs),
        now
    );
    const clusters = clusterIssueArticles(
        toOpenIssues(open, articlesByIssue),
        windowArticles
    );
    const issueById = new Map(open.map(issue => [issue.id, issue]));

    const targets = clusters.flatMap(cluster => {
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — 새 묶음의 `issueId`(`null`)로 `issueById.get`을 불러도 `undefined`라 같은 `null`이 나온다(이 분기는 키 타입 좁히기용이다)
        const issue =
            cluster.issueId === null
                ? null
                : (issueById.get(cluster.issueId) ?? null);
        const anchor = pickEvaluationAnchor(cluster, issue, now);
        return anchor === null ? [] : [{ cluster, issue, anchor }];
    });

    const summary: IssuesSummary = {
        clusters: clusters.length,
        evaluated: 0,
        created: 0,
        stageEvents: 0,
        retired: 0,
        failedClusters: 0,
        skippedClusters: 0,
        briefs: null,
    };

    if (targets.length > 0) {
        const earliest = Math.min(...targets.map(t => t.anchor.getTime()));
        const [releases, series] = await Promise.all([
            deps.issues
                .listCalendar(
                    utcDate(now.getTime() - MARKET_ISSUE_CALENDAR_LOOKBACK_MS),
                    utcDate(now.getTime())
                )
                .then(toScheduledReleases)
                .catch((error: unknown) => {
                    // 일정이 없으면 예정 일정 통과만 못 한다(반응 경로는 그대로). 판정 전체를 접지 않는다.
                    console.error(
                        '[market-pulse] issues calendar read failed:',
                        redactDbErrorForLog(error)
                    );
                    return [];
                }),
            readSeries(
                deps,
                new Date(
                    earliest -
                        MARKET_ISSUE_BASELINE_BEFORE_MS -
                        MARKET_ISSUE_BASELINE_LOOKBACK_MS
                ),
                now
            ),
        ]);
        const takenSlugs = new Set<string>();
        for (const { cluster, issue, anchor } of targets) {
            if (shouldStop()) {
                summary.skippedClusters += 1;
                continue;
            }
            try {
                const decision = evaluateIssueCluster({
                    cluster,
                    issue,
                    anchor,
                    releases,
                    series,
                    now,
                });
                summary.evaluated += 1;
                const outcome = await persistDecision(
                    deps,
                    cluster,
                    issue,
                    decision,
                    now,
                    takenSlugs
                );
                if (outcome.created) summary.created += 1;
                summary.stageEvents += outcome.stageEvents;
            } catch (error) {
                summary.failedClusters += 1;
                console.error(
                    '[market-pulse] issues cluster failed:',
                    redactDbErrorForLog(error)
                );
            }
        }
    }

    // 브리프는 판정 결과 저장 뒤에 돈다: 이번 tick에 발행된 이슈도 곧바로 제목과 요약을 받는다. 자기 시간 예산이 있고
    // (한 tick 1~2건), 던져도 퇴장과 판정 결과를 막지 않는다.
    try {
        summary.briefs = await runIssueBriefs(
            deps,
            now,
            isHardDeadlineReached,
            canStartBriefCall
        );
    } catch (error) {
        console.error(
            '[market-pulse] issues briefs failed:',
            redactDbErrorForLog(error)
        );
    }

    // 퇴장은 판정 결과와 무관하게 돈다 — 새 기사가 없으니 판정할 묶음이 없는 날에도 오래된 이슈는 내려가야 한다.
    try {
        summary.retired = await repo.retireQuiet(now);
        // 내려간 이슈가 띠에 남지 않게 목록을 새로 굽는다(띠는 페이지 HTML에 들어 있다).
        if (summary.retired > 0) deps.issues.brief.revalidateList();
    } catch (error) {
        console.error(
            '[market-pulse] issues retire failed:',
            redactDbErrorForLog(error)
        );
    }
    return { status: 'ok', ...summary };
}
