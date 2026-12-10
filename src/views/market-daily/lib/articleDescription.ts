import { SEO_SNAPSHOT_DESCRIPTION_MAX_LENGTH } from '@/shared/lib/seoClamp';
import {
    clampAtSentenceBoundary,
    collapseToSingleLine,
} from '@/shared/lib/seoSnapshotDescription';
import { takeWholeSentences } from '@/shared/lib/truncate';

/** 이보다 짧은 요약은 내용 없는 설명으로 보고 고정 문구로 떨어진다(`seoSelfCheck`의 `DESCRIPTION_MIN_CHARS`와 같은 선). */
const MIN_SUMMARY_CHARS = 40;

/**
 * 글의 메타 설명. 서술 요약을 **문장 단위로** 160자 안에 담는다 — 문장 중간에서 잘린 설명이 SERP에 나가지 않게 한다
 * (첫 문장이 예산을 넘을 때만 문장 경계에서 줄인다). 요약이 없거나 너무 짧으면(표만 있는 글) 호출부가 준 고정 문구다.
 */
export function buildArticleDescription(
    summary: string | null,
    fallback: string
): string {
    if (summary === null) return fallback;
    const plain = collapseToSingleLine(summary);
    if ([...plain].length < MIN_SUMMARY_CHARS) return fallback;
    return (
        takeWholeSentences(plain, SEO_SNAPSHOT_DESCRIPTION_MAX_LENGTH) ??
        clampAtSentenceBoundary(plain, SEO_SNAPSHOT_DESCRIPTION_MAX_LENGTH)
    );
}
