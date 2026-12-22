import { tryReadFmpConfig } from '@y0ngha/siglens-core';
import { isOfflineBuild } from '@/shared/api/offlineBuild';
import {
    MS_PER_HOUR,
    MS_PER_MINUTE,
    MS_PER_SECOND,
} from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import {
    fireAndForget,
    type BackgroundTaskOptions,
} from '@/shared/lib/backgroundTask';
import {
    __resetSingleFlightForTests,
    createSingleFlight,
} from '@/shared/lib/singleFlight';
import { US_EXCHANGES } from '../lib/usExchanges';

/**
 * 지금 거래 중인 미국 심볼 집합 — FMP `actively-trading-list`(약 2.7만 행, 2MB).
 *
 * FMP `search-symbol`·`search-name`은 상장 폐지된 심볼도 거래소 그대로 돌려준다. 분사 때
 * 정규 상장 전 며칠만 쓰인 when-issued 티커(`SNDKV`, 2025-02 마지막 시세)가 `SNDK`와 같은
 * 이름으로 나란히 뜨고, 누르면 며칠짜리 멈춘 차트가 열렸다. 검색 응답에는 거래 여부가
 * 없어서 이 목록으로 거른다.
 *
 * 목록이 커서 Next 데이터 캐시(항목당 2MB 상한)에도, 검색마다 읽는 Redis에도 두지 않고
 * 프로세스 메모리에 `TTL_MS` 동안 둔다. 검색은 이 목록을 **기다리지 않는다**
 * (`activelyTradingSymbolsNow`): 지금 가진 목록으로 거르고, 오래됐으면 뒤에서 새로 받는다.
 * 새 프로세스의 첫 검색이 2MB 다운로드(최대 10초)에 묶이지 않게 하려는 것이다.
 *
 * 수명을 6시간으로 짧게 둔 이유: 목록을 받은 뒤 상장한 종목(IPO 당일)은 목록에 없어 다음
 * 갱신까지 검색에서 빠진다. 그 사이 만든 검색 결과는 호출부가 짧게만 캐시한다.
 *
 * 받지 못하면(키 없음·오프라인 빌드·FMP 실패) `null`이고, 호출부는 거르지 않는다 — 폐지
 * 종목이 섞이는 편이 검색 결과가 통째로 비는 것보다 낫다. 실패 뒤 `RETRY_AFTER_FAILURE_MS`
 * 동안은 다시 받지 않아, FMP 장애 중 검색마다 2MB 요청이 나가지 않는다. 이전에 받은 목록이
 * 있으면 실패해도 그것을 계속 쓴다.
 */

const FMP_URL =
    'https://financialmodelingprep.com/stable/actively-trading-list';
const FETCH_TIMEOUT_MS = MS_PER_SECOND * 10;
const TTL_MS = MS_PER_HOUR * 6;
const RETRY_AFTER_FAILURE_MS = MS_PER_MINUTE * 10;

interface CacheState {
    symbols: ReadonlySet<string> | null;
    /** 다음에 다시 받아도 되는 시각(ms). */
    refreshAt: number;
}

const state: CacheState = { symbols: null, refreshAt: 0 };
/** 동시 검색이 2MB 목록을 한 번만 받게 한다. */
const loadSingleFlight = createSingleFlight<ReadonlySet<string> | null>();
const LOAD_KEY = 'actively-trading-list';

/** @internal 테스트 전용 — 케이스 사이에 메모리 캐시를 비운다. */
export function __resetActivelyTradingSymbolsForTests(): void {
    state.symbols = null;
    state.refreshAt = 0;
    __resetSingleFlightForTests(loadSingleFlight);
}

async function fetchSymbols(): Promise<ReadonlySet<string> | null> {
    if (isOfflineBuild()) return null;
    const config = tryReadFmpConfig();
    if (!config) return null;
    const params = new URLSearchParams({ apikey: config.apiKey });
    const res = await fetch(`${FMP_URL}?${params}`, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        // 2MB라 Next 데이터 캐시 항목 상한을 넘는다 — 캐시에 넣으려 들지 않게 한다.
        cache: 'no-store',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw: unknown = await res.json();
    if (!Array.isArray(raw)) throw new Error('non-array response');
    const symbols = new Set(
        raw.flatMap(row =>
            row !== null &&
            typeof row === 'object' &&
            typeof (row as { symbol?: unknown }).symbol === 'string'
                ? [(row as { symbol: string }).symbol]
                : []
        )
    );
    // 빈 목록을 믿으면 미국 검색 결과가 전부 사라진다 — 실패로 본다.
    if (symbols.size === 0) throw new Error('empty list');
    return symbols;
}

/**
 * 거래 중인 미국 심볼 집합(FMP 표기, 예: `BRK-B`)을 받아 메모리에 둔다(`TTL_MS`).
 * 받지 못했으면 `null` — 호출부는 거르지 않는다.
 */
async function loadActivelyTradingSymbols(
    now: number
): Promise<ReadonlySet<string> | null> {
    if (now < state.refreshAt) return state.symbols;
    return loadSingleFlight.run(LOAD_KEY, () =>
        fetchSymbols()
            .then(symbols => {
                // 키 없음·오프라인은 실패가 아니라 "거를 수 없음" — 다음 검색에서 다시 본다.
                if (symbols !== null) {
                    state.symbols = symbols;
                    state.refreshAt = now + TTL_MS;
                }
                return state.symbols;
            })
            .catch((e: unknown) => {
                console.warn(
                    '[activelyTradingSymbols] FMP actively-trading-list failed',
                    redactDbErrorForLog(e)
                );
                state.refreshAt = now + RETRY_AFTER_FAILURE_MS;
                return state.symbols;
            })
    );
}

/**
 * 지금 가진 거래 중 목록을 바로 돌려주고, 오래됐으면 뒤에서 새로 받는다(기다리지 않는다).
 * 아직 한 번도 받지 못했으면 `null` — 호출부는 거르지 않는다.
 */
export function activelyTradingSymbolsNow(
    options?: BackgroundTaskOptions,
    now: number = Date.now()
): ReadonlySet<string> | null {
    if (now >= state.refreshAt)
        fireAndForget(loadActivelyTradingSymbols(now), options);
    return state.symbols;
}

/**
 * 거래 중 목록으로 보아 상장 폐지된 미국 종목 행인가. 목록이 없거나(`null`) 미국 거래소 행이
 * 아니면(크립토·국내 주식) 거짓이다.
 */
export function isInactiveUsListing(
    row: { symbol: string; exchange?: string },
    active: ReadonlySet<string> | null
): boolean {
    return (
        active !== null &&
        US_EXCHANGES.has(row.exchange ?? '') &&
        !active.has(row.symbol)
    );
}
