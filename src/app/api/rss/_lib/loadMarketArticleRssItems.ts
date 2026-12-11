import { createHash } from 'node:crypto';
import {
    loadRecentKrArticlesStatic,
    loadRecentKrPreopenArticlesStatic,
    loadRecentMarketArticlesStatic,
    loadRecentPreopenArticlesStatic,
    MARKET_ARTICLE_LIST_LIMIT,
} from '@/entities/market-article/api/marketArticleStaticCache';
import { marketDailyPathOf } from '@/entities/market-article/lib/articlePaths';
import { mergeHubItems } from '@/entities/market-article/lib/mergeHubItems';
import { narrativeText } from '@/entities/market-article/lib/narrativeSimilarity';
import type { MarketArticleListItem } from '@/entities/market-article/model';
import type { RssItem } from '@/entities/rss-feed/model';
import type { MarketArticleMarketValue } from '@/shared/db/constants';
import { SITE_URL } from '@/shared/lib/seo';
import {
    marketFeedArticleMeta,
    type MarketFeedMeta,
} from '../marketFeedLabels';

/** 피드에 싣는 글 수. 허브 목록(60건)과 같은 캐시 항목을 읽고 앞에서 자른다. */
export const MARKET_ARTICLE_RSS_LIMIT = 30;
/** guid에 쓰는 서술 해시의 앞자리 수(허브 항목 `buildRssItem`과 같다). */
const GUID_HASH_LENGTH = 12;

function toRssItem(
    article: MarketArticleListItem,
    declaredUrls: ReadonlySet<string>,
    withMeta: boolean
): RssItem | null {
    const { narrative, publishedAt } = article;
    // 피드는 색인 대상 글만 싣는다 — 사이트맵과 같은 술어(`published` + `indexable`)에 선언된 주소 대조까지.
    if (
        article.status !== 'published' ||
        !article.indexable ||
        narrative === null ||
        publishedAt === null
    )
        return null;
    const link = `${SITE_URL}${marketDailyPathOf(article)}`;
    if (!declaredUrls.has(link)) return null;
    const pubDate = new Date(publishedAt);
    if (Number.isNaN(pubDate.getTime())) return null;
    // 항목의 정체성은 서술 내용이다. 같은 서술이면 피드를 몇 번 다시 만들어도 guid가 같다(`RssItem.guid`).
    const hash = createHash('sha256')
        .update(narrativeText(narrative))
        .digest('hex')
        .slice(0, GUID_HASH_LENGTH);
    const meta: MarketFeedMeta | null = withMeta
        ? marketFeedArticleMeta(article)
        : null;
    return {
        title: article.title,
        link,
        guid: `${link}#${hash}`,
        pubDate,
        description: narrative.summary,
        paragraphs: [
            narrative.summary,
            ...narrative.paragraphs.map(paragraph => paragraph.body),
        ],
        ...(meta === null
            ? {}
            : { categories: meta.categories, creator: meta.creator }),
    };
}

/** `loadMarketArticleRssItems`의 선택 입력. 생략하면 `/rss.xml`이 쓰는 모양(두 시장 30건, 분류·글쓴이 없음)이다. */
export interface MarketArticleRssOptions {
    /** 싣는 글 수 상한. 기본은 `MARKET_ARTICLE_RSS_LIMIT`. */
    readonly limit?: number;
    /** 한 시장의 글만. 생략하면 두 시장 모두. */
    readonly market?: MarketArticleMarketValue;
    /** 분류(`<category>`)와 글쓴이(`<dc:creator>`)를 붙인다. 시장 전용 피드가 켠다. */
    readonly withMeta?: boolean;
}

/**
 * 시장 글(미국·한국의 장 마감·장 시작 전)의 RSS 항목(최대 30건, 글마다 한 항목). 허브 소스(`sources.ts`)와 달리 스탬프가 필요 없다 —
 * 글은 발행 뒤 바뀌지 않고 `publishedAt`이 처음 나타난 시각이다.
 *
 * **못 읽어도 던지지 않고 빈 배열이다.** 글 목록 한 칸이 빠지는 것이 피드 전체를 잃는 것보다 낫다.
 * 정적 사이트맵이 선언한 주소만 싣는다(`declaredUrls`) — 색인 대상이 아닌 글을 구독 대상으로 내놓지 않는다.
 */
export async function loadMarketArticleRssItems(
    declaredUrls: ReadonlySet<string>,
    {
        limit = MARKET_ARTICLE_RSS_LIMIT,
        market,
        withMeta = false,
    }: MarketArticleRssOptions = {}
): Promise<RssItem[]> {
    const [close, preopen, krClose, krPreopen] = await Promise.all([
        loadRecentMarketArticlesStatic(MARKET_ARTICLE_LIST_LIMIT),
        loadRecentPreopenArticlesStatic(MARKET_ARTICLE_LIST_LIMIT),
        loadRecentKrArticlesStatic(MARKET_ARTICLE_LIST_LIMIT),
        loadRecentKrPreopenArticlesStatic(MARKET_ARTICLE_LIST_LIMIT),
    ]);
    // 어느 한 목록이 없거나 못 읽어도 나머지 글의 피드는 나간다.
    const articles = mergeHubItems(
        close.status === 'found' ? close.value : [],
        preopen.status === 'found' ? preopen.value : [],
        krClose.status === 'found' ? krClose.value : [],
        krPreopen.status === 'found' ? krPreopen.value : []
    );
    return articles
        .filter(article => market === undefined || article.market === market)
        .flatMap(article => {
            const item = toRssItem(article, declaredUrls, withMeta);
            return item === null ? [] : [item];
        })
        .slice(0, limit);
}
