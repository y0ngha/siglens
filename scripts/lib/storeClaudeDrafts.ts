/**
 * Claude가 쓴 초안 저장의 순수 오케스트레이션(`scripts/explainer/storeDrafts.ts`가 부른다). 주제마다: 초안·덤프 파일 읽기 →
 * 코어 결정적 점검 → 막는 이슈가 없으면 `storeExplainerArticle`(일괄 생성과 같은 저장 경로·SEO 자가 점검). 던지지 않는다.
 */
import type {
    ExplainerArticle,
    TopicExplainerResult,
} from '@/app/api/cron/explainer/writeTopicExplainer';
import { isCoveredByExistingGuide } from '@/entities/macro-explainer/lib/explainerTopicNames';
import type { ExistingGuideNames } from '@/entities/macro-explainer/lib/explainerTopicNames';
import type { ExplainerTopic } from '@/entities/macro-explainer/model';
import {
    buildClaudeArticle,
    checkClaudeDraft,
    type DraftCheck,
    describeIssue,
    parseDraftJson,
    type DumpedInput,
} from './claudeBatch';
import type { TopicBatchOutcome } from './generateAllExplainers';

export type StoreDraftStatus =
    | 'stored'
    | 'would_store'
    | 'already_stored'
    | 'no_draft'
    | 'no_input'
    | 'bad_draft'
    | 'blocked'
    | 'not_stored';

export interface StoreDraftLine {
    readonly topic: ExplainerTopic;
    readonly status: StoreDraftStatus;
    readonly detail: string;
}

export interface StoreDraftsDeps {
    /** 파일 내용을 문자열로. 없으면 `null`. */
    readDraft(key: string): string | null;
    readInput(key: string): DumpedInput | null;
    loadExistingNames(): Promise<ExistingGuideNames>;
    store(
        topic: ExplainerTopic,
        article: ExplainerArticle,
        now: Date
    ): Promise<TopicExplainerResult>;
    now(): Date;
}

export interface StoreDraftsResult {
    readonly lines: readonly StoreDraftLine[];
    /** 새로 저장된(`--dry-run`이면 비어 있다) 주제. 원격 뒤 단계가 이 결과를 쓴다. */
    readonly outcomes: readonly TopicBatchOutcome[];
}

/** 초안 글을 읽어 점검한다. 모양이 깨졌으면 이유 문자열을 돌려준다. */
function checkDraftText(
    text: string,
    dumped: DumpedInput
): DraftCheck | string {
    try {
        return checkClaudeDraft(parseDraftJson(text), dumped.input);
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

export async function storeClaudeDrafts(
    topics: readonly ExplainerTopic[],
    deps: StoreDraftsDeps,
    options: { readonly dryRun: boolean }
): Promise<StoreDraftsResult> {
    const lines: StoreDraftLine[] = [];
    const outcomes: TopicBatchOutcome[] = [];
    const existing = await deps.loadExistingNames();
    const push = (
        topic: ExplainerTopic,
        status: StoreDraftStatus,
        detail = ''
    ) => lines.push({ topic, status, detail });
    for (const topic of topics) {
        const draftText = deps.readDraft(topic.key);
        if (draftText === null) {
            push(topic, 'no_draft');
            continue;
        }
        const dumped = deps.readInput(topic.key);
        if (dumped === null) {
            push(topic, 'no_input');
            continue;
        }
        if (isCoveredByExistingGuide(topic, existing)) {
            push(topic, 'already_stored');
            continue;
        }
        const checked = checkDraftText(draftText, dumped);
        if (typeof checked === 'string') {
            push(topic, 'bad_draft', checked);
            continue;
        }
        if (!checked.ok) {
            push(
                topic,
                'blocked',
                checked.blocking.map(describeIssue).join(' | ')
            );
            continue;
        }
        if (options.dryRun) {
            push(topic, 'would_store', `${checked.soft.length} soft issues`);
            continue;
        }
        const result = await deps
            .store(topic, buildClaudeArticle(checked, dumped.input), deps.now())
            .catch((error: unknown): TopicExplainerResult => ({
                status: 'error',
                topic: topic.key,
                message: error instanceof Error ? error.message : String(error),
            }));
        if (result.status === 'published') {
            push(
                topic,
                'stored',
                result.indexable
                    ? 'indexable'
                    : `noindex: ${result.draft.seoReasons.join(',')}`
            );
            outcomes.push({
                topic,
                status: 'published',
                attempts: 1,
                results: [result],
            });
        } else if (result.status === 'exists') push(topic, 'already_stored');
        else
            push(
                topic,
                'not_stored',
                result.status === 'error' ? result.message : result.status
            );
    }
    return { lines, outcomes };
}
