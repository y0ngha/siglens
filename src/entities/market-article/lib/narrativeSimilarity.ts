import type { MarketArticleNarrative } from '../model';

/** 서술 전체(요약과 모든 단락)를 하나의 글로 이어 붙인다. */
export function narrativeText(narrative: MarketArticleNarrative): string {
    return [
        narrative.summary,
        ...narrative.paragraphs.map(paragraph => paragraph.body),
    ].join('\n');
}
