import type { MarketArticleListItem } from '../model';

/**
 * 허브에 보일 장 마감·장 시작 전 글을 한 목록으로 합친다(최신순). 세션 날짜가 같으면 마감 글이 먼저다 — 같은 날 개장 전 글보다
 * 마감 글이 나중에 나온 글이라서다. 각 입력은 이미 최신순이어야 하고 합친 결과도 그 순서를 지킨다.
 */
export function mergeHubItems(
    close: readonly MarketArticleListItem[],
    preopen: readonly MarketArticleListItem[]
): MarketArticleListItem[] {
    return [...close, ...preopen].toSorted((a, b) => {
        if (a.sessionDate !== b.sessionDate)
            return a.sessionDate < b.sessionDate ? 1 : -1;
        if (a.kind === b.kind) return 0;
        return a.kind === 'close' ? -1 : 1;
    });
}
