import 'server-only';
import { loadMarketHubItemsStatic } from '@/entities/market-article/api/loadMarketHubItems';
import type { MarketArticleListItem } from '@/entities/market-article/model';
import { isOfflineBuild } from '@/shared/api/offlineBuild';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { selectRecentSessionReports } from './homeMarketReports';

export interface HomeMarketReportsData {
    readonly us: readonly MarketArticleListItem[];
    readonly kr: readonly MarketArticleListItem[];
}

const EMPTY_HOME_MARKET_REPORTS: HomeMarketReportsData = { us: [], kr: [] };

/**
 * 홈 "시황" 구역 데이터 — 시장별 최근 세션의 장 시작 전·장 마감 글. 새 외부 호출을 만들지 않는다: `/market/daily` 허브와 같은
 * `unstable_cache` 항목(`loadMarketHubItemsStatic`)을 읽으므로 ISR 렌더 중 I/O가 캐시 밖으로 새지 않는다.
 *
 * 던지지 않는다. 일부 목록을 못 읽었으면(`degraded`) 읽은 만큼으로 서되 이 렌더의 재생성 주기를 짧게 건다 — 한쪽 시장이
 * 빠진 홈이 1시간 굳지 않게 한다.
 */
export async function loadHomeMarketReports(): Promise<HomeMarketReportsData> {
    if (isOfflineBuild()) return EMPTY_HOME_MARKET_REPORTS;
    const [us, kr] = await Promise.all([
        loadMarketHubItemsStatic('us'),
        loadMarketHubItemsStatic('kr'),
    ]);
    if (us.status === 'degraded' || kr.status === 'degraded')
        await shortenRevalidateForRuntimeDegrade();
    return {
        us: selectRecentSessionReports(us.items),
        kr: selectRecentSessionReports(kr.items),
    };
}
