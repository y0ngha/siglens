import {
    issueMonthCounts,
    latestIndexableIssueChange,
} from '@/entities/market-issue/lib/issueArchive';
import {
    marketIssuesMarketPath,
    marketIssuesMonthPath,
} from '@/entities/market-issue/lib/issuePaths';
import type { IssueListItem } from '@/entities/market-issue/lib/issueSummaries';
import { staticSitemapEntry } from '@/entities/sitemap-entry/lib/staticSitemapEntry';
import type { SitemapEntry } from '@/entities/sitemap-entry/model';
import { MARKET_ISSUE_MARKETS } from '@/shared/config/marketIssues';

/** 인덱스(시장 탭)는 개별 이슈(0.5)보다 높고 시장 허브(0.7)보다 낮다. */
const ISSUES_INDEX_PRIORITY = 0.6;
const ISSUES_MONTH_PRIORITY = 0.4;

/**
 * 주요 이슈 인덱스(시장 탭 `/market/issues`·`/market/issues/kr`)와 월별 보관함의 sitemap 엔트리. 순수 함수 — 입력은 인덱스·보관함
 * 페이지가 읽는 목록과 같은 공개 이슈 목록이라 페이지 robots와 같은 판정(`latestIndexableIssueChange`, 색인 대상인 달)이다.
 *
 * - 인덱스: 시장마다, 그 시장에서 최근 60일 안에 색인 대상 이슈가 있을 때만(탭의 robots와 같다). lastmod는 그 이슈들의 가장 늦은
 *   마지막 기사 시각이다.
 * - 보관함: 색인 대상 이슈가 하나라도 있는 달. lastmod는 그 달 색인 대상 이슈의 가장 늦은 마지막 기사 시각이다. 이슈가 내려간
 *   뒤에는 바뀌지 않는다.
 *
 * 시각을 읽을 수 없는 줄은 싣지 않는다(요청 시각으로 채우지 않는다).
 */
export function buildMarketIssueIndexSitemapEntries(
    items: readonly IssueListItem[],
    now: Date
): SitemapEntry[] {
    const index = MARKET_ISSUE_MARKETS.flatMap(market => {
        const indexChange = latestIndexableIssueChange(
            items.filter(item => item.market === market),
            now
        );
        return indexChange === null ||
            Number.isNaN(new Date(indexChange).getTime())
            ? []
            : [
                  staticSitemapEntry(
                      marketIssuesMarketPath(market),
                      new Date(indexChange),
                      'daily',
                      ISSUES_INDEX_PRIORITY
                  ),
              ];
    });
    const months = issueMonthCounts(items).flatMap(count => {
        // 색인 대상 이슈가 없는 달은 `lastChangedAt`이 `null`이다(`issueMonthCounts`).
        if (count.lastChangedAt === null) return [];
        const lastModified = new Date(count.lastChangedAt);
        if (Number.isNaN(lastModified.getTime())) return [];
        return [
            staticSitemapEntry(
                marketIssuesMonthPath(count.archive),
                lastModified,
                'monthly',
                ISSUES_MONTH_PRIORITY
            ),
        ];
    });
    return [...index, ...months];
}
