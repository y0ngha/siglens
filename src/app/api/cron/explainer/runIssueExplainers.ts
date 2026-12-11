import type {
    MacroExplainerAuditResult,
    MacroExplainerDraft,
    MacroExplainerInput,
    MacroExplainerSource,
    RunMacroExplainerOptions,
    RunMacroExplainerResult,
} from '@y0ngha/siglens-core';
import { truncateExplainerSources } from '@y0ngha/siglens-core';
import type { OfficialFetchResult } from '@/entities/macro-explainer/api/fetchOfficialSource';
import {
    ISSUE_EXPLAINER_PER_RUN,
    ISSUE_EXPLAINER_TOPICS,
    isExplainerDue,
    nextAttempt,
    pickOfficialSourceUrls,
    toIssueExplainer,
} from '@/entities/market-issue/lib/issueExplainer';
import { marketIssuePath } from '@/entities/market-issue/lib/issuePaths';
import { isIssueIndexable } from '@/entities/market-issue/lib/issueVisibility';
import type {
    IssueTimelineArticle,
    MarketIssueExplainer,
    MarketIssueExplainerAttempt,
    MarketIssueRecord,
    MarketIssueTopic,
} from '@/entities/market-issue/model';
import type { IndexNowQueueEntry } from '@/shared/api/indexNowQueue';
import {
    MARKET_ISSUE_INDEXNOW_DELAY_MS,
    type MarketIssueMarket,
} from '@/shared/config/marketIssues';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { EmailMessage } from '@/shared/email/types';
import { escapeHtml } from '@/shared/lib/escapeHtml';
import { SITE_URL } from '@/shared/lib/seo';

/** 후보를 한 번에 읽는 수. 공식 문서 주소가 없는 이슈는 건너뛰므로 이번에 쓸 수 있는 수보다 넉넉히 읽는다. */
export const ISSUE_EXPLAINER_CANDIDATE_LIMIT = 50;

export interface IssueExplainerRepository {
    listNeedingExplainer(
        market: MarketIssueMarket,
        topics: readonly MarketIssueTopic[],
        limit: number,
        now: Date
    ): Promise<MarketIssueRecord[]>;
    listIssueArticles(issueId: string): Promise<IssueTimelineArticle[]>;
    saveExplainerResult(
        issueId: string,
        patch: {
            explainer?: MarketIssueExplainer;
            explainerAttempt: MarketIssueExplainerAttempt;
        }
    ): Promise<boolean>;
}

export interface IssueExplainerDeps {
    readonly repository: IssueExplainerRepository;
    fetchSource(url: string): Promise<OfficialFetchResult>;
    /** 코어 `runMacroExplainer`. 테스트가 대신한다. */
    runExplainer(
        input: MacroExplainerInput,
        options: RunMacroExplainerOptions
    ): Promise<RunMacroExplainerResult>;
    /** 다른 모델의 읽기 감사 훅. 용어 해설과 같은 것이다(감사 모델이 없으면 늘 실패로 답한다). */
    createAudit(
        sources: readonly MacroExplainerSource[]
    ): (draft: MacroExplainerDraft) => Promise<MacroExplainerAuditResult>;
    /** 이슈 페이지의 캐시 태그를 무효화한다. */
    revalidateIssue(slug: string): void;
    /** IndexNow 대기열에 넣는다(운영 호스트가 아니면 0). */
    enqueueIndexNow(
        entries: readonly IndexNowQueueEntry[],
        now: Date
    ): Promise<number>;
    notify(message: Omit<EmailMessage, 'to'>): Promise<boolean>;
}

export interface IssueExplainerRunOptions {
    readonly now: Date;
    readonly isDeadlineReached: () => boolean;
    readonly deadlineSignal: AbortSignal;
}

export type IssueExplainerRunResult =
    | { readonly status: 'skipped'; readonly reason: 'deadline' | 'no_issue' }
    | {
          readonly status: 'done';
          readonly results: readonly IssueExplainerItemResult[];
      };

export interface IssueExplainerItemResult {
    readonly slug: string;
    readonly outcome:
        | MarketIssueExplainerAttempt['outcome']
        | 'exists'
        /** 결과를 저장하지 못했다(DB 오류). 시도 기록도 남지 않아 다음 실행이 다시 시도한다. */
        | 'save_failed';
}

function mailOf(
    headline: string,
    lines: readonly string[]
): Omit<EmailMessage, 'to'> {
    return {
        subject: `[siglens] ${headline}`,
        text: [headline, ...lines].join('\n'),
        html: [headline, ...lines]
            .map(line => `<p>${escapeHtml(line)}</p>`)
            .join(''),
    };
}

