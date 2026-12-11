import {
    ISSUE_SIMILARITY_RECENT_DAYS,
    ISSUE_SIMILARITY_RECENT_LIMIT,
    briefOutcome,
    buildIssueBriefInput,
    isBriefDue,
    providerFailureVerification,
} from '@/entities/market-issue/lib/issueBrief';
import { marketIssuePath } from '@/entities/market-issue/lib/issuePaths';
import type { IssueLabelTranslator } from '@/entities/market-issue/lib/issueReactionLabels';
import type { MarketIssueRecord } from '@/entities/market-issue/model';
import {
    MARKET_ISSUE_BRIEF_CALL_TIMEOUT_MS,
    MARKET_ISSUE_BRIEF_CANDIDATE_LIMIT,
    MARKET_ISSUE_BRIEF_PER_TICK,
    MARKET_ISSUE_BRIEF_PER_TICK_PEAK,
    MARKET_ISSUE_INDEXNOW_DELAY_MS,
    MARKET_ISSUE_MARKETS,
    type MarketIssueMarket,
} from '@/shared/config/marketIssues';
import { MS_PER_DAY } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { isDeepSeekPeak } from '@/shared/lib/deepSeekPeak';
import { SITE_URL } from '@/shared/lib/seo';
import type { MarketPulseDeps } from './types';

type BriefStepDeps = Pick<MarketPulseDeps, 'issues'>;

export interface BriefsSummary {
    /** 이번 tick에 쓸 수 있는 브리프 수(피크 1, 그 밖 2). */
    budget: number;
    /** 모델을 부른 이슈 수. 예산을 넘지 않는다. */
    attempted: number;
    /** 검사·검토를 통과해 화면에 올린 수. */
    verified: number;
    /** core가 거절해 숨은 채로 남긴 수. */
    rejected: number;
    /** 공급자 오류·시간 초과·저장 실패로 끝난 수. */
    failed: number;
    /** IndexNow 대기열에 넣은 수. */
    indexNowQueued: number;
}

function emptySummary(budget: number): BriefsSummary {
    return {
        budget,
        attempted: 0,
        verified: 0,
        rejected: 0,
        failed: 0,
        indexNowQueued: 0,
    };
}

/** 저장 뒤의 부수 작업(태그 무효화, IndexNow)은 실패해도 던지지 않는다: 브리프는 이미 저장됐다. */
async function afterVerified(
    deps: BriefStepDeps,
    issue: MarketIssueRecord,
    indexable: boolean,
    now: Date,
    summary: BriefsSummary
): Promise<void> {
    try {
        deps.issues.brief.revalidateIssue(issue.slug);
    } catch (error) {
        console.error(
            '[market-pulse] issues brief revalidate failed:',
            redactDbErrorForLog(error)
        );
    }
    if (!indexable) return;
    try {
        const queued = await deps.issues.brief.enqueueIndexNow(
            [
                {
                    url: `${SITE_URL}${marketIssuePath(issue.slug)}`,
                    notBeforeMs: now.getTime() + MARKET_ISSUE_INDEXNOW_DELAY_MS,
                },
            ],
            now
        );
        summary.indexNowQueued += queued;
    } catch (error) {
        console.error(
            '[market-pulse] issues brief indexnow enqueue failed:',
            redactDbErrorForLog(error)
        );
    }
}

/**
 * 근접 중복 점검에 비교할 직전 이슈 요약(최근 14일, 공개된 이슈, 다른 슬러그이면서 먼저 열린 이슈만). 읽기 실패는 비교 없이 넘어간다 —
 * 점검의 재료가 없다고 검증된 브리프를 못 올리면 안 된다.
 */
