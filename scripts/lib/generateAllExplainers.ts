/**
 * 거시 용어 해설 일괄 생성의 순수 오케스트레이션(`scripts/explainer/generateAll.ts`가 부른다).
 *
 * 주제 목록(`EXPLAINER_TOPICS`)에서 아직 저장되지 않은 주제마다 해설 한 편을 만든다. 한 편은 `writeTopicExplainer`
 * (근거 받기 → 코어 쓰기·검증 → 다른 모델의 읽기 감사 → 저장)이고, 이 함수는 그걸 주제마다 최대 `BATCH_MAX_ATTEMPTS`번
 * 다시 시도하며 결과를 모은다. 주제는 차례로 돈다(모델 호출이 겹쳐 서로 느려지지 않게, 공식 발행처에 동시 요청을 몰지
 * 않게). 의존성(저장소·모델·시계)은 인자로 받아 테스트가 대신한다.
 */
import type {
    TopicExplainerOptions,
    TopicExplainerResult,
} from '@/app/api/cron/explainer/writeTopicExplainer';
import {
    isCoveredByExistingGuide,
    type ExistingGuideNames,
} from '@/entities/macro-explainer/lib/explainerTopicNames';
import type { ExplainerTopic } from '@/entities/macro-explainer/model';

/** 주제 하나를 이만큼 시도하고도 못 냈으면 포기하고 이유를 보고한다. */
const BATCH_MAX_ATTEMPTS = 3;

/**
 * 주제가 이만큼 연달아 끝내 실패하면 실행을 멈춘다. 키 누락·네트워크 장애처럼 모든 주제를 똑같이 막는 원인에서 남은 주제의
 * 모델 비용을 계속 쓰지 않으려는 것이다. 중간에 하나라도 발행하면 세기를 처음부터 다시 한다.
 */
const BATCH_ABORT_AFTER_FAILED_TOPICS = 3;

export interface BatchDeps {
    loadExistingNames(): Promise<ExistingGuideNames>;
    write(
        topic: ExplainerTopic,
        options: TopicExplainerOptions
    ): Promise<TopicExplainerResult>;
    now(): Date;
    /** 시도 한 번의 상한 신호(모델 호출 도중에도 끊는다). */
    attemptSignal(): AbortSignal;
    log(line: string): void;
}

export interface BatchRun {
    readonly outcomes: TopicBatchOutcome[];
    /** 연달아 실패해 남은 주제를 건너뛰고 멈췄다. */
    readonly aborted: boolean;
    /** 멈추는 바람에 시도하지 못한 주제의 키. */
    readonly notRun: readonly string[];
}

export type TopicBatchStatus = 'published' | 'failed' | 'already_stored';

export interface TopicBatchOutcome {
    readonly topic: ExplainerTopic;
    readonly status: TopicBatchStatus;
    /** 이 주제에 쓴 시도 횟수(이미 저장돼 건너뛰었으면 0). */
    readonly attempts: number;
    /** 시도마다의 결과(순서대로). 검토 파일이 실패한 시도의 글도 싣는다. */
    readonly results: readonly TopicExplainerResult[];
}

/** 시도 한 번의 결과를 한 줄로(로그·보고용). */
export function describeResult(result: TopicExplainerResult): string {
    switch (result.status) {
        case 'published':
            return `published${result.indexable ? '' : ' (noindex: ' + result.draft.seoReasons.join(',') + ')'}`;
        case 'no_sources':
            return `no_sources (${result.failures.join(',')})`;
        case 'rejected':
            return `rejected (${result.reasons.slice(0, 2).join(' | ')})`;
        case 'audit_failed':
            return `audit_failed (${result.draft.auditNotes.slice(0, 160)})`;
        case 'exists':
            return 'exists';
        case 'error':
            return `error (${result.message.slice(0, 160)})`;
    }
}

/**
 * 저장되지 않은 주제를 모두 만든다. 이미 저장된 주제(slug 또는 제목·별칭이 가이드에 있음)는 건너뛴다. `only`가 있으면
 * 그 키의 주제만 본다. 던지지 않는다: 주제 하나가 끝내 안 돼도 나머지는 계속한다.
 */
export async function generateAllExplainers(
    topics: readonly ExplainerTopic[],
    deps: BatchDeps,
    only?: ReadonlySet<string>
): Promise<BatchRun> {
    const targets = topics.filter(
        topic => only === undefined || only.has(topic.key)
    );
    const outcomes: TopicBatchOutcome[] = [];
    let failedInRow = 0;
    for (const [index, topic] of targets.entries()) {
        if (failedInRow >= BATCH_ABORT_AFTER_FAILED_TOPICS) {
            const notRun = targets.slice(index).map(item => item.key);
            deps.log(
                `aborted after ${failedInRow} topics failed in a row; not run: ${notRun.join(', ')}`
            );
            return { outcomes, aborted: true, notRun };
        }
        const existing = await deps.loadExistingNames();
        if (isCoveredByExistingGuide(topic, existing)) {
            deps.log(`[${topic.key}] already stored, skipped`);
            outcomes.push({
                topic,
                status: 'already_stored',
                attempts: 0,
                results: [],
            });
            continue;
        }
        const results: TopicExplainerResult[] = [];
        let status: TopicBatchStatus = 'failed';
        for (let attempt = 1; attempt <= BATCH_MAX_ATTEMPTS; attempt += 1) {
            const result = await deps.write(topic, {
                now: deps.now(),
                signal: deps.attemptSignal(),
            });
            results.push(result);
            deps.log(
                `[${topic.key}] attempt ${attempt}/${BATCH_MAX_ATTEMPTS}: ${describeResult(result)}`
            );
            if (result.status === 'published') {
                status = 'published';
                break;
            }
            // 다른 곳(동시에 돈 실행)이 먼저 저장했다. 같은 글을 다시 쓸 이유가 없다.
            if (result.status === 'exists') {
                status = 'already_stored';
                break;
            }
        }
        outcomes.push({ topic, status, attempts: results.length, results });
        failedInRow = status === 'failed' ? failedInRow + 1 : 0;
    }
    return { outcomes, aborted: false, notRun: [] };
}

export interface BatchPlanLine {
    readonly topic: ExplainerTopic;
    readonly action: 'write' | 'skip_stored';
}

/** 모델을 부르지 않고 무엇을 쓰고 무엇을 건너뛸지만 계산한다(`--dry-run`). */
export async function planBatch(
    topics: readonly ExplainerTopic[],
    loadExistingNames: () => Promise<ExistingGuideNames>,
    only?: ReadonlySet<string>
): Promise<BatchPlanLine[]> {
    const existing = await loadExistingNames();
    return topics
        .filter(topic => only === undefined || only.has(topic.key))
        .map(topic => ({
            topic,
            action: isCoveredByExistingGuide(topic, existing)
                ? 'skip_stored'
                : 'write',
        }));
}
