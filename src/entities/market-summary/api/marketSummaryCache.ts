import 'server-only';
import {
    type MarketDataProvider,
    type MarketSummaryData,
    type Timeframe,
    getMarketSummary,
} from '@y0ngha/siglens-core';
import { cache } from 'react';
import { dashboardCacheTtlSeconds } from '@/shared/api/market/dashboardCacheTtl';
import { createCacheConfigFingerprint } from '@/shared/cache/configFingerprint';
import { getOrSetCache } from '@/shared/cache/getOrSetCache';
import type { DashboardScope } from '@/shared/config/dashboardScope';
import { SECONDS_PER_MINUTE } from '@/shared/config/time';
import { shouldCacheMarketSummary } from '../lib/shouldCacheMarketSummary';
import { overlayKrSummary } from './krSummaryOverlay';
import {
    closedUsSession,
    overlayOfficialClose,
    type ClosedUsSession,
    type SettledSummary,
} from './officialSummaryClose';

/**
 * 저장하는 값을 만드는 방식의 판. 올리면 옛 코드가 쓴 엔트리를 읽지 않는다. 2: 마감 뒤 미국 지수·섹터를 공식 종가로
 * 덮고(옛 엔트리는 마감 직전에 멈춘 FMP 값이 다음 개장까지 남는다) 한국의 원/달러를 서울 마감 기준으로 맞춘다. 확정 여부(`settled`)도 함께
 * 저장한다. 3: 마감 뒤 코스피·코스닥을 공식 종가로 덮고(옛 엔트리는 20분 늦은 야후 값이 다음 개장까지 남는다) 덮기 전
 * 요약(`provider`)도 함께 저장한다.
 */
const SUMMARY_VALUES_VERSION = 3;

/**
 * config(지수+섹터 ETF 목록) fingerprint — cache 키에 박아 config 변경 시 캐시를
 * 자동 무효화한다. static cache(marketSummaryStaticCache)도 **이 상수를 import해**
 * 동일 fingerprint를 공유하므로, 직렬화 포맷이 한쪽에서만 바뀌어 키가 어긋나는 일이 없다.
 *
 * Redis 키 누적: config가 바뀌면 새 fingerprint 키가 생기고 옛 키는 그대로 남지만,
 * 모든 엔트리에 TTL(`dashboardCacheTtlSeconds`, 최대 24h)이 있어 자연 만료된다 —
 * 별도 정리 메커니즘 불필요. (config 변경은 배포 단위로 드물어 누적량도 미미.)
 */
export function marketSummaryConfigFingerprint(scope: DashboardScope): string {
    return createCacheConfigFingerprint(
        JSON.stringify({
            valuesVersion: SUMMARY_VALUES_VERSION,
            marketIndices: scope.indices,
            sectorEtfs: scope.sectorEtfs,
        })
    );
}

/**
 * scope.id를 키에 직접 넣는다. fingerprint만으로도 두 시장이 갈리기는 하지만,
 * Redis를 눈으로 훑을 때 `market:summary:kr:…`이 보이는 편이 운영에서 훨씬 낫다.
 */
function marketSummaryCacheKey(scope: DashboardScope): string {
    return `market:summary:${scope.id}:${marketSummaryConfigFingerprint(scope)}`;
}

/** 확정하지 못한 값의 TTL(10분). 다음 개장까지 두면 마감 직전에 멈춘 값이 밤새 남는다. */
const UNSETTLED_RETRY_SECONDS = 10 * SECONDS_PER_MINUTE;

/** 시장 요약은 bars 일봉 TTL 정책을 재사용 — 실제 timeframe과 무관한 placeholder. */
const SUMMARY_TTL_TIMEFRAME = '1Day' as const satisfies Timeframe;

/** Redis 엔트리: 확정한 요약과, 덮기 전 공급자 요약(`getCachedProviderSummary`). */
interface SummaryEntry extends SettledSummary {
    provider: MarketSummaryData;
}

/** 공급자 시세를 시황 글과 같은 기준으로 확정한다. 확정할 것이 없는 시장·시각이면 그대로다. */
async function settleSummary(
    scope: DashboardScope,
    summary: MarketSummaryData,
    closed: ClosedUsSession | null,
    now: Date
): Promise<SettledSummary> {
    if (scope.id === 'kr') return overlayKrSummary(summary, now);
    if (closed !== null && closed.secondsUntilOfficial === undefined)
        return overlayOfficialClose(summary, closed.closeAtMs, now);
    return { summary, settled: true };
}

