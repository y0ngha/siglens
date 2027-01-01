'use server';

import {
    peekBriefingCache,
    type MarketBriefingContext,
    type MarketSummaryData,
    type RunBriefingResult,
} from '@y0ngha/siglens-core';
import { resolveBriefingMarketContext } from '@/entities/market-expectations/api/resolveBriefingMarketContext';
import { marketDataProviderFor } from '@/shared/api/market/getMarketDataProvider';
import {
    takeVisitorTurn,
    type GenerationLease,
} from '@/shared/cache/generationSlot';
import { writeHubSsrSeed } from '@/shared/cache/hubSsrSeed';
import { hasBriefingSummary } from '@/shared/cache/usableBriefing';
import {
    dashboardScopeOf,
    isPageDashboardScopeId,
    type DashboardScope,
} from '@/shared/config/dashboardScope';
import { logActionError } from '@/shared/lib/logActionError';
import type {
    BriefingMarketContextOption,
    MarketBriefingActionResult,
} from '@/shared/lib/types';
import {
    marketBriefingSeedSurface,
    readMarketBriefingSeed,
} from '../api/briefingStaticCache';
import { generateMarketBriefing } from '../api/generateMarketBriefing';
import { readLatestMarketBriefing } from '../api/latestMarketBriefing';
import { marketBriefingSlot } from '../api/marketBriefingCooldown';
import { getCachedMarketSummary } from '../api/marketSummaryCache';
import { marketBriefingContextOf } from '../lib/marketBriefingContext';

/**
 * 브리핑을 만들고({@link generateMarketBriefing}), 실제로 생성됐으면(`done`) 페이지 peek가 키 miss 때 물러나는 seed도
 * 최신으로 둔다 — 크론이 생성할 때와 같다. 예외는 그대로 올려 액션의 catch가 `server_error`로 바꾸게 한다.
 *
 * 캐시 hit 경로도 이 함수를 지난다(`lease: null`). peek 직후 시간 버킷이 넘어가
 * runBriefing이 생성으로 바뀌는 드문 경우에도 그 본문이 기록되게 하려는 것이다.
 */
async function generateAndSeedBriefing(
    summary: MarketSummaryData,
    context: MarketBriefingContext,
    scope: DashboardScope,
    signal: AbortSignal | undefined,
    lease: GenerationLease | null,
    marketContext: BriefingMarketContextOption
): Promise<RunBriefingResult> {
    const result = await generateMarketBriefing(
        scope,
        summary,
        context,
        { signal, ...marketContext },
        lease
    );
    if (result.status === 'done') {
        await writeHubSsrSeed(
            marketBriefingSeedSurface(scope),
            result.briefing
        );
    }
    return result;
}

/**
 * 쿨다운 중 돌려줄 이미 만든 브리핑. 마지막 생성본(시각 포함)을 먼저, 없으면 SSR seed
 * (시각 없음 — `BriefingCard`는 빈 `generatedAt`이면 시각 행을 숨긴다)를 쓴다.
 */
async function readFallbackBriefing(
    scope: DashboardScope
): Promise<RunBriefingResult | null> {
    const latest = await readLatestMarketBriefing(scope);
    if (latest !== null) {
        return {
            status: 'cached',
            briefing: latest.briefing,
            generatedAt: latest.generatedAt,
        };
    }
    const seed = await readMarketBriefingSeed(scope);
    return seed === null
        ? null
        : { status: 'cached', briefing: seed, generatedAt: '' };
}

/**
 * briefing 클라 트리거. runBriefing(내부에서 summary 재조회 — redis HIT)의
 * cached/done 결과를 반환한다.
 *
 * **이 액션은 User-Agent를 읽지 않는다.** 봇인지는 분석 스트림 라우트가 정해 `cacheOnly`로 넘긴다
 * (`app/api/analysis/stream/route.ts`).
 *
 * `cacheOnly`면 캐시 → 마지막 생성본 → SSR seed 순으로 저장된 것을 주고 다시 만들지 않는다. 셋 다 없을 때만 아래 일반
 * 경로(생성 슬롯 포함)로 만든다 — 크롤러가 보는 페이지가 계속 비지 않게. 봇에게 따로 만든 차단 안내문은 돌려주지 않는다 — 예전에 그 문구가 `/market` 렌더에 색인됐다
 * (2026-09-17 운영 렌더 감사). 저장된 브리핑이 있으면 봇도 사람과 같은 본문을 받는다.
 *
 * 일반 경로는 키 miss일 때 시장별 1시간 생성 슬롯(`marketBriefingCooldown` — 크론과 같은 키)을 잡은 호출만
 * 생성한다. core 캐시 키(시각 버킷 + 모델 + **시세 해시**)가 장중 요약이 갱신될 때마다(미국 1분·한국 5분) 갈려, 슬롯이
 * 없으면 방문자가 거의 매분 LLM 호출을 일으킨다(2026-10 비용 감사). 못 잡은 호출은 마지막 생성본
 * (`latestMarketBriefing`) → SSR seed 순으로 이미 만든 브리핑을 돌려준다. 둘 다 없는 콜드 스타트면 끝난 생성의 쿨다운만
 * 남은 슬롯을 넘겨받아 만든다 — 빈 카드보다 낫고, 생성되는 순간 마지막 생성본이 채워진다. 누가 만드는 중이면 core가 합쳐
 * 주는 그 결과를 받고, 실패 뒤의 대기 중이면 만들지 않고 오류를 준다(`takeVisitorTurn`).
 *
 * runBriefing 결과는 `cached`|`done`뿐이라(core `RunBriefingResult`) 다이제스트처럼
 * "던지지 않았지만 생성도 안 한" 상태를 따로 슬롯 반환할 필요가 없다.
 */
