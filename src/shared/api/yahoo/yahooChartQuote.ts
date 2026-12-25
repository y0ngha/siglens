import 'server-only';
import { isE2EFakeMode } from '@/shared/api/e2eEnv';
import { toFiniteNumber } from '@/shared/api/fmp/toFiniteNumber';
import { getYahooClient } from '@/shared/api/yahoo/createYahooClient';
import { toIsoOrNull } from '@/shared/api/yahoo/yahooValues';
import { MS_PER_DAY } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { isRecord } from '@/shared/lib/isRecord';
import { withConcurrencyLimit } from '@/shared/lib/withConcurrencyLimit';

/**
 * `chart()`로 만든 시세. Yahoo `quote()`는 crumb을 먼저 받아야 해서 그 발급이 막히면 함께 실패하므로 쓰지 않는다 — 연방기금
 * 선물(`yahooFedFundsFutures`)과 같은 이유로 심볼마다 `chart()`를 부른다. 지연 시세일 수 있다(선물은 10분).
 */
export interface YahooChartQuote {
    price: number;
    /** Yahoo의 당일 등락률(%). 선물은 같은 월물의 전 거래일 정산가 대비다. Yahoo가 값을 안 주면 `null`. */
    changePct: number | null;
    /** 시세 시각 ISO. 응답에 없으면 `null`. */
    timeIso: string | null;
}

/** 7일이면 연휴가 끼어도 마지막 종가(시세 가격의 대체값)가 창 안에 들어온다. */
const WINDOW_DAYS = 7;

/** Yahoo 클라이언트 큐가 4개씩 돈다(`createYahooClient`). 그보다 작게 잡아 다른 호출이 굶지 않게 한다. */
const YAHOO_CHART_QUOTE_CONCURRENCY = 3;

/**
 * 원 `chart()` 응답(일봉) → 시세. 가격은 `meta.regularMarketPrice`, 없으면 마지막 종가다.
 *
 * 등락률은 Yahoo의 당일 등락률(`meta.regularMarketChangePercent`)만 쓴다. 일봉의 직전 종가로 계산하면 틀리는 경우가 있다:
 * - 연속 선물(`=F`)은 실시간 가격이 일봉보다 며칠 먼저 다음 월물로 넘어가 서로 다른 월물을 견준다.
 * - FX 일봉(`KRW=X`)은 하루가 끝난 시점에서 끊기지 않아 이틀 변화가 된다.
 * - 가장 최근에 끝난 일봉의 종가가 한동안 `null`일 수 있어 그 앞 날짜와 견주게 된다.
 *
 * 값이 없으면 `null`이다(틀린 숫자보다 빈 값이 낫다). FMP 행(`^GSPC`·`^VIX`·`GCUSD`·`BTCUSD` 등)의 `change_pct`는 FMP가
 * 주는 값이라 두 소스의 기준이 같다고 가정하지 않는다.
 */
function mapChartQuote(symbol: string, raw: unknown): YahooChartQuote | null {
    if (!isRecord(raw)) return null;
    const meta = isRecord(raw.meta) ? raw.meta : {};
    const quotes: unknown[] = Array.isArray(raw.quotes) ? raw.quotes : [];
    const price =
        toFiniteNumber(meta.regularMarketPrice) ??
        quotes
            .flatMap(item => {
                const close = isRecord(item)
                    ? toFiniteNumber(item.close)
                    : null;
                return close === null ? [] : [close];
            })
            .at(-1);
    if (price === undefined) return null;
    const changePct = toFiniteNumber(meta.regularMarketChangePercent);
    if (changePct === null)
        console.warn('[yahooChartQuote] no day change', symbol);
    return { price, changePct, timeIso: toIsoOrNull(meta.regularMarketTime) };
}

async function fetchOne(
    symbol: string,
    now: Date
): Promise<YahooChartQuote | null> {
    const raw: unknown = await getYahooClient().chart(
        symbol,
        {
            period1: new Date(now.getTime() - WINDOW_DAYS * MS_PER_DAY),
            period2: now,
            interval: '1d',
        },
        { validateResult: false }
    );
    return mapChartQuote(symbol, raw);
}

/**
 * 심볼 여럿의 시세. `YAHOO_CHART_QUOTE_CONCURRENCY`개씩 부르고, 실패한 심볼은 로그 후 `null`이다(나머지는 산다).
 * E2E 가짜 모드는 외부를 부르지 않고 전부 `null`이다.
 */
export async function getYahooChartQuotes(
    symbols: readonly string[],
    now: Date = new Date()
): Promise<Map<string, YahooChartQuote | null>> {
    const unique = [...new Set(symbols)];
    if (isE2EFakeMode()) return new Map(unique.map(s => [s, null]));
    const settled = await withConcurrencyLimit(
        unique,
        YAHOO_CHART_QUOTE_CONCURRENCY,
        symbol => fetchOne(symbol, now)
    );
    return new Map(
        unique.map((symbol, index): [string, YahooChartQuote | null] => {
            const result = settled[index];
            if (result?.status === 'fulfilled') return [symbol, result.value];
            console.warn(
                '[yahooChartQuote] failed',
                symbol,
                redactDbErrorForLog(result?.reason)
            );
            return [symbol, null];
        })
    );
}
