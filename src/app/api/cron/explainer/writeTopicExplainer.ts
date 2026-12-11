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
import type { ExistingGuideNames } from '@/entities/macro-explainer/lib/explainerTopicNames';
import type {
    ExplainerOutcome,
    ExplainerTopic,
    GenerationRecord,
} from '@/entities/macro-explainer/model';
import { indexNowNotBeforeMs } from '@/entities/sitemap-entry/lib/indexNowDelays';
import type { IndexNowQueueEntry } from '@/shared/api/indexNowQueue';
import {
    redactDbErrorForLog,
    redactedErrorMessage,
} from '@/shared/db/redactDbErrorForLog';
import { guideEntryPath } from '@/shared/lib/guidePaths';
import { SITE_URL } from '@/shared/lib/seo';
import { seoCopyCheck } from '@/shared/lib/seoCopyCheck';
import { maxSimilarityToRecent } from '@/shared/lib/textSimilarity';

/** 근접 중복을 비교할 직전 생성 해설의 수. */
const EXPLAINER_SIMILARITY_RECENT_LIMIT = 5;

/**
 * 용어 해설 제목 길이(코드포인트). 시장 글의 범위(15~60)는 날짜·수치가 든 문장용이라 "스프레드란?" 같은 용어명에 맞지
 * 않는다. 설명은 시장 글과 같은 40~500이다(`seoDescription`은 150자 안쪽으로 이미 잘려 있다).
 */
const EXPLAINER_TITLE_RANGE = { min: 4, max: 60 } as const;

export interface ExplainerRepository {
    loadExistingNames(): Promise<ExistingGuideNames>;
    /** 주제 키 → 누적 시도 횟수(일괄 생성 스크립트의 검토 파일이 싣는다). */
    loadAttempts(): Promise<Map<string, number>>;
    recordAttempt(
        topicKey: string,
        outcome: ExplainerOutcome,
        reasons: readonly string[],
        now: Date
    ): Promise<void>;
    /** 직전 생성 해설의 본문(최신 먼저). 근접 중복 점검의 재료. */
    listRecentGeneratedBodies(limit: number): Promise<string[]>;
    insertGenerated(input: InsertGeneratedInput): Promise<boolean>;
}

export interface ExplainerDeps {
    readonly repository: ExplainerRepository;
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
}

export interface TopicExplainerOptions {
    readonly now: Date;
    /** 모델 호출 도중에도 이 신호에서 끊는다. */
    readonly signal: AbortSignal;
}

/** 검토용으로 결과에 싣는 글 한 편의 값과 점검 결과. */
export interface TopicExplainerDraftInfo {
    readonly guide: GeneratedGuideInput;
    readonly auditNotes: string;
    readonly seoReasons: readonly string[];
    readonly similarity: number | null;
}

export type TopicExplainerResult =
    | {
          readonly status: 'published';
          readonly topic: string;
          readonly indexable: boolean;
          readonly draft: TopicExplainerDraftInfo;
      }
    | {
          readonly status: 'no_sources';
          readonly topic: string;
          readonly failures: readonly OfficialFetchFailure[];
      }
    | {
          readonly status: 'rejected';
          readonly topic: string;
          readonly reasons: readonly string[];
      }
    | {
          /** 다른 모델의 읽기 감사를 통과하지 못했다. 저장하지 않는다. */
          readonly status: 'audit_failed';
          readonly topic: string;
          readonly draft: TopicExplainerDraftInfo;
      }
    | { readonly status: 'exists'; readonly topic: string }
    | {
          readonly status: 'error';
          readonly topic: string;
          readonly message: string;
      };

/** 생성 해설이 사는 가이드 분류(`GeneratedGuideRepository`가 쓰는 값과 같다). */
const GENERATED_GUIDE_CATEGORY = 'macro';

/**
 * 새 해설 주소를 IndexNow 대기열에 넣는다. 지연은 가이드 항목 페이지의 ISR 주기(`staticPage`)에 맞춘다 — 이 함수가 가이드
 * 캐시 태그를 직접 무효화하므로 한 주기와 여유다(`indexNowNotBeforeMs`). 던지지 않는다: 글은 이미 저장됐고, 대기열은 다음
 * 발행의 부수 작업일 뿐이다.
 */