/** 알림은 던지지 않는다 — 결과 저장을 막으면 안 된다. */
async function notifySafely(
    deps: IssueExplainerDeps,
    message: Omit<EmailMessage, 'to'>
): Promise<void> {
    try {
        await deps.notify(message);
    } catch (error) {
        console.error(
            '[issue-explainer] alert failed:',
            redactDbErrorForLog(error)
        );
    }
}

/** 저장의 세 갈래: 썼다 / 이미 해설이 있어 쓰지 않았다(경합) / 저장하다 실패했다. 뒤의 둘을 섞으면 DB 장애가 경합으로 보인다. */
type SaveState = 'saved' | 'exists' | 'failed';

async function saveSafely(
    deps: IssueExplainerDeps,
    issue: MarketIssueRecord,
    patch: Parameters<IssueExplainerRepository['saveExplainerResult']>[1]
): Promise<SaveState> {
    try {
        const written = await deps.repository.saveExplainerResult(
            issue.id,
            patch
        );
        return written ? 'saved' : 'exists';
    } catch (error) {
        console.error(
            '[issue-explainer] save failed:',
            redactDbErrorForLog(error)
        );
        return 'failed';
    }
}

/** 저장 실패를 운영자에게 한 번 알리고 항목 결과로 돌려준다(이슈는 한 번의 실행에 {@link ISSUE_EXPLAINER_PER_RUN}건뿐이라 메일도 그만큼이다). */
async function saveFailed(
    deps: IssueExplainerDeps,
    issue: MarketIssueRecord
): Promise<IssueExplainerItemResult> {
    await notifySafely(
        deps,
        mailOf(`${issue.titleKo} 이슈 해설 결과를 저장하지 못했어요`, [
            '데이터베이스 저장에 실패해 시도 기록도 남지 않았어요. 다음 실행에서 다시 시도해요.',
        ])
    );
    return { slug: issue.slug, outcome: 'save_failed' };
}

function issueLine(issue: {
    where: string;
    kind: string;
    excerpt: string;
    reason: string;
}): string {
    return `${issue.kind}/${issue.where}: ${issue.excerpt} (${issue.reason})`;
}

/**
 * 해설이 붙은 이슈 주소를 IndexNow 대기열에 넣는다. 색인 대상 이슈만이다(noindex 페이지를 알리면 검색엔진이 받았다가 색인하지
 * 않을 뿐이다). 브리프 단계(`runIssueBriefs`)와 같은 지연을 쓴다. 던지지 않는다: 해설은 이미 저장됐다.
 */
async function enqueueIssueIndexNowSafely(
    deps: IssueExplainerDeps,
    issue: MarketIssueRecord,
    now: Date
): Promise<void> {
    if (!isIssueIndexable(issue)) return;
    try {
        await deps.enqueueIndexNow(
            [
                {
                    url: `${SITE_URL}${marketIssuePath(issue.slug)}`,
                    notBeforeMs: now.getTime() + MARKET_ISSUE_INDEXNOW_DELAY_MS,
                },
            ],
            now
        );
    } catch (error) {
        console.error(
            '[issue-explainer] indexnow enqueue failed:',
            redactDbErrorForLog(error)
        );
    }
}

