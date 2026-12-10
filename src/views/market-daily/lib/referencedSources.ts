import type {
    MarketArticleNarrative,
    MarketArticleSource,
} from '@/entities/market-article/model';

/**
 * 서술 단락이 실제로 근거로 삼은 기사만, 처음 인용된 순서대로 고른다. 스냅샷의 `news`는 수집한 후보 25건이라
 * 그대로 보이면 서술이 쓰지 않은 기사까지 "참고한 기사"가 된다. 알 수 없는 id는 건너뛴다.
 */
export function referencedSources(
    narrative: MarketArticleNarrative | null,
    sources: readonly MarketArticleSource[]
): MarketArticleSource[] {
    if (narrative === null) return [];
    const byId = new Map(sources.map(source => [source.id, source]));
    const seen = new Set<string>();
    return narrative.paragraphs
        .flatMap(paragraph => paragraph.sourceIds)
        .flatMap(id => {
            const source = byId.get(id);
            if (source === undefined || seen.has(id)) return [];
            seen.add(id);
            return [source];
        });
}