async function enqueueGuideIndexNowSafely(
    deps: ExplainerStoreDeps,
    url: string,
    now: Date
): Promise<void> {
    const notBeforeMs = indexNowNotBeforeMs(url, now.getTime(), {
        invalidatedByCron: true,
    });
    // Stryker disable next-line ConditionalExpression: 결과가 같음 — 해설 주소는 항상 `/guide/macro/<slug>`라 `indexNowNotBeforeMs`가 `null`을 주지 않는다(타입 좁히기용 분기다)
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
async function recentBodiesSafely(deps: ExplainerStoreDeps): Promise<string[]> {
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
    deps: ExplainerStoreDeps,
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

/** 저장 경로(`storeExplainerArticle`)가 쓰는 의존성. 모델·근거 받기는 필요 없다. */
export type ExplainerStoreDeps = Pick<
    ExplainerDeps,
    'repository' | 'revalidate' | 'enqueueIndexNow'
>;

/** 저장할 글 한 편: 초안과 근거, 모델이 남긴 기록(감사 이전의 값), 감사 통과 여부. */
export interface ExplainerArticle {
    readonly draft: MacroExplainerDraft;
    readonly sources: readonly MacroExplainerSource[];
    /** `seo`를 뺀 기록. SEO 자가 점검 결과는 이 함수가 붙인다. */
    readonly record: GenerationRecord;
    /** 감사까지 통과했는가. 아니면 저장하지 않고 `audit_failed`로 돌려준다. */
    readonly verified: boolean;
    readonly auditNotes: string;
}

/**
 * 검증을 마친 글 한 편을 가이드 값으로 만들어 저장한다: 가이드 값 만들기 → SEO 자가 점검 → (감사를 통과했으면) 저장·
 * 무효화·IndexNow 대기열. `writeTopicExplainer`(모델이 쓴 글)와 일회성 수동 저장(`scripts/explainer/storeDrafts.ts`)이
 * 같은 길을 쓰도록 한 곳에 둔다. 저장 실패는 던진다(호출자가 `error`로 바꾼다).
 */
export async function storeExplainerArticle(
    deps: ExplainerStoreDeps,
    topic: ExplainerTopic,
    article: ExplainerArticle,
    now: Date
): Promise<TopicExplainerResult> {
    const draftGuide = buildGeneratedGuide(
        topic,
        article.draft,
        article.sources,
        article.record
    );
    // SEO 자가 점검: 제목·설명 길이와 직전 생성 해설과의 근접 중복. 걸리면 감사를 통과한 글은 공개하되
    // 색인하지 않는다(`noindex`, sitemap 제외 — 읽기 경로가 `generation.seo`를 본다).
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
            ...article.record,
            seo: { reasons: seo.reasons, similarity: seo.similarity },
        },
    };
    const info: TopicExplainerDraftInfo = {
        guide,
        auditNotes: article.auditNotes,
        seoReasons: seo.reasons,
        similarity: seo.similarity,
    };
    if (!article.verified) {
        await recordAttemptSafely(
            deps,
            topic,
            'audit_failed',
            [article.auditNotes || '감사를 통과하지 못했어요.'],
            now
        );
        return { status: 'audit_failed', topic: topic.key, draft: info };
    }

    const written = await deps.repository.insertGenerated({
        guide,
        auditPassedAt: now,
        now,
    });
    if (!written) return { status: 'exists', topic: topic.key };
    await recordAttemptSafely(deps, topic, 'verified', [], now);
    deps.revalidate();
    if (seo.indexable)
        await enqueueGuideIndexNowSafely(
            deps,
            `${SITE_URL}${guideEntryPath(GENERATED_GUIDE_CATEGORY, guide.slug)}`,
            now
        );
    return {
        status: 'published',
        topic: topic.key,
        indexable: seo.indexable,
        draft: info,
    };
}

/**
 * 용어 해설 한 편을 만들어 저장한다(한 주제, 한 번의 시도). 일괄 생성 스크립트(`scripts/explainer/generateAll.ts`)가
 * 주제마다 부른다. 주기 크론은 이 함수를 쓰지 않는다(크론은 이슈 해설만 만든다).
 *
 * 순서: 공식 근거 받기 → `runMacroExplainer`(쓰기 + 같은 모델의 문장별 검증 + 다른 모델의 읽기 감사) → 가이드 값 만들기 →
 * SEO 자가 점검 → 저장. 근거가 하나도 없거나 검증이 거절하면 아무것도 저장하지 않고 시도만 센다. **감사를 통과한 글만
 * 저장한다**(통과하지 못한 글은 공개 주소가 없는 행으로 남기지 않는다. 다음 시도가 같은 slug로 다시 쓸 수 있어야 한다).
 * SEO 점검에 걸린 글은 공개하되 색인하지 않는다(`noindex`, sitemap 제외).
 *
 * 던지지 않는다: 모델 호출이나 저장이 실패하면 `error`로 돌려주고 시도를 센다.
 */
export async function writeTopicExplainer(
    deps: ExplainerDeps,
    topic: ExplainerTopic,
    options: TopicExplainerOptions
): Promise<TopicExplainerResult> {
    const { now } = options;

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
                signal: options.signal,
                // 감사도 쓰기·검증과 같은 잘린 본문을 읽는다(core가 자른 문서 위의 문장은 근거 없음으로 판정하므로, 감사만
                // 전문을 읽으면 둘이 다른 글을 평가한다).
                audit: deps.createAudit(truncateExplainerSources(sources)),
            }
        );
        if (result.status === 'rejected' || result.draft === null) {
            const reasons = result.reasons.map(issueLine);
            await recordAttemptSafely(deps, topic, 'rejected', reasons, now);
            return { status: 'rejected', topic: topic.key, reasons };
        }

        return await storeExplainerArticle(
            deps,
            topic,
            {
                draft: result.draft,
                sources,
                record: toGenerationRecord(result, sources, deps.auditModel),
                verified: result.status === 'verified',
                auditNotes: result.audit?.notes ?? '',
            },
            now
        );
    } catch (error) {
        console.error('[explainer] run failed:', redactDbErrorForLog(error));
        await recordAttemptSafely(
            deps,
            topic,
            'error',
            ['모델 호출이나 저장이 실패했어요.'],
            now
        );
        return {
            status: 'error',
            topic: topic.key,
            message: redactedErrorMessage(error),
        };
    }
}
