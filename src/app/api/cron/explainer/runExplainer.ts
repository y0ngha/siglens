import {
    truncateExplainerSources,
    type MacroExplainerAuditResult,
    type MacroExplainerDraft,
    type MacroExplainerInput,
    type MacroExplainerSource,
    type RunMacroExplainerOptions,
    type RunMacroExplainerResult,
} from '@y0ngha/siglens-core';
import type {
    OfficialFetchFailure,
    OfficialFetchResult,
} from '@/entities/macro-explainer/api/fetchOfficialSource';
import type { InsertGeneratedInput } from '@/entities/macro-explainer/api/generatedGuideRepository';
import {
    buildGeneratedGuide,
    type GeneratedGuideInput,
} from '@/entities/macro-explainer/lib/buildGeneratedGuide';
import {
    demandedTopicKeys,
    MAX_ATTEMPTS_PER_TOPIC,
    selectExplainerTopic,
    type ExistingGuideNames,
    type TopicDemand,
} from '@/entities/macro-explainer/lib/selectExplainerTopic';
import type {
    ExplainerOutcome,
    ExplainerTopic,
    GenerationRecord,
} from '@/entities/macro-explainer/model';
import { seoReasonLabel } from '@/entities/market-article/templates/operator-mail/seoReasonLabels';
import { indexNowNotBeforeMs } from '@/entities/sitemap-entry/lib/indexNowDelays';
import type { IndexNowQueueEntry } from '@/shared/api/indexNowQueue';
import { MS_PER_DAY } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { EmailMessage } from '@/shared/email/types';
import { escapeHtml } from '@/shared/lib/escapeHtml';
import { guideEntryPath } from '@/shared/lib/guidePaths';
import { SITE_URL } from '@/shared/lib/seo';
import { seoCopyCheck } from '@/shared/lib/seoCopyCheck';
import { maxSimilarityToRecent } from '@/shared/lib/textSimilarity';

/** 근접 중복을 비교할 직전 생성 해설의 수. */
export const EXPLAINER_SIMILARITY_RECENT_LIMIT = 5;

/**
 * 용어 해설 제목 길이(코드포인트). 시장 글의 범위(15~60)는 날짜·수치가 든 문장용이라 "스프레드란?" 같은 용어명에 맞지
 * 않는다. 설명은 시장 글과 같은 40~500이다(`seoDescription`은 150자 안쪽으로 이미 잘려 있다).
 */
export const EXPLAINER_TITLE_RANGE = { min: 4, max: 60 } as const;

/** 용어 해설은 이 기간(롤링 7일)에 한 편까지다(주 1편 상한). */
export const EXPLAINER_WINDOW_MS = 7 * MS_PER_DAY;

export interface ExplainerRepository {
    loadExistingNames(): Promise<ExistingGuideNames>;
    loadAttempts(): Promise<Map<string, number>>;
    recordAttempt(
        topicKey: string,
        outcome: ExplainerOutcome,
        reasons: readonly string[],
        now: Date
    ): Promise<void>;
    countGeneratedSince(since: Date): Promise<number>;
    /** 직전 생성 해설의 본문(최신 먼저). 근접 중복 점검의 재료. */
    listRecentGeneratedBodies(limit: number): Promise<string[]>;
    insertGenerated(input: InsertGeneratedInput): Promise<boolean>;
}

export interface ExplainerDeps {
    readonly repository: ExplainerRepository;
    readonly topics: readonly ExplainerTopic[];
    /** 다가오는 경제 캘린더의 지표 이름(기본형). */
    loadCalendarBases(now: Date): Promise<readonly string[]>;
    /** 가이드 검색에서 최근 30일에 못 찾은 질의가 가리킨 주제 키와 횟수(`get_guide`가 기록한 것, 질의 글자는 없다). */
    loadTopicDemand(now: Date): Promise<readonly TopicDemand[]>;
    fetchSource(url: string): Promise<OfficialFetchResult>;
    /** 코어 `runMacroExplainer`. 테스트가 대신한다. */
    runExplainer(
        input: MacroExplainerInput,
        options: RunMacroExplainerOptions
    ): Promise<RunMacroExplainerResult>;
    /** 다른 모델의 읽기 감사 훅. 감사 모델이 없으면 늘 실패로 답한다(fail closed). */
    createAudit(
        sources: readonly MacroExplainerSource[]
    ): (draft: MacroExplainerDraft) => Promise<MacroExplainerAuditResult>;
    /** 감사에 쓰는 모델 이름. 설정이 없어 감사를 못 돌리면 `null`. */
    readonly auditModel: string | null;
    /** 가이드 캐시 태그 무효화. */
    revalidate(): void;
    /** IndexNow 대기열에 넣는다(운영 호스트가 아니면 0). */
    enqueueIndexNow(
        entries: readonly IndexNowQueueEntry[],
        now: Date
    ): Promise<number>;
    notify(message: Omit<EmailMessage, 'to'>): Promise<boolean>;
}