export async function submitMarketBriefingAction(
    /**
     * 롤링 배포 호환 기본값.
     *
     * ASG 갱신은 구·신 인스턴스를 최대 30분 함께 띄우고, Next의 Server Action id는
     * 파일 경로 + export 이름에서 나오므로 **옛 번들이 보낸 인자 없는 호출이 새 구현에
     * 그대로 도달한다.** 기본값이 없으면 그 호출이 `server_error`가 되어 `/market`에
     * 빨간 오류 배너가 뜬다 — 배포 중 30분 동안, 사이트에서 가장 트래픽이 많은 페이지에서.
     * 한 릴리스 뒤에 기본값을 떼고 필수 인자로 좁힌다.
     */
    scope: string = 'us',
    signal?: AbortSignal,
    cacheOnly: boolean = false
): Promise<MarketBriefingActionResult> {
    try {
        // 직렬화를 건너온 값이라 런타임에서 좁힌다.
        if (!isPageDashboardScopeId(scope)) {
            console.error('[submitMarketBriefingAction] unknown scope:', scope);
            return { ok: false, error: 'server_error' };
        }
        const resolved = dashboardScopeOf(scope);
        const summary = await getCachedMarketSummary(
            marketDataProviderFor(resolved.id),
            resolved
        );
        // context는 캐시 키에 접혀 들어간다 — peek 경로와 **같은 헬퍼**로 조립해야
        // 두 키가 일치한다(marketBriefingContextOf JSDoc).
        const context = marketBriefingContextOf(resolved, summary);
        // 캐시 hit은 생성이 아니므로 슬롯을 건드리지 않는다. 값은 runBriefing의 cached
        // 경로로 받는다 — peek는 본문만 주고 생성 시각을 주지 않는다.
        // 시장 기대 옵션도 키에 접힌다 — peek와 run이 **같은 값**을 받아야 한다.
        const marketContext = await resolveBriefingMarketContext();
        const peeked = await peekBriefingCache(
            summary,
            context,
            undefined,
            marketContext
        );
        // 요약이 빈 브리핑이 캐시에 있으면 없는 것으로 본다.
        const cached =
            peeked !== null && hasBriefingSummary(peeked) ? peeked : null;
        if (cacheOnly) {
            // 저장된 것이 있으면 runBriefing을 부르지 않는다 — peek 직후 시간 버킷이 넘어가면 생성으로 바뀐다. 대신 생성 시각은 모른다.
            const stored =
                cached === null
                    ? await readFallbackBriefing(resolved)
                    : ({
                          status: 'cached',
                          briefing: cached,
                          generatedAt: '',
                      } as const);
            if (stored !== null)
                return { briefing: stored, scope: resolved.id };
        }
        const turn =
            cached === null
                ? await takeVisitorTurn(marketBriefingSlot, resolved.id, () =>
                      readFallbackBriefing(resolved)
                  )
                : null;
        if (turn?.kind === 'stored') {
            return turn.saved === null
                ? { ok: false, error: 'server_error' }
                : { briefing: turn.saved, scope: resolved.id };
        }
        try {
            const briefing = await generateAndSeedBriefing(
                summary,
                context,
                resolved,
                signal,
                turn?.kind === 'generate' ? turn.lease : null,
                marketContext
            );
            return { briefing, scope: resolved.id };
        } catch (error) {
            // 만들지 못했으면 이미 있는 브리핑이 오류보다 낫다. 없으면 바깥 catch가 기록한다.
            const saved = await readFallbackBriefing(resolved);
            if (saved === null) throw error;
            logActionError(
                '[submitMarketBriefingAction] failed, serving saved briefing:',
                error
            );
            return { briefing: saved, scope: resolved.id };
        }
    } catch (e) {
        logActionError('[submitMarketBriefingAction] failed:', e);
        return { ok: false, error: 'server_error' };
    }
}
