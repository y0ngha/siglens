import {
    MARKET_DAILY_PATH,
    marketDailyPathOf,
} from '@/entities/market-article/lib/articlePaths';
import type { MarketArticleIndexEntry } from '@/entities/market-article/model';
import { sitemapAlternates } from '@/entities/sitemap-entry/lib/sitemapAlternates';
import { staticSitemapEntry } from '@/entities/sitemap-entry/lib/staticSitemapEntry';
import type { SitemapEntry } from '@/entities/sitemap-entry/model';
import { STATIC_INDEXABLE_LOCALES } from '@/shared/i18n/indexableLocales';
import { SITE_URL } from '@/shared/lib/seo';

/** 글은 발행 뒤 바뀌지 않는다(표 스냅샷 한 번 갱신뿐). 목록 페이지(0.8)와 종목(0.8)보다 낮은 개별 글 수준이다. */
const ARTICLE_PRIORITY = 0.6;

function validDate(iso: string | null): Date | null {
    if (iso === null) return null;
    const parsed = new Date(iso);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** 글이 마지막으로 바뀐 시각. 발행 뒤 표를 갱신하면 `updatedAt`이 더 늦으므로 둘 중 늦은 쪽이다. */
function lastChangedAt(entry: MarketArticleIndexEntry): Date | null {
    const dates = [
        validDate(entry.publishedAt),
        validDate(entry.updatedAt),
    ].flatMap(date => (date === null ? [] : [date]));
    if (dates.length === 0) return null;
    return new Date(Math.max(...dates.map(date => date.getTime())));
}

/**
 * 미국 장 마감·장 시작 전 글의 sitemap 엔트리(주소는 `kind`가 정한다). 순수 함수 — 입력은 `listIndexableSince`가 이미 `published`이고
 * `indexable`인 글만 골라 준 목록이다(페이지 robots와 같은 술어, `row.indexable`).
 *
 * 시각을 읽을 수 없는 행은 싣지 않는다. `lastmod` 없이 싣거나 요청 시각으로 채우면 정직하지 않은 신호가 된다.
 */
export function buildMarketArticleSitemapEntries(
    entries: readonly MarketArticleIndexEntry[]
): SitemapEntry[] {
    return entries.flatMap(entry => {
        const lastModified = lastChangedAt(entry);
        if (lastModified === null) return [];
        const path = marketDailyPathOf(entry);
        return [
            {
                url: `${SITE_URL}${path}`,
                lastModified,
                changeFrequency: 'monthly',
                priority: ARTICLE_PRIORITY,
                alternates: sitemapAlternates(path, STATIC_INDEXABLE_LOCALES),
            },
        ];
    });
}

/**
 * 허브(`/market/daily`)의 lastmod: 색인 대상 글 중 가장 늦게 바뀐 시각. 하나도 없으면 `undefined`이고,
 * 그때 허브는 noindex라 sitemap에도 싣지 않는다(`buildMarketDailyHubEntries`).
 */
export function latestMarketArticleChange(
    entries: readonly MarketArticleIndexEntry[]
): Date | undefined {
    return entries.reduce<Date | undefined>((latest, entry) => {
        const changed = lastChangedAt(entry);
        if (changed === null) return latest;
        return latest === undefined || changed > latest ? changed : latest;
    }, undefined);
}

/**
 * 허브(`/market/daily`)의 sitemap 엔트리. 색인 대상 글이 있을 때만(= `lastModified`가 있을 때만) 한 줄이다 — 빈 허브는
 * noindex(`generateMetadata`의 `hasIndexableArticle`, 같은 60일 창)라 sitemap이 그 주소를 권하면 안 된다. lastmod는 가장 최근 글의
 * 변경 시각이다(요청 시각이 아니다). 날마다 새 글이 붙는 목록이라 `daily`다.
 */
export function buildMarketDailyHubEntries(
    lastModified: Date | undefined
): SitemapEntry[] {
    return lastModified === undefined
        ? []
        : [staticSitemapEntry(MARKET_DAILY_PATH, lastModified, 'daily', 0.8)];
}