export interface ExplainerRunOptions {
    readonly now: Date;
    readonly isDeadlineReached: () => boolean;
    /** 모델 호출 도중에도 데드라인에서 끊는다. */
    readonly deadlineSignal: AbortSignal;
}

export type ExplainerRunResult =
    | { readonly status: 'skipped'; readonly reason: SkipReason }
    | {
          readonly status: 'no_sources';
          readonly topic: string;
          readonly failures: readonly OfficialFetchFailure[];
      }
    | {
          readonly status: 'published';
          readonly topic: string;
          readonly indexable: boolean;
      }
    | { readonly status: 'rejected'; readonly topic: string }
    | { readonly status: 'exists'; readonly topic: string }
    | { readonly status: 'error'; readonly topic: string };

export type SkipReason = 'deadline' | 'weekly_limit' | 'no_topic';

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

/** 알림은 던지지 않는다 — 글 저장과 시도 기록을 막으면 안 된다. */
async function notifySafely(
    deps: ExplainerDeps,
    message: Omit<EmailMessage, 'to'>
): Promise<void> {
    try {
        const sent = await deps.notify(message);
        console.log(`[explainer] alert ${sent ? 'sent' : 'not sent'}`);
    } catch (error) {
        console.error('[explainer] alert failed:', redactDbErrorForLog(error));
    }
}

/** 생성 해설이 사는 가이드 분류(`GeneratedGuideRepository`가 쓰는 값과 같다). */
const GENERATED_GUIDE_CATEGORY = 'macro';

/**
 * 새 해설 주소를 IndexNow 대기열에 넣는다. 지연은 가이드 항목 페이지의 ISR 주기(`staticPage`)에 맞춘다 — 이 크론이 가이드
 * 캐시 태그를 직접 무효화하므로 한 주기와 여유다(`indexNowNotBeforeMs`). 던지지 않는다: 글은 이미 저장됐고, 대기열은 다음
 * 발행의 부수 작업일 뿐이다.
 */
async function enqueueGuideIndexNowSafely(
    deps: ExplainerDeps,
    url: string,
    now: Date
): Promise<void> {
    const notBeforeMs = indexNowNotBeforeMs(url, now.getTime(), {
        invalidatedByCron: true,
    });
    if (notBeforeMs === null) return;
    try {
        await deps.enqueueIndexNow([{ url, notBeforeMs }], now);
    } catch (error) {
        console.error(
            '[explainer] indexnow enqueue failed:',
            redactDbErrorForLog(error)
        );
    }
}

function issueLine(issue: {
    where: string;
    kind: string;
    excerpt: string;
    reason: string;
}): string {
    return `${issue.kind}/${issue.where}: ${issue.excerpt} (${issue.reason})`;
}

function toGenerationRecord(
    result: RunMacroExplainerResult,
    sources: readonly MacroExplainerSource[],
    auditModel: string | null
): GenerationRecord {
    return {
        model: result.model,
        promptVersions: {
            write: result.promptVersions.write,
            verify: result.promptVersions.verify,
        },
        sources: sources.map(source => ({
            id: source.id,
            publisher: source.publisher,
            url: source.url,
            title: source.title,
        })),
        truncatedSourceIds: [...result.truncatedSourceIds],
        audit:
            result.audit === null
                ? null
                : {
                      model: auditModel,
                      ok: result.audit.ok,
                      notes: result.audit.notes.slice(0, 500),
                  },
        softIssues: result.softIssues.map(issueLine),
    };
}

/** 직전 해설 본문. 읽기 실패는 비교 없이 넘어간다 — 점검의 재료가 없다고 감사까지 통과한 글을 버리지 않는다. */
async function recentBodiesSafely(deps: ExplainerDeps): Promise<string[]> {
    try {
        return await deps.repository.listRecentGeneratedBodies(
            EXPLAINER_SIMILARITY_RECENT_LIMIT
        );
    } catch (error) {
        console.error(
            '[explainer] recent bodies failed:',
            redactDbErrorForLog(error)
        );
        return [];
    }
}

