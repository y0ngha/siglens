import { MARKET_ARTICLE_SITEMAP_DAYS } from '@/shared/config/marketArticle';
import { ISO_DATE_LENGTH, MS_PER_DAY } from '@/shared/config/time';
import type { MarketArticleListItem, MarketArticleRecord } from '../model';

type IndexableFields = Pick<MarketArticleRecord, 'status' | 'indexable'>;

/**
 * 이 글을 색인 대상으로 내보내는가. 페이지 robots, JSON-LD, 허브 robots가 **같은 술어**를 본다.
 *
 * `indexable`은 발행 직전 SEO 자가 점검의 결과(`seoSelfCheck`)다. `data_only`(표만 있는 글)는 점검이 통과했더라도
 * 서술이 없어 색인 대상이 아니므로 상태까지 함께 본다. 사이트맵 쿼리(`listIndexableSince`)는 같은 조건을 SQL로 건다.
 */
export function isArticleIndexable(article: IndexableFields): boolean {
    return article.status === 'published' && article.indexable;
}

/**
 * 사이트맵에 싣는 글의 시작 세션 날짜(`YYYY-MM-DD`, 이 날짜 포함). 사이트맵 쿼리(`listIndexableSince`)와 허브의 색인 판정이
 * 같은 창을 쓰도록 한 곳에서 계산한다.
 */
export function marketArticleSitemapSinceDate(now: Date): string {
    return new Date(now.getTime() - MARKET_ARTICLE_SITEMAP_DAYS * MS_PER_DAY)
        .toISOString()
        .slice(0, ISO_DATE_LENGTH);
}

/**
 * 허브에 색인 대상 글이 하나라도 있는가. 없으면 허브는 noindex이고 사이트맵에 싣지 않는다.
 *
 * 사이트맵과 **같은 창**(`marketArticleSitemapSinceDate`)의 글만 센다. 허브 목록은 최근 `MARKET_ARTICLE_LIST_LIMIT`개라 창보다
 * 넓을 수 있는데, 창 밖의 옛 글만 색인 대상이면 허브는 색인하라면서 사이트맵에는 없는 어긋남이 생긴다. 세션은 하루에 한 편이라
 * 최근 60일의 글은 모두 목록 안에 있다.
 */
export function hasIndexableArticle(
    items: readonly Pick<
        MarketArticleListItem,
        'status' | 'indexable' | 'sessionDate'
    >[],
    now: Date = new Date()
): boolean {
    const sinceDate = marketArticleSitemapSinceDate(now);
    return items.some(
        item => isArticleIndexable(item) && item.sessionDate >= sinceDate
    );
}

/** 목록(최신순)에서 가장 최근의 색인 대상 글. 홈과 `/market`의 "가장 최근 마감 시황" 링크가 이 글을 가리킨다. */
export function latestIndexableArticle<
    T extends Pick<MarketArticleListItem, 'status' | 'indexable'>,
>(items: readonly T[]): T | null {
    return items.find(isArticleIndexable) ?? null;
}
