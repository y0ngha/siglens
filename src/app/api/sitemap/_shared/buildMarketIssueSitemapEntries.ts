import { marketIssuePath } from '@/entities/market-issue/lib/issuePaths';
import type { IssueSitemapItem } from '@/entities/market-issue/lib/issueSummaries';
import { sitemapAlternates } from '@/entities/sitemap-entry/lib/sitemapAlternates';
import type { SitemapEntry } from '@/entities/sitemap-entry/model';
import { STATIC_INDEXABLE_LOCALES } from '@/shared/i18n/indexableLocales';
import { SITE_URL } from '@/shared/lib/seo';

/** 개별 이슈 페이지: 시장 글과 같은 개별 글 수준이다(목록 페이지 0.8, 종목 0.8보다 낮다). */
const ISSUE_PRIORITY = 0.5;

/**
 * 주요 이슈의 sitemap 엔트리. 순수 함수 — 입력은 이미 색인 대상(`isIssueIndexable`: 공개 이슈, 매체 3곳, 기사 5건)만
 * 골라 준 목록이다(페이지 robots와 같은 술어). `lastModified`는 페이지가 마지막으로 바뀐 시각(`modifiedAt`: 기사·브리프·해설 중 가장 늦은 것)이다(요청 시각이 아니다).
 *
 * 시각을 읽을 수 없는 항목은 싣지 않는다. `lastmod` 없이 싣거나 요청 시각으로 채우면 정직하지 않은 신호가 된다.
 * 이슈가 이어지는 동안은 계속 바뀌므로 `daily`이고, 내려간 뒤에는 바뀌지 않는다.
 */
export function buildMarketIssueSitemapEntries(
    items: readonly IssueSitemapItem[]
): SitemapEntry[] {
    return items.flatMap(item => {
        const lastModified = new Date(item.modifiedAt);
        if (Number.isNaN(lastModified.getTime())) return [];
        const path = marketIssuePath(item.slug);
        return [
            {
                url: `${SITE_URL}${path}`,
                lastModified,
                changeFrequency: 'daily',
                priority: ISSUE_PRIORITY,
                alternates: sitemapAlternates(path, STATIC_INDEXABLE_LOCALES),
            },
        ];
    });
}
