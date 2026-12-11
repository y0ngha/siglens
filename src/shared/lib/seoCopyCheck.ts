import { NARRATIVE_SIMILARITY_THRESHOLD } from './textSimilarity';

/** 제목 길이(코드포인트). 시장 글의 기준이다: 예시 제목이 37자이고, 지수 등락이 모두 두 자리여도 50자를 넘지 않는다. */
export const TITLE_MIN_CHARS = 15;
export const TITLE_MAX_CHARS = 60;

/**
 * 요약(= 메타 설명의 재료) 길이(코드포인트). 하한은 평이화 설명이 내용 없는 문장으로 보는 선(40자,
 * `seoSnapshotDescription`)과 같다. 메타 설명은 호출부가 150~160자로 자르므로 상한은 폭주한 출력만 막는다.
 */
export const DESCRIPTION_MIN_CHARS = 40;
export const DESCRIPTION_MAX_CHARS = 500;

export type SeoCopyReason =
    | 'title_length'
    | 'description_length'
    | 'too_similar';

/** 길이 범위(코드포인트, 양 끝 포함). */
export interface CharRange {
    readonly min: number;
    readonly max: number;
}

/** 시장 글이 쓰는 기본 범위. 이슈·해설처럼 제목 모양이 다른 종류는 자기 범위를 넘긴다. */
export const DEFAULT_TITLE_RANGE: CharRange = {
    min: TITLE_MIN_CHARS,
    max: TITLE_MAX_CHARS,
};
export const DEFAULT_DESCRIPTION_RANGE: CharRange = {
    min: DESCRIPTION_MIN_CHARS,
    max: DESCRIPTION_MAX_CHARS,
};

function charCount(text: string): number {
    return [...text.trim()].length;
}

function outOfRange(length: number, { min, max }: CharRange): boolean {
    return length < min || length > max;
}

/**
 * 제목·설명 길이 점검. 시장 글(`seoSelfCheck`)과 이슈·생성 해설이 같은 판정을 쓴다. 설명이 `null`이면 설명 길이 실패다.
 */
export function copyLengthReasons(
    title: string,
    description: string | null,
    ranges: { title?: CharRange; description?: CharRange } = {}
): SeoCopyReason[] {
    const reasons: SeoCopyReason[] = [];
    if (outOfRange(charCount(title), ranges.title ?? DEFAULT_TITLE_RANGE))
        reasons.push('title_length');
    if (
        description === null ||
        outOfRange(
            charCount(description),
            ranges.description ?? DEFAULT_DESCRIPTION_RANGE
        )
    )
        reasons.push('description_length');
    return reasons;
}

/** 직전 같은 종류 글과 이 값 이상 닮았는가. 비교할 글이 없으면(`null`) 아니다. */
export function isTooSimilar(
    similarity: number | null,
    threshold: number = NARRATIVE_SIMILARITY_THRESHOLD
): boolean {
    return similarity !== null && similarity >= threshold;
}

export interface SeoCopyCheckResult {
    indexable: boolean;
    reasons: SeoCopyReason[];
    /** 직전 같은 종류 글들과의 최대 유사도. 비교할 글이 없으면 `null`. */
    similarity: number | null;
}

export interface SeoCopyCheckInput {
    title: string;
    description: string | null;
    /** 직전 같은 종류 글들과의 최대 유사도(`maxSimilarityToRecent`). */
    similarity: number | null;
    ranges?: { title?: CharRange; description?: CharRange };
    /** 근접 중복으로 보는 유사도. 없으면 시장 글 기준(`NARRATIVE_SIMILARITY_THRESHOLD`). */
    similarityThreshold?: number;
}

/**
 * 이슈·생성 해설처럼 표·링크 구조가 시장 글과 다른 종류의 SEO 자가 점검(spec §14-5): 제목·설명 길이와 같은 종류 직전
 * 글과의 근접 중복. 하나라도 걸리면 `indexable: false`다. 순수 함수다.
 */
export function seoCopyCheck(input: SeoCopyCheckInput): SeoCopyCheckResult {
    const reasons: SeoCopyReason[] = [
        ...copyLengthReasons(input.title, input.description, input.ranges),
        ...(isTooSimilar(input.similarity, input.similarityThreshold)
            ? (['too_similar'] as const)
            : []),
    ];
    return {
        indexable: reasons.length === 0,
        reasons,
        similarity: input.similarity,
    };
}
