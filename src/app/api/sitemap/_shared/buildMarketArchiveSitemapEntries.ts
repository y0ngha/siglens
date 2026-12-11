import { latestMarketArticleChange } from '@/app/api/sitemap/_shared/buildMarketArticleSitemapEntries';
import {
    marketDailyMarketHubPath,
    marketDailyMonthPath,
} from '@/entities/market-article/lib/articlePaths';
import type {
    MarketArticleIndexEntry,
    MarketArticleMonthCount,
} from '@/entities/market-article/model';
import { staticSitemapEntry } from '@/entities/sitemap-entry/lib/staticSitemapEntry';
import type { SitemapEntry } from '@/entities/sitemap-entry/model';
import {
    MARKET_ARTICLE_MARKET_VALUES,
    type MarketArticleMarketValue,
} from '@/shared/db/constants';
import { parseArchiveMonthKey } from '@/shared/lib/archiveMonth';

/** 시장 허브는 날마다 새 글이 붙는 목록이라 전체 허브(0.8)보다 한 단계 낮다. */
const MARKET_HUB_PRIORITY = 0.7;
/** 월별 보관함은 개별 글(0.6)보다 낮다. 글로 가는 길이 이미 시장 허브에 있다. */
const MONTH_ARCHIVE_PRIORITY = 0.5;

/**
 * 시장별 허브(`/market/daily/us`, `/market/daily/kr`)의 sitemap 엔트리. 순수 함수 — 입력은 사이트맵이 싣는 색인 대상 글
 * (최근 `MARKET_ARTICLE_SITEMAP_DAYS`일)이다. 그 시장에 색인 대상 글이 있을 때만 한 줄이다: 허브의 robots
 * (`hasIndexableArticle`, 같은 창)와 같은 판정이라 sitemap이 noindex 허브를 권하지 않는다. lastmod는 그 시장 글의 가장 늦은
 * 변경 시각이다(요청 시각이 아니다).
 */
export function buildMarketHubSitemapEntries(
    entries: readonly MarketArticleIndexEntry[]
): SitemapEntry[] {
    return MARKET_ARTICLE_MARKET_VALUES.flatMap(market => {
        const lastModified = latestMarketArticleChange(
            entries.filter(entry => (entry.market ?? 'us') === market)
        );
        return lastModified === undefined
            ? []
            : [
                  staticSitemapEntry(
                      marketDailyMarketHubPath(market),
                      lastModified,
                      'daily',
                      MARKET_HUB_PRIORITY
                  ),
              ];
    });
}

/**
 * 월별 보관함(`/market/daily/<시장>/<연>/<월>`)의 sitemap 엔트리. 색인 대상 글이 하나라도 있는 달만 싣는다(보관함 페이지의
 * robots와 같은 판정). lastmod는 그 달 색인 대상 글의 가장 늦은 변경 시각이라, 새 글이 없는 지난 달의 날짜는 움직이지 않는다.
 * 시각을 읽을 수 없는 줄은 싣지 않는다(요청 시각으로 채우지 않는다).
 */
export function buildMarketMonthSitemapEntries(
    market: MarketArticleMarketValue,
    counts: readonly MarketArticleMonthCount[]
): SitemapEntry[] {
    return counts.flatMap(count => {
        const archive = parseArchiveMonthKey(count.month);
        if (
            archive === null ||
            count.indexable === 0 ||
            count.lastChangedAt === null
        )
            return [];
        const lastModified = new Date(count.lastChangedAt);
        if (Number.isNaN(lastModified.getTime())) return [];
        return [
            staticSitemapEntry(
                marketDailyMonthPath(market, archive),
                lastModified,
                'monthly',
                MONTH_ARCHIVE_PRIORITY
            ),
        ];
    });
}
