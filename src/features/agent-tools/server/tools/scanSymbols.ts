import 'server-only';
import { fetchBarsWithIndicators, type Timeframe } from '@y0ngha/siglens-core';
import { staleKrListingDate } from '@/entities/ticker/lib/freshness';
import { resolveAssetLookup } from '@/entities/ticker/server/resolveAssetInfo';
import { loadWatchlistNewestFirst } from '@/entities/watchlist/server/loadWatchlistNewestFirst';
import { barClockAt } from '@/features/agent-tools/lib/barRelations';
import {
    computeScanMetrics,
    formatScanLine,
    rankScanRows,
    SCAN_COLUMNS_NOTE,
    SCAN_DEFAULT_SORT,
    SCAN_SORT_BASIS,
    SCAN_SORT_KEYS,
    scanRanking,
    type ScanRow,
    type ScanSortKey,
} from '@/features/agent-tools/lib/scanRows';
import {
    fixedUniverseSymbols,
    isScanUniverse,
    normalizeCustomSymbols,
    SCAN_CUSTOM_MAX,
    SCAN_MAX_SYMBOLS,
    SCAN_WATCHLIST_MAX,
    type ScanUniverse,
} from '@/features/agent-tools/lib/scanUniverse';
import type { ToolExecutor } from '@/features/agent-tools/model';
import { boundedStep } from '@/features/agent-tools/server/boundedStep';
import { toolMarketOf } from '@/features/agent-tools/server/toolMarket';
import { TIMEFRAME_ENUM } from '@/features/agent-tools/spec/toolSchema';
import { getCachedMarketDataProvider } from '@/shared/api/market/getCachedMarketDataProvider';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import { MS_PER_SECOND } from '@/shared/config/time';
import { isGuestSubject } from '@/shared/lib/guestSubject';
import { logToolDegrade } from '@/shared/lib/logToolDegrade';
import { withConcurrencyLimit } from '@/shared/lib/withConcurrencyLimit';
import { withTimeout } from '@/shared/lib/withTimeout';

const TOOL = 'scan_symbols';
const SOURCE =
    'SIGLENS bars and indicators (same cached series and core functions as get_bars_indicators)';

/**
 * 동시에 시작하는 읽기 수(SERVER.md#CC-1). 종목별 시간 초과(`withTimeout`)는 읽기를 **취소하지 못한다**: core의
 * `fetchBarsWithIndicators`가 `AbortSignal`을 받지 않아 넘긴 읽기는 뒤에서 마저 돈다. 그래서 시간 초과가 나면 자리가
 * 먼저 풀려 다음 종목이 시작되므로, 동시에 **실행 중인** 읽기는 6개를 넘을 수 있다. 상한은 전체 시간 예산이다: 예산이
 * 지나면 새 읽기를 시작하지 않으므로 한 자리당 최대 `ceil(TOTAL_BUDGET_MS / PER_SYMBOL_TIMEOUT_MS)`개가 겹친다.
 * 읽기를 끝까지 기다리지 않는 이유는 느린 종목 하나가 응답 전체를 붙잡지 않게 하려는 것이고, 넘긴 읽기는 캐시를 채워 다음
 * 스캔을 따뜻하게 한다. 봉은 종목별 공유 캐시(과거 일봉 + 60초 오늘 봉)를 거치므로 따뜻한 캐시에서는 외부 요청이 거의
 * 없다. 이 값은 차가운 캐시의 동시 공급자 요청을 줄일 뿐 엄밀한 상한이 아니다(`get_my_watchlist`의 시세 읽기는 5개).
 */
const SCAN_CONCURRENCY = 6;

/**
 * 시간 예산(SERVER.md#CC-7): 스캔 전체 24초 — core `TOOL_TIMEOUT_MS.cached`(30초) 안이다. 예산이 지나면 아직 시작하지
 * 않은 종목은 읽지 않고 `timeout`으로 돌리고, 이미 읽는 중인 종목은 남은 예산까지만 기다린다. 넘긴 읽기는 뒤에서 마저
 * 돌아 캐시를 채우므로 같은 스캔을 다시 하면 대부분 따뜻하다.
 */
const TOTAL_BUDGET_MS = 24_000;
/**
 * 관심종목 읽기를 기다리는 최대 시간. 한 회원의 행만 읽는 DB 조회라 짧게 잡는다. 스캔 예산보다 먼저 쓰는 시간이라 둘을 더해
 * 27초로 core 도구 제한 안에 둔다. 이 목록 없이는 스캔할 수 없어 넘기면 읽지 못했다고 답한다.
 */
const WATCHLIST_TIMEOUT_MS = 3 * MS_PER_SECOND;
/** 종목 하나를 기다리는 최대 시간. 차가운 캐시의 FMP 재시도 사다리(10·15·20초)를 다 기다리지 않는다. */
const PER_SYMBOL_TIMEOUT_MS = 10_000;

