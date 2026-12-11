import type { ExplainerTopic } from '../model';

/** 이름 비교용 정규화: 소문자, 공백·괄호·가운뎃점·하이픈 제거. */
export function normalizeExplainerName(value: string): string {
    return value.toLowerCase().replace(/[\s()·\-_/]+/g, '');
}

export interface ExistingGuideNames {
    readonly slugs: ReadonlySet<string>;
    /** 정규화한 제목·별칭. */
    readonly names: ReadonlySet<string>;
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
