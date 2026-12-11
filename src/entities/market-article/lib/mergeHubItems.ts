import type { MarketArticleListItem } from '../model';

/** 발행 시각이 늦은 쪽이 먼저(`-1`). 발행 시각이 없는 글(표만 나간 것·아직 발행 전)은 뒤로 간다. */
function comparePublishedAtDesc(
    a: MarketArticleListItem,
    b: MarketArticleListItem
): number {
    if (a.publishedAt === b.publishedAt) return 0;
    if (a.publishedAt === null) return 1;
    if (b.publishedAt === null) return -1;
    return a.publishedAt < b.publishedAt ? 1 : -1;
}

/**
 * 허브에 보일 글(장 마감·장 시작 전, 미국·한국)을 한 목록으로 합친다(최신순). 순서의 기준은 이렇다: 세션 날짜가 늦은 것이 먼저,
 * 같은 날이면 마감 글이 먼저다(같은 날 개장 전 글보다 마감 글이 나중에 나온 글이라서다). 날짜와 종류가 같으면(같은 날의 미국·한국
 * 마감 글) 발행 시각이 늦은 글이 먼저고, 발행 시각이 없는 글은 뒤다. 발행 시각까지 같으면 한국 글이 먼저다. 한국과 미국은
 * 세션 날짜가 같아도 열리는 시각이 달라 어느 쪽이 먼저 나왔는지는 발행 시각으로만 알 수 있다. 각 입력은 이미 최신순이어야 하고
 * 합친 결과도 그 순서를 지킨다.
 */
export function mergeHubItems(
    ...lists: readonly (readonly MarketArticleListItem[])[]
): MarketArticleListItem[] {
    return lists.flat().toSorted((a, b) => {
        if (a.sessionDate !== b.sessionDate)
            return a.sessionDate < b.sessionDate ? 1 : -1;
        if (a.kind !== b.kind) return a.kind === 'close' ? -1 : 1;
        const byPublishedAt = comparePublishedAtDesc(a, b);
        if (byPublishedAt !== 0) return byPublishedAt;
        if (a.market === b.market) return 0;
        return a.market === 'kr' ? -1 : 1;
    });
}