async function recentIssueSummaries(
    deps: BriefStepDeps,
    issue: MarketIssueRecord,
    now: Date
): Promise<string[]> {
    try {
        // 같은 시장의 직전 이슈끼리만 견준다(미국 이슈 요약과 한국 이슈 요약은 같은 말을 해도 근접 중복이 아니다).
        const recent = await deps.issues.repo.listPublicSince(
            issueMarketOf(issue),
            new Date(now.getTime() - ISSUE_SIMILARITY_RECENT_DAYS * MS_PER_DAY),
            ISSUE_SIMILARITY_RECENT_LIMIT + 1
        );
        // 자기 자신(같은 슬러그)과, 이 이슈보다 늦게 열린 이슈는 비교하지 않는다: 같은 주제가 연이어 열린 이슈(연속한 FOMC)는
        // 나중 것만 앞의 것과 견주므로 둘 다 유사도만으로 noindex가 되지 않는다.
        return recent
            .filter(
                other =>
                    other.slug !== issue.slug &&
                    Date.parse(other.firstSeen) < Date.parse(issue.firstSeen)
            )
            .flatMap(other =>
                other.summaryKo === null ? [] : [other.summaryKo]
            )
            .slice(0, ISSUE_SIMILARITY_RECENT_LIMIT);
    } catch (error) {
        console.error(
            `[market-pulse] issues recent summaries failed (${issue.slug}):`,
            redactDbErrorForLog(error)
        );
        return [];
    }
}

/** 이슈 행의 시장. 저장된 값이 모르는 문자열이면(옛 행) 미국이다. */
function issueMarketOf(issue: MarketIssueRecord): MarketIssueMarket {
    return MARKET_ISSUE_MARKETS.find(market => market === issue.market) ?? 'us';
}

/** 한 이슈의 브리프. 던지지 않는다(호출부가 이슈마다 격리한다). 모델을 불렀으면 `true`다. */
async function briefOne(
    deps: BriefStepDeps,
    labels: IssueLabelTranslator,
    issue: MarketIssueRecord,
    now: Date,
    summary: BriefsSummary
): Promise<boolean> {
    const { repo, brief } = deps.issues;
    const articles = await repo.listIssueArticles(issue.id);
    const input = buildIssueBriefInput(issue, articles, labels);
    // 인용할 기사가 없으면 core가 거절한다(출처 한 건 이상 필수). 모델을 부르지 않고 다음 tick에 기사가 이어지길 기다린다.
    if (input === null || input.articles.length === 0) return false;

    // 던짐을 값으로 받는다: 공급자 오류와 시간 초과는 시도 기록만 남기고 이 이슈의 처리를 끝낸다.
    const attempt = await Promise.resolve()
        .then(() =>
            brief.run(input, {
                signal: AbortSignal.timeout(MARKET_ISSUE_BRIEF_CALL_TIMEOUT_MS),
            })
        )
        .then(
            result => ({ ok: true as const, result }),
            (error: unknown) => ({ ok: false as const, error })
        );
    if (!attempt.ok) {
        summary.attempted += 1;
        summary.failed += 1;
        console.error(
            `[market-pulse] issues brief provider failed (${issue.slug}):`,
            redactDbErrorForLog(attempt.error)
        );
        // 시도 기록이 저장되지 않아도 다음 tick이 다시 시도할 뿐이다. 그 실패가 이 이슈의 처리를 던지게 하지 않는다.
        await repo
            .saveBriefAttempt(issue.id, providerFailureVerification(issue, now))
            .catch((saveError: unknown) => {
                console.error(
                    `[market-pulse] issues brief attempt save failed (${issue.slug}):`,
                    redactDbErrorForLog(saveError)
                );
            });
        return true;
    }
    const { result } = attempt;
    summary.attempted += 1;

    const outcome = briefOutcome(
        issue,
        result,
        now,
        result.status === 'published'
            ? await recentIssueSummaries(deps, issue, now)
            : []
    );
    if (outcome.kind === 'rejected') {
        summary.rejected += 1;
        await repo.saveBriefAttempt(issue.id, outcome.verification);
        return true;
    }
    const seoReasons = outcome.save.verification.seo?.reasons ?? [];
    if (seoReasons.length > 0)
        console.warn(
            `[market-pulse] issues brief noindex by seo check (${issue.slug}): ${seoReasons.join(', ')} similarity=${outcome.save.verification.seo?.similarity ?? 'none'}`
        );
    const written = await repo.saveBrief(issue.id, outcome.save);
    if (!written) return true;
    summary.verified += 1;
    await afterVerified(deps, issue, outcome.save.indexable, now, summary);
    return true;
}

/**
 * 시장별 후보를 한 줄로 잇되, 한국 후보가 있으면 예산 안에 한국 한 자리를 남긴다. 미국이 앞이라 그냥 이으면 미국 후보가 예산을
 * 다 써서(피크는 1건) 한국이 매 tick 굶는다. 미국 후보가 모자라면 자리는 자연히 한국으로 간다.
 */
