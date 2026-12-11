import { rejectAiHost } from '@/app/api/_shared/aiHostGuard';
import {
    buildMarketFeedResponse,
    MARKET_FEED_BRAND,
} from '@/app/api/rss/_lib/marketFeedResponse';
import { MARKET_FEED_COPY } from '@/app/api/rss/marketFeedLabels';
import { MARKET_RSS_FEED_URL } from '@/shared/config/rssFeed';

// sitemap·`/rss.xml`과 같은 이유로 force-dynamic + CDN 캐시다. 항목은 DB 목록과 sitemap 선언 목록에 달려 있어 빌드 시점에
// 굳히면 안 된다.
export const dynamic = 'force-dynamic';

/**
 * 시장 전용 RSS 2.0 피드: 미국·한국 증시 시황(개장 전, 마감), 주요 이슈, 시장 용어 해설. 색인 대상이고 sitemap에 선언된
 * 주소만 싣는다.
 */
export async function GET(request: Request): Promise<Response> {
    const aiHostRejection = rejectAiHost(request);
    if (aiHostRejection) return aiHostRejection;
    return buildMarketFeedResponse({
        selfUrl: MARKET_RSS_FEED_URL,
        title: `${MARKET_FEED_BRAND} ${MARKET_FEED_COPY.all.title}`,
        description: MARKET_FEED_COPY.all.description,
    });
}
