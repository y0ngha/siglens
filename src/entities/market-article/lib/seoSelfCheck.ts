import {
    MARKET_ARTICLE_MIN_NARRATIVE_CHARS,
    MARKET_PREOPEN_MIN_NARRATIVE_CHARS,
} from '@/shared/config/marketArticle';
import type {
    MarketArticleNarrative,
    UsCloseSnapshotV1,
    UsPreopenSnapshotV1,
} from '../model';
import {
    NARRATIVE_SIMILARITY_THRESHOLD,
    narrativeText,
} from './narrativeSimilarity';

/** 제목 길이(코드포인트). 예시 제목이 37자이고, 지수 등락이 모두 두 자리여도 50자를 넘지 않는다. */
export const TITLE_MIN_CHARS = 15;
export const TITLE_MAX_CHARS = 60;

/**
 * 요약(= 메타 설명의 재료) 길이(코드포인트). 하한은 평이화 설명이 내용 없는 문장으로 보는 선(40자,
 * `seoSnapshotDescription`)과 같다. 메타 설명은 호출부가 150~160자로 자르므로 상한은 폭주한 출력만 막는다.
 */
export const DESCRIPTION_MIN_CHARS = 40;
export const DESCRIPTION_MAX_CHARS = 500;

/** 서술 단락 수 하한(plan §1-2의 3~6). 상한은 정규화가 이미 자른다. */
export const MIN_PARAGRAPHS = 3;

/** 장 시작 전 글의 단락 수 하한(core의 2~4단락). */
export const MIN_PREOPEN_PARAGRAPHS = 2;

/** 글이 나가는 내부 링크 하한: 경제 캘린더, 뉴스, 종목 페이지 하나씩은 있어야 한다. */
export const MIN_INTERNAL_LINKS = 3;

export type SeoSelfCheckReason =
    | 'title_length'
    | 'description_length'
    | 'no_narrative'
    | 'paragraph_count'
    | 'narrative_too_short'
    | 'no_tables'
    | 'internal_links'
    | 'jsonld_missing_field'
    | 'duplicate_session'
    | 'too_similar';

export interface SeoSelfCheckInput {
    title: string;
    /** 서술 요약. 메타 설명의 재료다. */
    description: string | null;
    narrative: MarketArticleNarrative | null;
    /**
     * 점검할 표 스냅샷. 모양이 글 종류를 정한다: `futures`가 있으면 장 시작 전 글(단락 2개, 짧은 서술 하한), 아니면 장 마감 글이다.
     * 종류를 따로 받지 않아 표와 기준이 어긋날 수 없다.
     */
    snapshot:
        | Pick<UsCloseSnapshotV1, 'indices' | 'sectors'>
        | Pick<UsPreopenSnapshotV1, 'futures'>;
    /** 글 본문이 내보내는 내부 링크 수(경제·뉴스·종목). */
    internalLinkCount: number;
    /** `Article` JSON-LD의 필수 필드. 비어 있으면 구조화 데이터가 깨진다. */
    jsonLd: {
        headline: string | null;
        datePublished: string | null;
        url: string | null;
    };
    /** 같은 세션 날짜의 다른 글이 이미 발행됐는가. */
    duplicateSession: boolean;
    /** 직전 글들과 서술의 최대 유사도(`maxSimilarityToRecent`). 비교할 글이 없으면 `null`. */
    similarity: number | null;
}

export interface SeoSelfCheckResult {
    indexable: boolean;
    reasons: SeoSelfCheckReason[];
}

function charCount(text: string): number {
    return [...text.trim()].length;
}

function narrativeCharCount(narrative: MarketArticleNarrative): number {
    return [...narrativeText(narrative).replace(/\s/g, '')].length;
}

function isFilled(value: string | null): boolean {
    return value !== null && value.trim() !== '';
}

function outOfRange(length: number, min: number, max: number): boolean {
    return length < min || length > max;
}

/**
 * 발행 직전 SEO 자가 점검(spec §14-5). 사람이 보지 않아도 나쁜 글이 색인 대상이 되지 않게 한다.
 * 하나라도 걸리면 `indexable: false`이고, 이유가 모두 담겨 운영자 메일에 간다. 순수 함수다.
 */
export function seoSelfCheck(input: SeoSelfCheckInput): SeoSelfCheckResult {
    const reasons: SeoSelfCheckReason[] = [];
    const { snapshot } = input;
    const isPreopen = 'futures' in snapshot;
    const minParagraphs = isPreopen ? MIN_PREOPEN_PARAGRAPHS : MIN_PARAGRAPHS;
    const minNarrativeChars = isPreopen
        ? MARKET_PREOPEN_MIN_NARRATIVE_CHARS
        : MARKET_ARTICLE_MIN_NARRATIVE_CHARS;
    if (outOfRange(charCount(input.title), TITLE_MIN_CHARS, TITLE_MAX_CHARS))
        reasons.push('title_length');

    if (
        input.description === null ||
        outOfRange(
            charCount(input.description),
            DESCRIPTION_MIN_CHARS,
            DESCRIPTION_MAX_CHARS
        )
    )
        reasons.push('description_length');

    if (input.narrative === null) {
        reasons.push('no_narrative');
    } else {
        if (input.narrative.paragraphs.length < minParagraphs)
            reasons.push('paragraph_count');
        if (narrativeCharCount(input.narrative) < minNarrativeChars)
            reasons.push('narrative_too_short');
    }

    const hasTables = isPreopen
        ? snapshot.futures.length > 0
        : snapshot.indices.length > 0 && snapshot.sectors.length > 0;
    if (!hasTables) reasons.push('no_tables');
    if (input.internalLinkCount < MIN_INTERNAL_LINKS)
        reasons.push('internal_links');
    if (!Object.values(input.jsonLd).every(isFilled))
        reasons.push('jsonld_missing_field');
    if (input.duplicateSession) reasons.push('duplicate_session');
    if (
        input.similarity !== null &&
        input.similarity >= NARRATIVE_SIMILARITY_THRESHOLD
    )
        reasons.push('too_similar');

    return { indexable: reasons.length === 0, reasons };
}
