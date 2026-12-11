import {
    matchIssueOdds,
    sameIssueOddsLinks,
} from '@/entities/market-expectations/lib/issueOddsMatch';
import {
    redactDbErrorForLog,
    redactedErrorMessage,
} from '@/shared/db/redactDbErrorForLog';
import type { IssueOddsDeps, IssuesDeps, StepResult } from './types';

/** 이 단계가 쓰는 의존성만: 이슈 단계의 켜짐 판정과 이음 의존성. */
interface IssueOddsStepDeps {
    issues: Pick<IssuesDeps, 'isEnabled'>;
    issueOdds: IssueOddsDeps;
}

export interface IssueOddsSummary {
    /** 맞춰 본 활성 이슈 수. */
    issues: number;
    /** 이번에 이음이 바뀌어 쓴(그리고 무효화한) 이슈 수. */
    updated: number;
    /** 이음 하나의 읽기·쓰기가 던져서 건너뛴 이슈 수. 다른 이슈는 계속 돈다. */
    failed: number;
}

export type IssueOddsResult = StepResult<IssueOddsSummary>;

/**
 * 활성 이슈마다 사건 확률(`event_odds`)을 맞춰 `mx:issue-odds:v1:{slug}`에 쓴다. 이슈가 새로 공개되거나 갱신되면(사건 키·제목이
 * 바뀌면) 다음 tick이 이음을 다시 계산한다. 이음이 같으면 쓰지도 무효화하지도 않아 15분마다 페이지를 새로 굽지 않는다.
 *
 * 이슈 단계가 꺼져 있거나 최신 사건 확률을 읽지 못했으면 건너뛴다(이전 이음이 그대로 남는다). 읽기·쓰기 실패는 이슈 하나의 실패로 가두고 이슈 판정에는 영향이 없다 — 사건 확률은
 * 이슈 페이지의 보강이다.
 */
export async function runIssueOdds(
    deps: IssueOddsStepDeps,
    now: Date
): Promise<IssueOddsResult> {
    if (!deps.issues.isEnabled()) {
        return { status: 'skipped', reason: 'issues-disabled' };
    }
    try {
        const [issues, items] = await Promise.all([
            deps.issueOdds.listActive(now),
            deps.issueOdds.readEventOdds(),
        ]);
        // 최신 사건 확률을 못 읽은 tick은 이음을 건드리지 않는다: 읽기 실패를 "열린 시장이 없다"로 오해해 멀쩡한 이음을
        // 비우고 페이지를 새로 굽는 일을 막는다. 이음을 비우는 것은 읽었고(비어 있어도) 맞는 시장이 없을 때뿐이다.
        if (items === null) {
            return { status: 'skipped', reason: 'event-odds-unavailable' };
        }
        const outcomes = await Promise.all(
            issues.map(async issue => {
                try {
                    const links = matchIssueOdds(issue, items, now);
                    const previous = await deps.issueOdds.store.read(
                        issue.slug
                    );
                    if (sameIssueOddsLinks(previous?.links ?? null, links)) {
                        // 쓰지 않는 tick도 키의 TTL은 다시 건다: 이슈가 며칠 이어져도 이음이 만료돼 사라지지 않게.
                        if (previous !== null) {
                            await deps.issueOdds.store.touch(issue.slug);
                        }
                        return 'same' as const;
                    }
                    const written = await deps.issueOdds.store.write(
                        issue.slug,
                        { updatedAt: now.toISOString(), links }
                    );
                    // 쓰지 못했으면(Redis 없음) 무효화해도 같은 값을 읽는다. 다음 tick이 다시 시도한다.
                    if (!written) return 'failed' as const;
                    deps.issueOdds.revalidate(issue.slug);
                    return 'updated' as const;
                } catch (error) {
                    console.error(
                        `[market-pulse] issue odds failed (${issue.slug}):`,
                        redactDbErrorForLog(error)
                    );
                    return 'failed' as const;
                }
            })
        );
        return {
            status: 'ok',
            issues: issues.length,
            updated: outcomes.filter(outcome => outcome === 'updated').length,
            failed: outcomes.filter(outcome => outcome === 'failed').length,
        };
    } catch (error) {
        const message = redactedErrorMessage(error);
        console.error('[market-pulse] issue odds step failed:', message);
        return { status: 'failed', error: message };
    }
}
