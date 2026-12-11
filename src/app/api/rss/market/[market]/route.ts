import { NextResponse } from 'next/server';
import { rejectAiHost } from '@/app/api/_shared/aiHostGuard';
import {
    buildMarketFeedResponse,
    MARKET_FEED_BRAND,
} from '@/app/api/rss/_lib/marketFeedResponse';
import { MARKET_FEED_COPY } from '@/app/api/rss/marketFeedLabels';
import { marketRssFeedPath } from '@/shared/config/rssFeed';
import {
    MARKET_ARTICLE_MARKET_VALUES,
    type MarketArticleMarketValue,
} from '@/shared/db/constants';
import { SITE_URL } from '@/shared/lib/seo';

export const dynamic = 'force-dynamic';

function isMarket(value: string): value is MarketArticleMarketValue {
    return (MARKET_ARTICLE_MARKET_VALUES as readonly string[]).includes(value);
}

interface MarketFeedRouteProps {
    readonly params: Promise<{ market: string }>;
}

/**
 * 한 시장의 시황과 이슈만 모은 RSS 피드(`/rss/market-us.xml`, `/rss/market-kr.xml`). 전체 피드(`/rss/market.xml`)에서 그 시장의 글과 이슈만
 * 거른 것이다. 모르는 시장은 404다.
 */
export async function GET(
    request: Request,
    { params }: MarketFeedRouteProps
): Promise<Response> {
    const aiHostRejection = rejectAiHost(request);
    if (aiHostRejection) return aiHostRejection;
    const { market } = await params;
    if (!isMarket(market)) return new NextResponse(null, { status: 404 });
    const copy = MARKET_FEED_COPY[market];
    return buildMarketFeedResponse({
        selfUrl: `${SITE_URL}${marketRssFeedPath(market)}`,
        title: `${MARKET_FEED_BRAND} ${copy.title}`,
        description: copy.description,
        market,
    });
}
