import 'server-only';
import {
    type MarketBriefingResponse,
    type MarketSummaryData,
    peekBriefingCache,
} from '@y0ngha/siglens-core';
import { resolveBriefingMarketContext } from '@/entities/market-expectations/api/resolveBriefingMarketContext';
import { cacheNonNull } from '@/shared/cache/cacheNonNull';
import { readHubSsrSeed } from '@/shared/cache/hubSsrSeed';
import { hasBriefingSummary } from '@/shared/cache/usableBriefing';
import type { DashboardScope } from '@/shared/config/dashboardScope';
import { SECONDS_PER_HOUR } from '@/shared/config/time';
import { marketBriefingContextOf } from '../lib/marketBriefingContext';

/**
 * 프리웜이 쓰고 이 모듈이 읽는 SSR seed의 키. **시장별로 갈라야 한다** — 한 키를
 * 공유하면 먼저 구워진 쪽 브리핑이 다른 시장 페이지에 그대로 나간다(이 파일의
 * `unstable_cache` 키가 `scope.id`를 포함하는 이유와 같다).
 */
export function marketBriefingSeedSurface(scope: DashboardScope): string {
    return `market-briefing:${scope.id}`;
}

/**
 * `peekBriefingStatic`의 시장별 캐시 태그. 무효화하는 쪽(허브 프리웜 등)은 반드시 이
 * 빌더를 써야 한다 — 따로 철자하면 한쪽만 바뀌는 순간 무효화가 빗나가 ISR이 stale하게 남는다.
 */
export function marketBriefingCacheTag(scope: DashboardScope): string {
    return `market:briefing:${scope.id}`;
}

/** 프리웜·방문자 생성이 남긴 SSR seed. 요약이 빈 브리핑은 없는 것으로 본다. */
export async function readMarketBriefingSeed(
    scope: DashboardScope
): Promise<MarketBriefingResponse | null> {
    const seed = await readHubSsrSeed<MarketBriefingResponse>(
        marketBriefingSeedSurface(scope)
    );
    return hasBriefingSummary(seed) ? seed : null;
}

/**
 * ISR static-safe peek of the cached briefing. core peekBriefingCache(읽기전용)를 Next
 * data cache로 감싼다. 키는 date-hour(매시 자연 무효화)로 충분 — 같은 시간대면 같은
 * cached briefing. revalidate=1h, `market:briefing:<scopeId>` tag.
 * 태그는 summary/sector와 분리한다(공유 시 한 무효화가 셋 다 날리는 blast-radius 방지).
 */
export function peekBriefingStatic(
    summary: MarketSummaryData,
    dateHour: string,
    scope: DashboardScope
): Promise<MarketBriefingResponse | null> {
    // core 캐시 키에 접히는 context — 쓰기 경로(submitMarketBriefingAction)와
    // **같은 헬퍼**로 만들어야 peek이 실제로 쓰인 키를 읽는다.
    const context = marketBriefingContextOf(scope, summary);
    // `cacheNonNull` — miss(`null`)는 캐시하지 않고 SSR miss로 표시한다(허브 프리웜이
    // 값이 생긴 걸 확인하면 태그를 턴다). `macroBriefingStaticCache`와 같은 처방.
    return cacheNonNull(
        async () => {
            // core 캐시 키는 시세에서 파생돼 갱신마다 바뀐다. 프리웜이 쓴 값을 여기서
            // 같은 키로 다시 읽을 보장이 없어(실측: 15분 뒤 miss) SSR seed로 물러난다.
            // 시장 기대 옵션은 쓰기 경로(액션·프리웜)와 같은 값이어야 같은 키를 읽는다. 이 콜백은 캐시 안이라 읽기가 ISR을 동적으로 만들지 않는다.
            const cached = await peekBriefingCache(
                summary,
                context,
                undefined,
                await resolveBriefingMarketContext()
            );
            // 요약이 빈 브리핑은 없는 것으로 본다.
            if (cached !== null && hasBriefingSummary(cached)) return cached;
            return readMarketBriefingSeed(scope);
        },
        // `scope`가 키에 **반드시** 있어야 한다. 예전 키는 `dateHour` 하나뿐이라
        // 미국·한국이 같은 시간대에 같은 엔트리를 공유했다 — 먼저 렌더된 쪽의
        // 브리핑이 다른 시장 페이지에 그대로 나간다.
        // 시장 기대 옵션(스위치·값)은 키에 없다: 키에 넣으려면 캐시 밖에서 읽어야 하는데 그러면 ISR이 동적으로 뒤집힌다. 그래서
        // 스위치를 켜거나 끄거나 시장 기대 값이 바뀌어도 이 엔트리는 최대 `revalidate`(1시간) 동안 이전 상태로 남는다.
        // 쓰기 경로의 core 캐시 키는 값을 접으므로 다음 생성부터 바로 반영되고, 이 peek은 시간 버킷이 넘어가면 따라온다.
        ['briefing-peek-static', scope.id, dateHour],
        { revalidate: SECONDS_PER_HOUR, tags: [marketBriefingCacheTag(scope)] }
    );
}