async function recordAttemptSafely(
    deps: ExplainerDeps,
    topic: ExplainerTopic,
    outcome: ExplainerOutcome,
    reasons: readonly string[],
    now: Date
): Promise<void> {
    try {
        await deps.repository.recordAttempt(topic.key, outcome, reasons, now);
    } catch (error) {
        console.error(
            '[explainer] attempt record failed:',
            redactDbErrorForLog(error)
        );
    }
}

/**
 * 용어 해설 크론의 한 번(하루 1회). 주 1편 한도 안에서 대기열 맨 앞 주제 하나를 근거 문서로 쓰고 검증한다.
 *
 * 주제 후보는 다가오는 캘린더의 지표와, 가이드 검색에서 최근 30일에 3번 이상 못 찾은 용어 중 공식 근거가 있는 주제다.
 *
 * 순서: 한도 확인 → 주제 고르기 → 공식 근거 받기 → `runMacroExplainer`(쓰기 + 같은 모델의 문장별 검증 + 다른 모델의
 * 읽기 감사) → 저장. 근거가 하나도 없거나 검증이 거절하면 아무것도 발행하지 않고 시도만 센다(다음 날 다시).
 * 감사를 통과한 글만 색인 대상이다. 감사가 실패하거나 감사 모델이 없으면 행만 저장하고(공개 주소 없음, 404) 운영자 메일로 제목과 사유를 알린다.
 * 한 주제가 시도 상한(`MAX_ATTEMPTS_PER_TOPIC`)에 닿으면 알리고 대기열에서 빠진다.
 *
 * 이슈 해설(주요 이슈 한 건을 공식 문서로 푸는 글)은 만들지 않는다: 이슈 행에는 발행처 이름만 있고 공식 문서 주소가
 * 없어 근거를 받아 올 곳이 없다. 이슈에 공식 출처 주소가 실리면 같은 파이프라인에 `kind: 'issue'`로 얹는다.
 */
