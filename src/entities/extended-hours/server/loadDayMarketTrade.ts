import 'server-only';
import { isE2E } from '@/shared/api/e2eEnv';
import { FmpMarketProvider } from '@/shared/api/fmp/FmpMarketProvider';
import { QUOTE_LOOKUP_TIMEOUT_MS } from '@/shared/api/market/quoteTimeout';
import type { DayMarketWindow } from '@/shared/api/market/usSessionClock';
import { getYahooDayMarketTrade } from '@/shared/api/yahoo/yahooDayMarketTrade';
import { getOrSetCache } from '@/shared/cache/getOrSetCache';
import {
    DAY_MARKET_TRADE_CACHE_TTL_SECONDS,
    EXTENDED_QUOTE_TIMEOUT_CACHE_TTL_SECONDS,
} from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { withTimeout } from '@/shared/lib/withTimeout';
import { isTradeInWindow } from '../lib/buildExtendedQuote';
import type { DayMarketSource, DayMarketTrade } from '../model';

/** 출처가 준 마지막 체결. 어느 세션의 것인지는 아직 모른다. */
type RawTrade = Pick<DayMarketTrade, 'price' | 'timestampMs'>;

/** 체결 조회가 상한 안에 끝나지 못했음을 나타내는 표식. "체결 없음"과 섞이면 로그와 캐시가 출처를 잘못 말한다. */
const TIMED_OUT = Symbol('day-market-trade-timed-out');

const LOOKUPS: Readonly<
    Record<DayMarketSource, (symbol: string) => Promise<RawTrade | null>>
> = {
    fmp: symbol => new FmpMarketProvider().getExtendedHoursTrade(symbol),
    yahoo: getYahooDayMarketTrade,
};

/**
 * 출처별 캐시 키 — `quote:ext:`·`quote:snapshot:` 계통과 분리돼 있다. 출처를 키에 넣어, Yahoo를 쓰지 못하는 호출자
 * (공개 API)가 에이전트가 받아 둔 Yahoo 값을 읽는 일이 없다.
 */
export function buildDayMarketTradeKey(
    source: DayMarketSource,
    symbol: string
): string {
    return `quote:day:${source}:${symbol.toUpperCase()}`;
}

/** 로그에 남길 조회 결과: 체결 시각, `none`(체결 없음·조회 실패), `timeout`. */
function outcomeForLog(result: RawTrade | null | typeof TIMED_OUT): string {
    if (result === TIMED_OUT) return 'timeout';
    if (result === null) return 'none';
    const at = new Date(result.timestampMs);
    return Number.isNaN(at.getTime()) ? 'invalid' : at.toISOString();
}

/**
 * 한 출처의 마지막 체결. 60초 캐시라 종목마다 출처별로 분당 한 번만 업스트림을 부른다. 시간 초과는 `null`로 접되 10초만 굳힌다
 * (`loadExtendedHoursQuote`와 같은 규칙). 던지지 않는다.
 */
async function loadFrom(
    source: DayMarketSource,
    symbol: string
): Promise<DayMarketTrade | null> {
    // 값 하나에서 TTL을 고르는 함수형 TTL에 시간 초과 여부를 넘기려고 클로저 플래그를 쓴다.
    let timedOut = false;
    try {
        const trade = await getOrSetCache<RawTrade | null>(
            buildDayMarketTradeKey(source, symbol),
            () =>
                timedOut
                    ? EXTENDED_QUOTE_TIMEOUT_CACHE_TTL_SECONDS
                    : DAY_MARKET_TRADE_CACHE_TTL_SECONDS,
            async () => {
                const result = await withTimeout<
                    RawTrade | null | typeof TIMED_OUT
                >(LOOKUPS[source](symbol), QUOTE_LOOKUP_TIMEOUT_MS, TIMED_OUT);
                console.info('[dayMarketTrade]', {
                    symbol,
                    source,
                    lastTradeAt: outcomeForLog(result),
                });
                timedOut = result === TIMED_OUT;
                return result === TIMED_OUT || result === null
                    ? null
                    : { price: result.price, timestampMs: result.timestampMs };
            }
        );
        return trade === null ? null : { ...trade, source };
    } catch (error) {
        console.warn(
            '[dayMarketTrade] degraded to null',
            symbol,
            source,
            redactDbErrorForLog(error)
        );
        return null;
    }
}

/**
 * 미국 종목의 이번 데이장 마지막 체결. 없으면 `null`이고 던지지 않는다. 호출부가 `dayMarketWindowAt`으로 데이장인지 먼저 보고
 * 창을 넘긴다.
 *
 * FMP `aftermarket-trade`와 Yahoo를 **함께** 부르고(전체 상한 `QUOTE_LOOKUP_TIMEOUT_MS` 하나), 체결 시각이 이 데이장 안인
 * 것만 쓴다. 둘 다 맞으면 FMP다. 2026-12-30 00:55 ET에 직접 불러 보니 Yahoo는 다섯 종목 모두 그 데이장의 체결을 줬고, FMP는 네 종목
 * 모두 전날 19:59 ET 애프터장 체결이었다. 한 번 잰 값이라 출처별 마지막 체결 시각을 로그로 남긴다. FMP가 데이장을 싣지 않는 것이
 * 로그로도 확인되면 그 출처를 뺀다.
 *
 * @param symbol - 공급자 심볼(`fmpSymbol`). 지수(`^`)에는 체결이 없어 조회하지 않는다.
 * @param allowYahoo - `false`면 Yahoo를 부르지도 캐시에서 읽지도 않는다(공개 API, `ToolRuntime.allowUnofficialSources`).
 */
export async function loadDayMarketTrade(
    symbol: string,
    window: DayMarketWindow,
    now: Date,
    allowYahoo: boolean
): Promise<DayMarketTrade | null> {
    if (isE2E() || symbol.startsWith('^')) return null;
    const trades = await Promise.all([
        loadFrom('fmp', symbol),
        allowYahoo ? loadFrom('yahoo', symbol) : null,
    ]);
    return (
        trades.find(
            trade =>
                trade !== null && isTradeInWindow(trade, window, now.getTime())
        ) ?? null
    );
}
