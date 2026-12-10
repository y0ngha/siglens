import type { MarketArticleNarrative } from '../model';

/** 비교 단위: 연속한 5글자. */
export const SHINGLE_SIZE = 5;

/**
 * 직전 글과 이 값 이상 닮았으면 "틀만 남은 글"로 보고 색인하지 않는다(spec §14-5).
 *
 * 값의 근거: 숫자를 지우고 비교하므로 같은 틀에 수치만 바꾼 글은 1에 가깝고, 같은 장르(해요체 시황)의 서로 다른
 * 날 글은 "상승했어요", "보도됐어요" 같은 공통 어구 때문에 낮은 쪽으로 겹친다. 0.6은 그 사이의 보수적인 출발값이다.
 * 실제 분포는 첫 2주에 직전 7일 글끼리의 유사도(`verification.seo.similarity`)를 모아 조정한다.
 */
export const NARRATIVE_SIMILARITY_THRESHOLD = 0.6;

/** 서술 전체(요약과 모든 단락)를 하나의 글로 이어 붙인다. */
export function narrativeText(narrative: MarketArticleNarrative): string {
    return [
        narrative.summary,
        ...narrative.paragraphs.map(paragraph => paragraph.body),
    ].join('\n');
}

/**
 * 비교용 정규화 — 숫자와 공백과 문장부호를 없앤다. 숫자를 남기면 같은 틀에 수치만 바꾼 글이 서로 달라 보인다.
 */
function normalize(text: string): string {
    return text.replace(/[\d\s\p{P}\p{S}]/gu, '');
}

function shingles(text: string): Set<string> {
    const chars = [...normalize(text)];
    return new Set(
        Array.from(
            { length: Math.max(0, chars.length - SHINGLE_SIZE + 1) },
            (_, start) => chars.slice(start, start + SHINGLE_SIZE).join('')
        )
    );
}

/**
 * 두 글의 문자 5-gram 집합 Jaccard 유사도(0~1). 어느 한쪽이 5글자보다 짧으면 비교할 수 없어 0이다.
 */
export function narrativeSimilarity(a: string, b: string): number {
    const left = shingles(a);
    const right = shingles(b);
    if (left.size === 0 || right.size === 0) return 0;
    const shared = [...left].filter(gram => right.has(gram)).length;
    return shared / (left.size + right.size - shared);
}

/** `text`와 `previous` 중 가장 닮은 글의 유사도. 비교할 글이 없으면 `null`이다. */
export function maxSimilarityToRecent(
    text: string,
    previous: readonly string[]
): number | null {
    if (previous.length === 0) return null;
    return Math.max(...previous.map(other => narrativeSimilarity(text, other)));
}
