import { rssMarketSurface } from '@/entities/rss-feed/model';
import {
    KR_DASHBOARD_SCOPE,
    US_DASHBOARD_SCOPE,
} from '@/shared/config/dashboardScope';
import {
    isMarketReportEnabled,
    isMarketReportKrEnabled,
} from '@/shared/config/marketArticle';

/**
 * `/rss.xml`에서 뺄 시장 브리핑 허브 항목의 표면.
 *
 * 시장 글(`/market/daily/*`)이 켜진 시장은 글이 그날의 시황을 더 자세히 싣고 시장 전용 피드(`/rss/market.xml`)가 구독 경로가
 * 되므로, 같은 시장의 허브 브리핑(`/market`, `/market/kr`)을 `/rss.xml`에서 빼 구독자가 같은 소식을 두 번 받지 않게 한다.
 * 스위치가 꺼진 시장은 글이 없어 그 허브 브리핑이 유일한 시황 항목이므로 그대로 둔다. 미국은 `MARKET_REPORT_ENABLED`(기본 켜짐),
 * 한국은 `MARKET_REPORT_KR_ENABLED`(기본 꺼짐)를 따른다 — 호출 시점의 환경 값이다.
 */
export function supersededHubSurfaces(): ReadonlySet<string> {
    return new Set([
        ...(isMarketReportEnabled()
            ? [rssMarketSurface(US_DASHBOARD_SCOPE.id)]
            : []),
        ...(isMarketReportKrEnabled()
            ? [rssMarketSurface(KR_DASHBOARD_SCOPE.id)]
            : []),
    ]);
}