/**
 * 대시보드 시장 요약(지수 + 섹터 ETF 현재 시세)을 cache→provider로 가져온다.
 *
 * 캐시 레이어:
 *   1. React.cache — 요청 내 dedup.
 *   2. Upstash Redis — cross-request. TTL은 bars와 동일한 개장-경계 정책을 재사용:
 *      `dashboardCacheTtlSeconds`(장중 1분 / 장외·주말 min(24h, 다음 개장까지),
 *      한국은 하한 5분이고, 마감 직후 지연 시세가 따라올 때까지는 장외에도 5분).
 *      이 정책은 timeframe과 무관하므로 placeholder('1Day')를 전달한다. getOrSetCache가
 *      get→fetch→set과 Redis 미설정/장애 시 graceful fallback을 담당한다.
 *
 * **마감 뒤(미국만)**: 마감 뒤 `OFFICIAL_CLOSE_DELAY_MINUTES`까지는 종가가 굳지 않아 그 시각에 만료되게 TTL을 줄이고,
 * 그 뒤(저녁·주말·개장 전)에는 지수·섹터 행을 Yahoo 공식 종가로 덮는다(`officialSummaryClose`). 지수 하나라도 못 덮었으면
 * `UNSETTLED_RETRY_SECONDS`만 두고 다시 읽는다. 장중은 그대로다.
 *
 * **한국**(`krSummaryOverlay`): 원/달러는 서울 장 마감(15:30 KST) 기준 등락률로 바꾸고, 정규장이 닫혀 있으면 코스피·코스닥을
 * 네이버의 공식 종가로 덮는다. 하나라도 못 바꿨으면 마찬가지로 다시 읽는다.
 *
 * quote가 0인 종목이 하나라도 있는 번들(부분 실패 포함)은 캐시하지 않는다
 * (`allQuotesPresent` 가드) — transient 장애를 TTL 동안 굳히지 않도록(barsDataCache
 * 빈봉 caution과 동일). 0은 FMP fetch 실패 신호이며, 클라이언트는 같은 기준으로
 * "데이터 일부 로드 실패" 안내를 띄운다(`hasMissingQuotes` 참조).
 */
const readSummaryEntry = cache(
    async (
        provider: MarketDataProvider,
        scope: DashboardScope
    ): Promise<SummaryEntry> => {
        const now = new Date();
        const ttl = dashboardCacheTtlSeconds(
            scope.id,
            SUMMARY_TTL_TIMEFRAME,
            now
        );
        const closed = closedUsSession(scope.id, now);
        return getOrSetCache<SummaryEntry>(
            marketSummaryCacheKey(scope),
            ({ settled }) =>
                Math.min(
                    ttl,
                    settled
                        ? (closed?.secondsUntilOfficial ?? ttl)
                        : UNSETTLED_RETRY_SECONDS
                ),
            async () => {
                const quoted = await getMarketSummary(
                    provider,
                    [...scope.indices],
                    [...scope.sectorEtfs]
                );
                const settled = await settleSummary(scope, quoted, closed, now);
                return { ...settled, provider: quoted };
            },
            value => shouldCacheMarketSummary(scope, value.summary)
        );
    }
);

/** 사이트가 쓰는 시장 요약. 시황 글과 같은 기준으로 확정한 값이다. */
export async function getCachedMarketSummary(
    provider: MarketDataProvider,
    scope: DashboardScope
): Promise<MarketSummaryData> {
    const { summary } = await readSummaryEntry(provider, scope);
    return summary;
}

/**
 * 덮기 전의 공급자 요약. 덮는 값의 출처(미국은 Yahoo, 한국은 네이버)는 재배포 약관이 없어, 공개 API의 전체 출시 상태
 * (`allowUnofficialSources: false`)는 이 값을 내보낸다. 같은 엔트리를 읽으므로 공급자 호출이 늘지 않는다.
 */
export async function getCachedProviderSummary(
    provider: MarketDataProvider,
    scope: DashboardScope
): Promise<MarketSummaryData> {
    const entry = await readSummaryEntry(provider, scope);
    return entry.provider;
}
