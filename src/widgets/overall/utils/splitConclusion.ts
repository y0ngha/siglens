import { splitParagraphs } from '@/shared/lib/splitParagraphs';

export type ConclusionPartId = 'verdict' | 'evidence' | 'change';

export interface ConclusionPart {
    readonly id: ConclusionPartId;
    readonly text: string;
}

/** core 종합 프롬프트(`p14`)가 정한 단락 순서. */
const PART_ORDER: readonly ConclusionPartId[] = [
    'verdict',
    'evidence',
    'change',
];

/**
 * 종합 결론을 판단, 근거가 맞거나 엇갈리는 점, 판단이 바뀌는 조건으로 나눈다.
 *
 * core는 세 단락을 빈 줄로 나눠 쓰게 하지만 응답 형식이 보장하지는 않고, `p14` 전에 저장된 결론은 한두 단락이다. 정확히
 * 세 단락일 때만 나누고 나머지는 `null`이다. 어긋난 단락에 제목을 붙이면 본문과 다른 제목이 달린다.
 */
export function splitConclusion(text: string): ConclusionPart[] | null {
    const paragraphs = splitParagraphs(text);
    if (paragraphs.length !== PART_ORDER.length) return null;
    return PART_ORDER.map((id, index) => ({ id, text: paragraphs[index] }));
}
