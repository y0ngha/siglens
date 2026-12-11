import {
    loadAllPublicIssueListStatic,
    loadPublicIssueListStatic,
} from '@/entities/market-issue/api/marketIssueStaticCache';
import { marketIssuePath } from '@/entities/market-issue/lib/issuePaths';
import type { IssueListItem } from '@/entities/market-issue/lib/issueSummaries';
import type { RssItem } from '@/entities/rss-feed/model';
import type { MarketIssueMarket } from '@/shared/config/marketIssues';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { SITE_URL } from '@/shared/lib/seo';
import { marketFeedIssueMeta } from '../marketFeedLabels';
import { toDescription, toParagraphs } from './buildRssItem';

/** 피드에 싣는 이슈 수. 주 2~5건이라 두 달 남짓을 덮는다. */
export const MARKET_ISSUE_RSS_LIMIT = 30;

function toRssItem(
    issue: IssueListItem,
    declaredUrls: ReadonlySet<string>
): RssItem | null {
    // 사이트맵과 같은 술어: 색인 대상 이슈만, 그리고 사이트맵이 선언한 주소만 싣는다.
    if (!issue.indexable) return null;
    const link = `${SITE_URL}${marketIssuePath(issue.slug)}`;
    if (!declaredUrls.has(link)) return null;
    const pubDate = new Date(issue.publishedAt);
    if (Number.isNaN(pubDate.getTime())) return null;
    const description = toDescription(issue.summaryKo);
    if (description === '') return null;
    return {
        title: issue.titleKo,
        link,
        // 이슈는 기사가 이어지는 동안 같은 주소가 갱신된다. guid가 주소 하나라 갱신이 새 항목으로 다시 뜨지 않는다.
        guid: link,
        pubDate,
        description,
        paragraphs: toParagraphs(issue.summaryKo),
        ...marketFeedIssueMeta(issue.market),
    };
}

/**
 * 주요 이슈의 RSS 항목(이슈마다 한 항목, 최신 공개 순). `market`을 주면 그 시장의 이슈만, 생략하면 두 시장 모두이고 항목마다 시장
 * 분류(미국 증시·한국 증시)가 붙는다. `pubDate`는 브리프가 검증돼 처음 열린 시각이라 이슈가 이어져도 바뀌지
 * 않는다. **못 읽어도 던지지 않고 빈 배열이다** — 이슈 몇 건이 빠지는 쪽이 피드 전체를 잃는 것보다 낫다.
 */
export async function loadMarketIssueRssItems(
    declaredUrls: ReadonlySet<string>,
    market?: MarketIssueMarket
): Promise<RssItem[]> {
    try {
        const load =
            market === undefined
                ? await loadAllPublicIssueListStatic()
                : await loadPublicIssueListStatic(market);
        if (load.status !== 'found') return [];
        return load.value
            .flatMap(issue => {
                const item = toRssItem(issue, declaredUrls);
                return item === null ? [] : [item];
            })
            .toSorted((a, b) => b.pubDate.getTime() - a.pubDate.getTime())
            .slice(0, MARKET_ISSUE_RSS_LIMIT);
    } catch (error) {
        console.error(
            '[rss] market issues failed:',
            redactDbErrorForLog(error)
        );
        return [];
    }
}