export async function runExplainer(
    deps: ExplainerDeps,
    options: ExplainerRunOptions
): Promise<ExplainerRunResult> {
    const { now } = options;
    if (options.isDeadlineReached())
        return { status: 'skipped', reason: 'deadline' };

    const since = new Date(now.getTime() - EXPLAINER_WINDOW_MS);
    if ((await deps.repository.countGeneratedSince(since)) > 0)
        return { status: 'skipped', reason: 'weekly_limit' };

    const [existing, attempts, calendarBases, topicDemand] = await Promise.all([
        deps.repository.loadExistingNames(),
        deps.repository.loadAttempts(),
        deps.loadCalendarBases(now),
        // 실패어를 못 읽어도 캘린더 경로는 그대로 돈다 — 수요 신호는 덧붙는 후보일 뿐이다.
        deps.loadTopicDemand(now).catch((error: unknown) => {
            console.error(
                '[explainer] topic demand read failed:',
                redactDbErrorForLog(error)
            );
            return [] as readonly TopicDemand[];
        }),
    ]);
    const topic = selectExplainerTopic({
        topics: deps.topics,
        calendarBases,
        existing,
        attempts,
        demandedKeys: demandedTopicKeys(topicDemand),
    });
    if (topic === null) return { status: 'skipped', reason: 'no_topic' };

    const previousAttempts = attempts.get(topic.key) ?? 0;
    const giveUp = previousAttempts + 1 >= MAX_ATTEMPTS_PER_TOPIC;
    const giveUpLine = giveUp
        ? `이 주제는 ${MAX_ATTEMPTS_PER_TOPIC}번째 시도라 대기열에서 빠져요.`
        : '다음 날 다시 시도해요.';

    const fetched = await Promise.all(
        topic.sources.map(url => deps.fetchSource(url))
    );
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
        const failures = fetched.flatMap(result =>
            result.ok ? [] : [result.reason]
        );
        await recordAttemptSafely(
            deps,
            topic,
            'no_sources',
            failures.map(reason => `근거 문서를 받지 못했어요: ${reason}`),
            now
        );
        if (giveUp)
            await notifySafely(
                deps,
                mailOf(`${topic.titleKo} 해설: 근거 문서를 받지 못했어요`, [
                    `주소 ${topic.sources.length}개가 모두 실패했어요: ${failures.join(', ')}`,
                    giveUpLine,
                ])
            );
        return { status: 'no_sources', topic: topic.key, failures };
    }

    try {
        const result = await deps.runExplainer(
            {
                kind: 'term',
                topic: { titleKo: topic.titleKo, slug: topic.slug },
                sources,
            },
            {
                signal: options.deadlineSignal,
                // 감사도 쓰기·검증과 같은 잘린 본문을 읽는다(core가 자른 문서 위의 문장은 근거 없음으로 판정하므로, 감사만
                // 전문을 읽으면 둘이 다른 글을 평가한다).
                audit: deps.createAudit(truncateExplainerSources(sources)),
            }
        );
        if (result.status === 'rejected' || result.draft === null) {
            const reasons = result.reasons.map(issueLine);
            await recordAttemptSafely(deps, topic, 'rejected', reasons, now);
            if (giveUp)
                await notifySafely(
                    deps,
                    mailOf(`${topic.titleKo} 해설을 발행하지 못했어요`, [
                        ...reasons.slice(0, 3),
                        giveUpLine,
                    ])
                );
            return { status: 'rejected', topic: topic.key };
        }

        const baseRecord = toGenerationRecord(result, sources, deps.auditModel);
        const draftGuide = buildGeneratedGuide(
            topic,
            result.draft,
            sources,
            baseRecord
        );
        // SEO 자가 점검(spec §14-5): 제목·설명 길이와 직전 생성 해설과의 근접 중복. 걸리면 감사를 통과한 글은 공개하되
        // 색인하지 않는다(`noindex`, sitemap 제외 — 읽기 경로가 `generation.seo`를 본다). 공개를 막는 것은 감사 실패뿐이다.
        const seo = seoCopyCheck({
            title: draftGuide.seoTitle,
            description: draftGuide.seoDescription,
            similarity: maxSimilarityToRecent(
                draftGuide.bodyMd,
                await recentBodiesSafely(deps)
            ),
            ranges: { title: EXPLAINER_TITLE_RANGE },
        });
        const guide: GeneratedGuideInput = {
            ...draftGuide,
            generation: {
                ...baseRecord,
                seo: { reasons: seo.reasons, similarity: seo.similarity },
            },
        };
        const auditPassed = result.status === 'verified';
        const passed = auditPassed;
        const written = await deps.repository.insertGenerated({
            guide,
            auditPassedAt: passed ? now : null,
            now,
        });
        if (!written) return { status: 'exists', topic: topic.key };
        const seoLine = `SEO 점검: ${seo.reasons.map(seoReasonLabel).join(', ')} (직전 해설과의 유사도 ${seo.similarity === null ? '비교할 글 없음' : `${Math.round(seo.similarity * 100)}%`})`;
        await recordAttemptSafely(
            deps,
            topic,
            passed ? 'verified' : 'audit_failed',
            passed ? [] : [result.audit?.notes ?? '감사를 통과하지 못했어요.'],
            now
        );
        // 감사를 통과하지 못한 글만 공개 주소가 없다(404). SEO 점검에 걸린 글은 공개하되 noindex이고 sitemap에 없다.
        // 어느 쪽이든 운영자에게는 제목과 사유를 알린다.
        if (passed) deps.revalidate();
        if (passed && seo.indexable)
            await enqueueGuideIndexNowSafely(
                deps,
                `${SITE_URL}${guideEntryPath(GENERATED_GUIDE_CATEGORY, guide.slug)}`,
                now
            );
        if (!auditPassed)
            await notifySafely(
                deps,
                mailOf(`${topic.titleKo} 해설이 감사를 통과하지 못했어요`, [
                    '다른 모델의 읽기 감사를 통과하지 못해 공개하지 않았어요(주소가 없어요).',
                    result.audit?.notes ?? '',
                    '같은 주제는 다시 만들지 않으니, 필요하면 해당 행을 정리해 주세요.',
                ])
            );
        else if (!seo.indexable)
            await notifySafely(
                deps,
                mailOf(
                    `${topic.titleKo} 해설이 검색 점검을 통과하지 못했어요`,
                    [
                        '읽기 감사는 통과해 공개했지만, 제목·설명 길이나 직전 해설과의 중복 점검에 걸려 검색에는 noindex로 두고 사이트맵에서 뺐어요.',
                        seoLine,
                        '필요하면 글을 고치거나 해당 행을 정리해 주세요.',
                    ]
                )
            );
        return {
            status: 'published',
            topic: topic.key,
            indexable: passed && seo.indexable,
        };
    } catch (error) {
        console.error('[explainer] run failed:', redactDbErrorForLog(error));
        await recordAttemptSafely(
            deps,
            topic,
            'error',
            ['모델 호출이나 저장이 실패했어요.'],
            now
        );
        if (giveUp)
            await notifySafely(
                deps,
                mailOf(`${topic.titleKo} 해설을 만들다 실패했어요`, [
                    '로그에서 [explainer]를 찾아 보세요.',
                    giveUpLine,
                ])
            );
        return { status: 'error', topic: topic.key };
    }
}
