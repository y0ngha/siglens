import { readFmpConfig } from '@y0ngha/siglens-core';
import { FmpHttpError } from '@/shared/api/fmp/FmpHttpError';
import { waitForFmpSlot } from '@/shared/api/fmp/fmpRateLimiter';
import {
    FMP_RENDER_FETCH_TIMEOUT_MS,
    FMP_RENDER_RETRY,
    FMP_TRANSIENT_RETRY,
    isFmpTransientError,
} from '@/shared/api/fmp/fmpRetry';
import { logFmpPaymentRequiredError } from '@/shared/api/fmp/fmpUserMessage';
import {
    assertFmpAvailableAtBuild,
    assertOnline,
    isBuildPhase,
    OFFLINE_BUILD_SERVICE,
    tripFmpBuildBreaker,
} from '@/shared/api/offlineBuild';
import { toFmpSymbol } from '@/shared/lib/fmpSymbol';
import { isRenderBudgetActive } from '@/shared/lib/renderBudget';
import { withRetry } from '@/shared/lib/withRetry';

/** Base URL for all FMP `/stable/*` endpoints. */
export const FMP_STABLE_BASE = 'https://financialmodelingprep.com/stable';

/** Timeout for FMP fetch calls outside a page render (ms). Render path: `FMP_RENDER_FETCH_TIMEOUT_MS`. */
const FMP_FETCH_TIMEOUT_MS = 10_000;

/**
 * Parse the `Retry-After` response header value (seconds as integer).
 * Returns null if the header is absent, non-numeric, zero, or negative.
 */