/** 결과에 이유까지 나열하는 실패 종목 수. 넘는 만큼은 개수만 싣는다. */
const ERRORS_LISTED_MAX = 15;

type ScanFailure = 'no_data' | 'stale_listing' | 'timeout' | 'failed';

type SymbolOutcome =
    | { ok: true; row: ScanRow }
    | { ok: false; symbol: string; reason: ScanFailure };

const fail = (symbol: string, reason: ScanFailure): SymbolOutcome => ({
    ok: false,
    symbol,
    reason,
});

/** 종목 하나의 봉·지표를 읽어 스캔 한 줄을 만든다. 던지지 않는다. */
async function readSymbol(
    symbol: string,
    timeframe: Timeframe,
    now: Date
): Promise<SymbolOutcome> {
    try {
        const lookup = await resolveAssetLookup(symbol, TOOL);
        const { asset } = lookup;
        const market = toolMarketOf(symbol, lookup);
        if (market === null) return fail(symbol, 'failed');
        const { profile } = market;
        const session = sessionSpecFor(profile);
        // 파생 봉 메모리 LRU(`getCachedBarsWithIndicators`, 48칸)를 거치지 않는다: 50종목 스캔이 그 칸을 통째로 밀어내
        // 종목 페이지의 뜨거운 항목을 쫓아낸다. provider의 Redis 캐시(공유 일봉 이력 + 60초 오늘 봉)는 그대로 쓴다.
        const { bars, indicators } = await fetchBarsWithIndicators(
            getCachedMarketDataProvider(session),
            symbol,
            timeframe,
            asset?.fmpSymbol
        );
        const latest = bars.at(-1);
        if (latest === undefined) return fail(symbol, 'no_data');
        // 봉을 읽은 뒤에 판정한다: 봉이 없으면 모르는 심볼(`no_data`)이고, 있으면 시장을 확정하지 못한 것(`failed`)이라 읽어 봐야 갈린다.
        if (market.isUnconfirmed) return fail(symbol, 'failed');
        // 한국의 죽은 리스팅은 묵은 봉을 "현재"로 내보내지 않는다(`get_bars_indicators`와 같은 판정).
        if (
            staleKrListingDate(
                profile,
                latest.time * MS_PER_SECOND,
                Date.now()
            ) !== null
        )
            return fail(symbol, 'stale_listing');
        return {
            ok: true,
            row: {
                symbol,
                name: asset?.koreanName ?? asset?.name ?? null,
                ...computeScanMetrics(
                    bars,
                    indicators,
                    timeframe,
                    barClockAt(
                        session,
                        now,
                        getDescriptor(profile).quoteDelayMinutes
                    )
                ),
            },
        };
    } catch (error) {
        logToolDegrade(TOOL, 'symbol read', error);
        return fail(symbol, 'failed');
    }
}

/** 시간 예산 안에서 종목을 동시 {@link SCAN_CONCURRENCY}개씩 읽는다. 결과는 입력 순서다. */
async function readAll(
    symbols: readonly string[],
    timeframe: Timeframe,
    signal: AbortSignal
): Promise<SymbolOutcome[]> {
    const now = new Date();
    const deadline = now.getTime() + TOTAL_BUDGET_MS;
    const settled = await withConcurrencyLimit(
        symbols,
        SCAN_CONCURRENCY,
        symbol => {
            const remaining = deadline - Date.now();
            if (remaining <= 0 || signal.aborted)
                return Promise.resolve(fail(symbol, 'timeout'));
            return withTimeout(
                readSymbol(symbol, timeframe, now),
                Math.min(PER_SYMBOL_TIMEOUT_MS, remaining),
                fail(symbol, 'timeout')
            );
        }
    );
    return settled.map((result, index) =>
        result.status === 'fulfilled'
            ? result.value
            : fail(symbols[index] ?? '', 'failed')
    );
}

/** 회원의 관심종목 심볼(최근에 담은 순, 최대 {@link SCAN_WATCHLIST_MAX}개). 읽지 못하거나 시간을 넘기면 `null`. */
async function readWatchlistSymbols(
    userId: string
): Promise<{ symbols: string[]; omitted: number } | null> {
    const rows = await boundedStep(
        TOOL,
        'watchlist read',
        () => loadWatchlistNewestFirst(userId),
        WATCHLIST_TIMEOUT_MS,
        null
    );
    if (rows === null) return null;
    return {
        symbols: rows.slice(0, SCAN_WATCHLIST_MAX).map(row => row.symbol),
        omitted: Math.max(rows.length - SCAN_WATCHLIST_MAX, 0),
    };
}

const GUEST_WATCHLIST_NOTE = `A guest watchlist is saved only in the visitor’s own browser on siglens.io and is not visible here. Say the watchlist scan needs logging in, and offer a custom list of up to ${SCAN_CUSTOM_MAX} symbols or the popular or crypto_tracked universes instead.`;

