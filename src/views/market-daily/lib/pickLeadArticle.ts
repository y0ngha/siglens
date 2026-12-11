import type { MarketArticleListItem } from '@/entities/market-article/model';

/**
 * 허브 맨 위 카드로 보일 글과 나머지. 종류와 시장을 가리지 않고 **가장 최근에 발행된** 글이 카드가 된다 — 세션 날짜 순서로는 아직
 * 열리지 않은 세션의 장 시작 전 글이 마감 글보다 앞서, 방금 나온 시황이 아니라 예고가 맨 위에 오는 일이 있다. 발행 시각이 같거나
 * 없으면 입력 순서(세션 날짜 최신순)를 지킨다. 나머지는 입력 순서 그대로다.
 */
export function pickLeadArticle(items: readonly MarketArticleListItem[]): {
    readonly lead: MarketArticleListItem | undefined;
    readonly rest: readonly MarketArticleListItem[];
} {
    let leadIndex = -1;
    items.forEach((item, index) => {
        if (item.publishedAt === null) return;
        const current = leadIndex === -1 ? null : items[leadIndex].publishedAt;
        if (current === null || item.publishedAt > current) leadIndex = index;
    });
    const index = leadIndex === -1 ? 0 : leadIndex;
    return {
        lead: items[index],
        rest: items.filter((_, i) => i !== index),
    };
}