function parseRetryAfterSeconds(header: string | null): number | null {
    if (header === null) return null;
    const seconds = Number(header);
    return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

/** `fmpGet` 호출 옵션. 생략하면 기존 동작(배치·렌더 재시도 정책)이다. */
export interface FmpGetOptions {
    /**
     * `false`면 일시 오류(429·5xx·네트워크·timeout)도 **재시도하지 않고** 한 번만 보낸다 — 호출부가 HTTP 시도 수 자체를
     * 페이싱으로 묶어야 할 때 쓴다(cusip-map: 내부 재시도는 페이서가 세지 못한 요청을 더 보낸다). 기본 `true`.
     */
    retryTransient?: boolean;
}

/**
 * GET FMP /stable/<path>; appends apikey automatically.
 *
 * Transient errors (429, 5xx, network failures, timeouts) are retried up to 3
 * times with exponential backoff. Inside a page render (`runWithRenderBudget`,
 * entered by the render cache wrappers such as `staticSymbolCache`) the short
 * `FMP_RENDER_RETRY` budget applies instead — 1 retry, 3s per attempt — so a
 * slow FMP degrades the page instead of stalling the ISR render for up to a
 * minute. `options.retryTransient: false` sends exactly one attempt (callers
 * that pace their own HTTP attempts). Non-transient 4xx errors are thrown
 * immediately as `FmpHttpError`. `readFmpConfig()` and `URLSearchParams` run
 * once per call — only `fetch()` is inside the retry loop so each attempt gets
 * a fresh `AbortSignal` timeout.
 *
 * Every HTTP attempt first takes a slot from the process-wide FMP rate limiter
 * (`waitForFmpSlot`). The first slot is taken before the retry loop starts, so
 * waiting for it does not eat the retry budget, and the fetch timeout starts
 * only once the request is sent.
 *
 * During `next build` the retry loop is skipped and a build-wide breaker opens
 * on the first transient failure (`FMP_AT_BUILD` policy, see `offlineBuild.ts`)
 * — a single 429 retry chain is enough to push a page past Next's 60s
 * prerender timeout and fail the whole build.
 *
 * Always `cache: 'no-store'` — FMP responses are cached only in Redis
 * (`getOrSetCache`) by the callers. There used to be a `revalidate` option
 * that opted into the Next data cache under that Redis layer; it was removed
 * because Next serves a *stale* data-cache entry and refreshes it in the
 * background, so every Redis refill outside a render (cron prewarm, server
 * actions, calendar ingest) re-stored yesterday's response. The economic
 * calendar showed it: hourly ingests changed rows only once or twice a day,
 * landing released `actual` values 6–11 h late. Inside `unstable_cache` the
 * option was ignored anyway (Next forces no-store there), so render paths
 * lose nothing, and a no-store fetch inside `unstable_cache` does not make an
 * ISR page dynamic. Do not call `fmpGet` bare in a page render — wrap it in
 * `unstable_cache` (`staticSymbolCache`), or the page turns dynamic.
 */
export async function fmpGet<T>(
    path: string,
    query: Record<string, string> = {},
    options: FmpGetOptions = {}
): Promise<T> {
    assertOnline(OFFLINE_BUILD_SERVICE.FMP, path);
    assertFmpAvailableAtBuild(path);
    const { apiKey } = readFmpConfig();
    // Normalize the ticker to FMP notation (e.g. BRK.B → BRK-B) so dual-class
    // shares resolve. Cache keys upstream still use the app symbol; only the
    // outbound FMP request is rewritten. Non-aliased symbols pass through.
    const normalized =
        query.symbol !== undefined
            ? { ...query, symbol: toFmpSymbol(query.symbol) }
            : query;
    const params = new URLSearchParams({ ...normalized, apikey: apiKey });
    // 호출 시점의 비동기 컨텍스트로 한 번 정한다 — 재시도도 같은 예산을 쓴다.
    const inRender = isRenderBudgetActive();
    const timeoutMs = inRender
        ? FMP_RENDER_FETCH_TIMEOUT_MS
        : FMP_FETCH_TIMEOUT_MS;

    const slot = { held: false };
    const takeSlot = async (): Promise<void> => {
        await waitForFmpSlot();
        slot.held = true;
    };

    const fetchOnce = async (): Promise<T> => {
        // 첫 시도의 자리는 재시도 예산이 시작되기 전에 받아 둔다. 재시도는 여기서 새로 받는다.
        if (!slot.held) await takeSlot();
        slot.held = false;
        const res = await fetch(
            `${FMP_STABLE_BASE}/${path}?${params.toString()}`,
            {
                cache: 'no-store',
                signal: AbortSignal.timeout(timeoutMs),
            }
        );
        if (!res.ok) {
            const retryAfter = parseRetryAfterSeconds(
                res.headers.get('Retry-After')
            );
            // 정규화 전 원본 심볼을 실어 보낸다 — 로그에서 심볼 귀속이 되어야
            // 402 같은 심볼 국소 오류를 실제로 조치할 수 있다(FmpHttpError 주석 참조).
            //
            // `symbols`(복수) 폴백이 필요한 이유: FMP 뉴스 엔드포인트(news/stock,
            // news/crypto)는 파라미터명이 `symbols`다. pre-warm이 뉴스를 적재하게
            // 되면서 이 경로가 밤마다 심볼당 1회(유니버스 295개 → ~300회) 불리는데, 폴백이 없으면 하필 그 호출만
            // 귀속이 안 돼 `FMP news/crypto 402`처럼 조치 불가능한 형태로 남는다.
            const error = new FmpHttpError(
                path,
                res.status,
                retryAfter,
                query.symbol ?? query.symbols
            );
            logFmpPaymentRequiredError(error);
            throw error;
        }
        // Malformation surfaces as TypeError in the adapter mapper, not silently.
        return (await res.json()) as T;
    };

    if (!isBuildPhase()) {
        if (options.retryTransient === false) return fetchOnce();
        await takeSlot();
        return withRetry(
            fetchOnce,
            inRender ? FMP_RENDER_RETRY : FMP_TRANSIENT_RETRY
        );
    }
    try {
        return await fetchOnce();
    } catch (error) {
        if (isFmpTransientError(error)) tripFmpBuildBreaker(path, error);
        throw error;
    }
}