interface ScanTarget {
    symbols: readonly string[];
    /** 읽지 않은 종목 수와 이유 — 결과의 `notes`에 실린다. */
    notes: string[];
}

type TargetOutcome =
    | { ok: true; target: ScanTarget }
    | { ok: false; result: Record<string, unknown> };

async function targetFor(
    universe: ScanUniverse,
    args: Record<string, unknown>,
    userId: string
): Promise<TargetOutcome> {
    const fixed = fixedUniverseSymbols(universe);
    if (fixed !== null)
        return { ok: true, target: { symbols: fixed, notes: [] } };
    if (universe === 'custom') {
        const custom = normalizeCustomSymbols(args.symbols);
        if (custom.symbols.length === 0)
            return { ok: false, result: { error: 'invalid_args' } };
        return {
            ok: true,
            target: {
                symbols: custom.symbols,
                notes:
                    custom.ignored > 0
                        ? [
                              `${custom.ignored} symbols beyond the first ${custom.symbols.length} were not read; say so and offer a second scan for the rest.`,
                          ]
                        : [],
            },
        };
    }
    if (isGuestSubject(userId))
        return {
            ok: false,
            result: {
                universe,
                available: false,
                reason: 'login_required',
                note: GUEST_WATCHLIST_NOTE,
            },
        };
    const watchlist = await readWatchlistSymbols(userId);
    if (watchlist === null)
        return {
            ok: false,
            result: { universe, available: false, reason: 'provider_failed' },
        };
    if (watchlist.symbols.length === 0)
        return {
            ok: false,
            result: { universe, available: false, reason: 'empty_watchlist' },
        };
    return {
        ok: true,
        target: {
            symbols: watchlist.symbols,
            notes:
                watchlist.omitted > 0
                    ? [
                          `The watchlist holds ${watchlist.omitted} more symbols than the ${SCAN_WATCHLIST_MAX} read (newest saved first); say so.`,
                      ]
                    : [],
        },
    };
}

function isSortKey(value: unknown): value is ScanSortKey {
    return SCAN_SORT_KEYS.some(key => key === value);
}

function errorsView(
    failed: readonly { symbol: string; reason: ScanFailure }[]
) {
    return {
        errors: failed
            .slice(0, ERRORS_LISTED_MAX)
            .map(f => `${f.symbol}:${f.reason}`),
        ...(failed.length > ERRORS_LISTED_MAX
            ? { errorsOmitted: failed.length - ERRORS_LISTED_MAX }
            : {}),
    };
}

/**
 * 종목 묶음(SIGLENS 추적 코인, 인기 종목, 내 관심종목, 직접 지정)을 한 번에 훑는다. 종목당 한 줄(추세, RSI, 상승·하락 신호 수,
 * 거래량 배수, 변화율)을 순위 기준과 함께 돌려주는 조건 목록이고, 추천이 아니다. 새 LLM 호출이 없다 — 지표·신호·추세는
 * `get_bars_indicators`와 같은 봉에서 core 함수로 읽는다. 한 번의 스캔이 도구 호출 한 번이다.
 */
export const scanSymbolsTool: ToolExecutor = async (args, ctx) => {
    const { universe, timeframe, sortBy } = args;
    if (
        !isScanUniverse(universe) ||
        typeof timeframe !== 'string' ||
        !TIMEFRAME_ENUM.includes(timeframe) ||
        (sortBy !== undefined && !isSortKey(sortBy))
    )
        return { error: 'invalid_args' };
    const sort: ScanSortKey = isSortKey(sortBy) ? sortBy : SCAN_DEFAULT_SORT;

    const resolved = await targetFor(universe, args, ctx.userId);
    if (!resolved.ok) return resolved.result;
    const symbols = resolved.target.symbols.slice(0, SCAN_MAX_SYMBOLS);

    // `TIMEFRAME_ENUM`이 core `AGENT_BARS_TIMEFRAMES`에서 파생되므로 위 검사가 통과하면 core `Timeframe`이다.
    const outcomes = await readAll(symbols, timeframe as Timeframe, ctx.signal);
    const rows = outcomes.flatMap(o => (o.ok ? [o.row] : []));
    const failed = outcomes.flatMap(o => (o.ok ? [] : [o]));

    const ranking = scanRanking(rows, sort);
    return {
        asOf: new Date().toISOString(),
        source: SOURCE,
        universe,
        timeframe,
        header: `Ranked by ${SCAN_SORT_BASIS[sort]}. ${rows.length} of ${symbols.length} symbols read on ${timeframe} bars. A list of symbols as measured, not a recommendation.`,
        columns: SCAN_COLUMNS_NOTE,
        ...(ranking !== null && { ranking }),
        lines: rankScanRows(rows, sort).map(formatScanLine),
        ...(failed.length > 0 ? errorsView(failed) : {}),
        ...(resolved.target.notes.length > 0
            ? { notes: resolved.target.notes }
            : {}),
    };
};