/** 이슈 한 건의 해설을 쓰고 저장한다. 근거 문서가 하나도 없으면 시도만 센다(모델은 부르지 않는다). */
async function explainIssue(
    deps: IssueExplainerDeps,
    issue: MarketIssueRecord,
    urls: readonly string[],
    options: IssueExplainerRunOptions
): Promise<IssueExplainerItemResult> {
    const { now } = options;
    const fetched = await Promise.all(urls.map(url => deps.fetchSource(url)));
    const sources: MacroExplainerSource[] = fetched.flatMap((result, index) =>
        result.ok
            ? [
                  {
                      id: `s${index + 1}`,
                      publisher: result.document.publisher,
                      url: result.document.url,
                      title: result.document.title,
                      text: result.document.text,
                  },
              ]
            : []
    );
    if (sources.length === 0) {
        const saved = await saveSafely(deps, issue, {
            explainerAttempt: nextAttempt(issue, 'no_sources', now),
        });
        if (saved === 'failed') return saveFailed(deps, issue);
        return { slug: issue.slug, outcome: 'no_sources' };
    }
    try {
        const result = await deps.runExplainer(
            {
                kind: 'issue',
                topic: { titleKo: issue.titleKo },
                sources,
                // 글의 각도를 고르는 맥락일 뿐이다. 사실은 공식 문서에서만 가져온다(core가 지킨다).
                ...(issue.summaryKo === null
                    ? {}
                    : {
                          relatedIssue: {
                              title: issue.titleKo,
                              summary: issue.summaryKo,
                          },
                      }),
            },
            {
                signal: options.deadlineSignal,
                // 감사도 쓰기·검증과 같은 잘린 본문을 읽는다.
                audit: deps.createAudit(truncateExplainerSources(sources)),
            }
        );
        if (result.status === 'rejected' || result.draft === null) {
            const saved = await saveSafely(deps, issue, {
                explainerAttempt: nextAttempt(issue, 'rejected', now),
            });
            if (saved === 'failed') return saveFailed(deps, issue);
            return { slug: issue.slug, outcome: 'rejected' };
        }
        if (result.status === 'audit_failed') {
            // 감사에 떨어진 글은 화면에 올리지 않는다(생성 가이드의 "공개 주소 없음"과 같은 규칙). 시도 기록만 남긴다.
            const saved = await saveSafely(deps, issue, {
                explainerAttempt: nextAttempt(issue, 'audit_failed', now),
            });
            if (saved === 'failed') return saveFailed(deps, issue);
            await notifySafely(
                deps,
                mailOf(
                    `${issue.titleKo} 이슈 해설이 감사를 통과하지 못했어요`,
                    [
                        '다른 모델의 읽기 감사를 통과하지 못해 이슈 페이지에 싣지 않았어요.',
                        result.audit?.notes ?? '',
                        ...result.reasons.slice(0, 3).map(issueLine),
                    ]
                )
            );
            return { slug: issue.slug, outcome: 'audit_failed' };
        }
        const saved = await saveSafely(deps, issue, {
            explainer: toIssueExplainer(result.draft, sources, result, now),
            explainerAttempt: nextAttempt(issue, 'verified', now),
        });
        if (saved === 'failed') return saveFailed(deps, issue);
        if (saved === 'exists') return { slug: issue.slug, outcome: 'exists' };
        deps.revalidateIssue(issue.slug);
        await enqueueIssueIndexNowSafely(deps, issue, now);
        return { slug: issue.slug, outcome: 'verified' };
    } catch (error) {
        console.error(
            '[issue-explainer] run failed:',
            redactDbErrorForLog(error)
        );
        const saved = await saveSafely(deps, issue, {
            explainerAttempt: nextAttempt(issue, 'error', now),
        });
        if (saved === 'failed') return saveFailed(deps, issue);
        return { slug: issue.slug, outcome: 'error' };
    }
}

/**
 * 이슈 해설의 한 번(하루 1회, 용어 해설 뒤에 같은 크론에서). 제도 변경·통화정책 이슈 중 **공식 발행처가 직접 낸 기사의
 * 주소**가 있는 것에 해설을 쓰고(`kind: 'issue'`), 문장별 검증과 다른 모델의 읽기 감사를 모두 통과하면 이슈 행에 싣는다.
 *
 * 주소가 없는 이슈는 건너뛰고 시도로 세지 않는다(근거를 구할 곳이 없는 것이지 시도가 실패한 것이 아니다). 근거를 받지 못했거나
 * 검증이 거절하면 시도만 센다(이슈당 {@link ISSUE_EXPLAINER_PER_RUN}편씩, 시도 상한은 `ISSUE_EXPLAINER_MAX_ATTEMPTS`).
 * 감사에 떨어진 글은 화면에 오르지 않고 운영자 메일로 알린다.
 */
export async function runIssueExplainers(
    deps: IssueExplainerDeps,
    options: IssueExplainerRunOptions
): Promise<IssueExplainerRunResult> {
    if (options.isDeadlineReached())
        return { status: 'skipped', reason: 'deadline' };
    const candidates =
        // 해설의 공식 근거(연준·BLS 같은 발행처)는 미국 이슈 기준이다. 한국 이슈에는 아직 쓰지 않는다.
        (
            await deps.repository.listNeedingExplainer(
                'us',
                ISSUE_EXPLAINER_TOPICS,
                ISSUE_EXPLAINER_CANDIDATE_LIMIT,
                options.now
            )
        ).filter(issue => isExplainerDue(issue, options.now));

    const results: IssueExplainerItemResult[] = [];
    for (const issue of candidates) {
        if (results.length >= ISSUE_EXPLAINER_PER_RUN) break;
        if (options.isDeadlineReached()) break;
        const urls = pickOfficialSourceUrls(
            await deps.repository.listIssueArticles(issue.id)
        );
        if (urls.length === 0) continue;
        results.push(await explainIssue(deps, issue, urls, options));
    }
    return results.length === 0
        ? { status: 'skipped', reason: 'no_issue' }
        : { status: 'done', results };
}