function reserveKrSlot(
    dueByMarket: readonly (readonly MarketIssueRecord[])[],
    markets: readonly MarketIssueMarket[],
    budget: number
): MarketIssueRecord[] {
    const krIndex = markets.indexOf('kr');
    const kr = krIndex === -1 ? [] : dueByMarket[krIndex];
    const others = dueByMarket.flatMap((list, index) =>
        index === krIndex ? [] : list
    );
    if (kr.length === 0) return others;
    const [firstKr, ...restKr] = kr;
    return [
        ...others.slice(0, Math.max(0, budget - 1)),
        firstKr,
        ...others.slice(Math.max(0, budget - 1)),
        ...restKr,
    ];
}

/**
 * 주요 이슈의 브리프 단계. 발행됐지만 검증된 브리프가 없는 이슈에 제목과 요약을 쓴다(core `runMarketIssueBrief`: 쓰기,
 * 결정 검사, 검토, 한 번의 고쳐쓰기).
 *
 * - **예산**: 한 tick에 최대 2건, DeepSeek 피크에는 1건(뉴스 보강과 같은 원칙). 시도할 차례(`isBriefDue`)인 이슈 중
 *   첫 보도가 빠른 순이다. 한국 후보가 있으면 예산 한 자리는 한국 몫이다(`reserveKrSlot`).
 * - **fail-closed**: 거절·공급자 오류는 이슈를 숨긴 채 두고 시도 기록만 남긴다(거절 3회면 포기, 간격 30분. 공급자 오류는
 *   거절과 따로 세어 간격이 30분 · 2^n으로 늘고 상한 6시간, 6회면 포기). 화면·사이트맵·
 *   메타는 `briefVerified`가 참인 이슈만 읽는다.
 * - **검증됐을 때**: 제목·요약·검증 기록·색인 대상 여부를 저장하고, 그 이슈 페이지와 목록 태그를 무효화하고, 색인
 *   대상이면 IndexNow 대기열에 넣는다.
 * - 이슈마다 자기 try/catch가 있어 한 건의 실패가 다음 이슈를 막지 않는다. 하드 마감이 지나거나 `canStartCall`이 거짓이면
 *   (이 브리프가 상한 360초까지 가면 락 만료 전에 끝나지 못한다) 새 호출을 시작하지 않는다. 시각 계산은 `leaseTiming.ts`:
 *   `run` 진입 + 840초(락 TTL) - 30초(여유) - 360초(브리프 상한) = 450초가 마지막 시작 시각이다.
 */
export async function runIssueBriefs(
    deps: BriefStepDeps,
    now: Date,
    isHardDeadlineReached: () => boolean,
    canStartCall: () => boolean,
    markets: readonly MarketIssueMarket[]
): Promise<BriefsSummary> {
    const budget = isDeepSeekPeak(now)
        ? MARKET_ISSUE_BRIEF_PER_TICK_PEAK
        : MARKET_ISSUE_BRIEF_PER_TICK;
    const summary = emptySummary(budget);
    // 시장마다 명시해 읽고(미국이 앞) 한 예산을 나눠 쓴다: 미국 후보가 예산을 다 쓰면 한국 후보는 다음 tick에 쓴다.
    const perMarket = await Promise.all(
        markets.map(market =>
            deps.issues.repo.listNeedingBrief(
                market,
                MARKET_ISSUE_BRIEF_CANDIDATE_LIMIT,
                now
            )
        )
    );
    const dueByMarket = perMarket.map(list =>
        list.filter(issue => isBriefDue(issue, now))
    );
    const candidates = reserveKrSlot(dueByMarket, markets, budget);

    // 쓸 이슈가 없는 대부분의 tick은 번역자를 만들지 않는다.
    if (candidates.length === 0) return summary;
    const labels = await deps.issues.brief.loadLabels();

    for (const issue of candidates) {
        if (
            summary.attempted >= budget ||
            isHardDeadlineReached() ||
            !canStartCall()
        ) {
            break;
        }
        try {
            await briefOne(deps, labels, issue, now, summary);
        } catch (error) {
            summary.failed += 1;
            console.error(
                `[market-pulse] issues brief failed (${issue.slug}):`,
                redactDbErrorForLog(error)
            );
        }
    }
    return summary;
}
