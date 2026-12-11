import type {
    MacroExplainerDraft,
    MacroExplainerSource,
} from '@y0ngha/siglens-core';
import { GENERATED_SOURCES_TITLE } from '@/shared/config/guideLive';
import type { ExplainerTopic, GenerationRecord } from '../model';

/** `seoDescription`이 이 길이를 넘으면 첫 문장만 쓴다(검색 결과에서 잘리지 않게). */
const SEO_DESCRIPTION_MAX_LENGTH = 150;

/** 가이드 항목 한 편으로 저장할 값(`guide_entries` 항목 행 + ko 본문 행). */
export interface GeneratedGuideInput {
    readonly slug: string;
    readonly title: string;
    readonly aliases: readonly string[];
    readonly summary: string;
    readonly seoTitle: string;
    readonly seoDescription: string;
    readonly bodyMd: string;
    /** 관련 가이드 slug(주제 목록의 `related`). */
    readonly related: readonly string[];
    readonly generation: GenerationRecord;
}

/** 마크다운 링크 글자·주소에서 구조를 깨는 문자를 막는다. */
function escapeLinkText(value: string): string {
    return value
        .replace(/[[\]\\]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function escapeLinkUrl(value: string): string {
    return value
        .replace(/\(/g, '%28')
        .replace(/\)/g, '%29')
        .replace(/\s/g, '%20');
}

/** 한 단락 안의 줄바꿈(주제가 바뀌는 자리)을 마크다운 단락 경계로 바꾼다. */
function toParagraphs(body: string): string {
    return body
        .split('\n')
        .map(line => line.trim())
        .filter(line => line !== '')
        .join('\n\n');
}

function seoDescriptionOf(summary: string): string {
    if (summary.length <= SEO_DESCRIPTION_MAX_LENGTH) return summary;
    const firstSentence = /^.+?[.!?。]/u.exec(summary)?.[0];
    return firstSentence !== undefined &&
        firstSentence.length <= SEO_DESCRIPTION_MAX_LENGTH
        ? firstSentence
        : summary.slice(0, SEO_DESCRIPTION_MAX_LENGTH).trimEnd();
}

/**
 * 검증을 통과한 초안을 가이드 항목 값으로 바꾼다. 순수 함수.
 *
 * 본문은 섹션 제목(`##`)과 해요체 단락이고, 끝에 "출처" 구역을 코드가 만들어 붙인다 — 글이 실제로 기댄
 * 문서(`sourcesUsed`, 코어가 섹션의 `sourceIds`에서 계산한 값)의 발행처·제목·주소다(출처는 글 끝에 적는다).
 * 모델이 쓴 글에는 출처 문구를 맡기지 않는다. 제목·설명은 초안의 제목·요약이다.
 */
export function buildGeneratedGuide(
    topic: ExplainerTopic,
    draft: MacroExplainerDraft,
    sources: readonly MacroExplainerSource[],
    record: GenerationRecord
): GeneratedGuideInput {
    const byId = new Map(sources.map(source => [source.id, source]));
    const sections = draft.sections
        .map(
            section => `## ${section.heading}\n\n${toParagraphs(section.body)}`
        )
        .join('\n\n');
    const sourceLines = draft.sourcesUsed.flatMap(id => {
        const source = byId.get(id);
        return source === undefined
            ? []
            : [
                  `- ${source.publisher}, [${escapeLinkText(source.title)}](${escapeLinkUrl(source.url)})`,
              ];
    });
    const bodyMd =
        sourceLines.length === 0
            ? sections
            : `${sections}\n\n## ${GENERATED_SOURCES_TITLE}\n\n${sourceLines.join('\n')}`;
    return {
        slug: topic.slug,
        title: draft.titleKo,
        aliases: topic.aliases,
        summary: draft.summaryKo,
        seoTitle: draft.titleKo,
        seoDescription: seoDescriptionOf(draft.summaryKo),
        bodyMd,
        related: topic.related,
        generation: record,
    };
}
