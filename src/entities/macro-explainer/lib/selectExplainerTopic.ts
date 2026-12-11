import { GUIDE_TOPIC_DEMAND_MIN_COUNT } from '@/shared/config/guideTopicDemand';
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
    /**
     * 가이드 검색에서 반복해서 못 찾은 주제의 키(`demandedTopicKeys`). 캘린더에 이름이 없어도 대기열에 오르고,
     * 캘린더만으로 오른 주제보다 앞선다. 없으면 빈 집합이다.
     */
    readonly demandedKeys: ReadonlySet<string>;
}

/** 가이드 검색에서 못 찾은 질의가 가리킨 주제 하나와 그 횟수(최근 기간 안). 질의 글자는 저장하지 않는다. */
export interface TopicDemand {
    readonly topicKey: string;
    readonly count: number;
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const ASCII_NAME = /^[ -~]+$/;

/** 영문 이름을 낱말 경계로 맞추는 패턴. 이름 안의 공백·하이픈은 서로 바꿔 써도 된다. */
function asciiNamePattern(name: string): RegExp {
    const tokens = name
        .toLowerCase()
        .trim()
        .split(/[\s-]+/)
        .map(escapeRegExp);
    return new RegExp(`(?<![a-z0-9])${tokens.join('[\\s-]*')}(?![a-z0-9])`);
}

/**
 * 못 찾은 질의가 이 주제를 가리키는가. 주제의 이름(제목·별칭·키) 중 하나가 질의에 들어 있으면 가리킨다.
 * 영문 이름은 낱말 경계로 맞춘다("pce"가 다른 낱말 속에서 맞지 않게). 한글 이름은 공백·기호를 뺀 값의 포함이다.
 * 사람이 고른 주제 목록(공식 근거가 있는 것)에 닿는 질의만 후보가 되므로, 목록 밖 용어는 여기서 걸러진다.
 */
export function queryMatchesTopic(
    query: string,
    topic: ExplainerTopic
): boolean {
    const lowered = query.toLowerCase();
    const squashed = normalizeExplainerName(query);
    return [topic.titleKo, ...topic.aliases, topic.key].some(name => {
        const normalized = normalizeExplainerName(name);
        if (normalized === '') return false;
        return ASCII_NAME.test(name)
            ? asciiNamePattern(name).test(lowered)
            : squashed.includes(normalized);
    });
}

/**
 * 반복해서 찾은 주제의 키. 주제 키별 횟수를 더해 `GUIDE_TOPIC_DEMAND_MIN_COUNT`번 이상인 주제만 돌려준다(같은 키가 여러
 * 줄로 와도 합친다). 질의를 주제에 붙이는 일은 기록할 때 이미 끝났다(`queryMatchesTopic`).
 */
export function demandedTopicKeys(demand: readonly TopicDemand[]): Set<string> {
    const totals = demand.reduce(
        (acc, row) =>
            acc.set(row.topicKey, (acc.get(row.topicKey) ?? 0) + row.count),
        new Map<string, number>()
    );
    return new Set(
        [...totals]
            .filter(([, total]) => total >= GUIDE_TOPIC_DEMAND_MIN_COUNT)
            .map(([key]) => key)
    );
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
 * 용어 해설 대기열 — 앞이 먼저다. 결정적이다(같은 입력이면 같은 순서): 사용자가 반복해서 찾은 주제가 먼저이고,
 * 그다음은 목록 순서를 따른다.
 *
 * 후보가 되는 길은 둘이다. 하나는 다가오는 캘린더에서 이름이 보이는 주제(곧 사람들이 찾아볼 용어). 다른 하나는
 * 가이드 검색에서 최근 30일에 3번 이상 못 찾은 질의가 가리킨 주제(`demandedKeys`). 어느 쪽이든 사람이 고른 목록
 * (`EXPLAINER_TOPICS`, 주제마다 공식 근거 주소가 있다)에 있는 주제만 오른다. 이미 있는 글과 겹치거나 시도가 상한에
 * 닿은 주제는 뺀다.
 *
 * 아직 읽을 수 있는 데이터가 없어 쓰지 않는 출처가 하나 남아 있다: SiglensAI 질문의 반복 주제(저장된 대화에 주제 분류가
 * 없다).
 */
export function buildTopicQueue(input: TopicQueueInput): ExplainerTopic[] {
    const open = input.topics.filter(
        topic =>
            (input.demandedKeys.has(topic.key) ||
                input.calendarBases.some(base =>
                    topic.calendarPattern.test(base)
                )) &&
            !isCoveredByExistingGuide(topic, input.existing) &&
            (input.attempts.get(topic.key) ?? 0) < MAX_ATTEMPTS_PER_TOPIC
    );
    return [
        ...open.filter(topic => input.demandedKeys.has(topic.key)),
        ...open.filter(topic => !input.demandedKeys.has(topic.key)),
    ];
}

/** 대기열의 맨 앞 주제. 없으면 `null`. */
export function selectExplainerTopic(
    input: TopicQueueInput
): ExplainerTopic | null {
    return buildTopicQueue(input)[0] ?? null;
}
