/**
 * 섹터·타임프레임 선택을 URL 쿼리로 옮기는 순수 헬퍼.
 */
import type { DashboardTimeframe } from '@y0ngha/siglens-core';
import { DEFAULT_DASHBOARD_TIMEFRAME } from '@/shared/config/dashboard-tickers';

const SECTOR_PARAM = 'sector';
const TIMEFRAME_PARAM = 'timeframe';

interface SectorSignalSelection {
    sector: string;
    timeframe: DashboardTimeframe;
}

/**
 * 현재 쿼리에서 섹터·타임프레임만 갱신한 쿼리 문자열(`?` 없이).
 *
 * 섹터는 고른 그대로 늘 적는다 — 쿼리 없는 주소가 여는 섹터는 그때 종목이 있는 곳이라 날마다 다르다(`openingSector`). 빼면 보던
 * 섹터로 저장하거나 공유한 주소가 다음 날 다른 섹터를 연다. 타임프레임은 기본값이면 지워 URL을 짧게 유지하고, utm 같은 다른 쿼리는
 * 그대로 보존한다.
 */
export function buildSectorSignalQuery(
    currentSearch: string,
    { sector, timeframe }: SectorSignalSelection
): string {
    const params = new URLSearchParams(currentSearch);
    params.set(SECTOR_PARAM, sector);
    if (timeframe === DEFAULT_DASHBOARD_TIMEFRAME)
        params.delete(TIMEFRAME_PARAM);
    else params.set(TIMEFRAME_PARAM, timeframe);
    return params.toString();
}
