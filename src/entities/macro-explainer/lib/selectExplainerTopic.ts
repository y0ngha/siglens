import type { ExplainerTopic } from '../model';

/** 같은 주제를 이만큼 시도하고도 못 냈으면 대기열에서 뺀다(운영자가 원인을 보기 전까지 같은 비용을 반복하지 않는다). */
export const MAX_ATTEMPTS_PER_TOPIC = 3;

/** 이름 비교용 정규화: 소문자, 공백·괄호·가운뎃점·하이픈 제거. */
export function normalizeExplainerName(value: string): string {
    return value.toLowerCase().replace(/[\s()·\-_/]+/g, '');
}

export interface ExistingGuideNames {
    readonly slugs: ReadonlySet<string>;
    /** 정규화한 제목·별칭. */
    readonly names: ReadonlySet<string>;
}

export interface TopicQueueInput {
    readonly topics: readonly ExplainerTopic[];
    /** 다가오는 경제 캘린더의 지표 이름(기본형). */
    readonly calendarBases: readonly string[];
    readonly existing: ExistingGuideNames;
    /** 주제 키 → 지금까지 시도 횟수. */
    readonly attempts: ReadonlyMap<string, number>;
}

/** 이미 가이드에 있는 글과 겹치는가: slug가 같거나 제목·별칭이 같다. */
export function isCoveredByExistingGuide(
    topic: ExplainerTopic,
    existing: ExistingGuideNames
): boolean {
    return (
        existing.slugs.has(topic.slug) ||
        [topic.titleKo, ...topic.aliases].some(name =>
            existing.names.has(normalizeExplainerName(name))
        )
    );
}

/**
 * 용어 해설 대기열 — 앞이 먼저다. 결정적이다(같은 입력이면 같은 순서): 목록 순서를 따른다.
 *
 * 주제는 다가오는 캘린더에서 이름이 보이는 것만 오른다(곧 사람들이 찾아볼 용어). 이미 있는 글과 겹치거나
 * 시도가 상한에 닿은 주제는 뺀다.
 *
 * 주제 후보로 삼을 만한 다른 두 출처는 지금 읽을 수 있는 데이터가 없어 쓰지 않는다: 가이드 검색 실패어(`get_guide`는
 * 못 찾은 질의를 기록하지 않는다), SiglensAI 질문의 반복 주제(저장된 대화에 주제 분류가 없다).
 */
export function buildTopicQueue(input: TopicQueueInput): ExplainerTopic[] {
    return input.topics.filter(
        topic =>
            input.calendarBases.some(base =>
                topic.calendarPattern.test(base)
            ) &&
            !isCoveredByExistingGuide(topic, input.existing) &&
            (input.attempts.get(topic.key) ?? 0) < MAX_ATTEMPTS_PER_TOPIC
    );
}

/** 대기열의 맨 앞 주제. 없으면 `null`. */
export function selectExplainerTopic(
    input: TopicQueueInput
): ExplainerTopic | null {
    return buildTopicQueue(input)[0] ?? null;
}
