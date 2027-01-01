import 'server-only';
import { isE2EFakeMode } from '@/shared/api/e2eEnv';
import { toFiniteNumber } from '@/shared/api/fmp/toFiniteNumber';
import { getYahooClient } from '@/shared/api/yahoo/createYahooClient';
import { YAHOO_DAILY_WINDOW_DAYS } from '@/shared/api/yahoo/yahooDailyWindow';
import {
    getYahooMacroQuotes,
    type YahooMacroQuote,
} from '@/shared/api/yahoo/yahooMacroSource';
import {
    changePctFromPreviousClose,
    nonEmptyStringOrNull,
    toIsoOrNull,
} from '@/shared/api/yahoo/yahooValues';
import { MS_PER_DAY } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { isRecord } from '@/shared/lib/isRecord';
import { withConcurrencyLimit } from '@/shared/lib/withConcurrencyLimit';

/**
 * `chart()`로 만든 시세. Yahoo `quote()`는 crumb을 먼저 받아야 해서 그 발급이 막히면 함께 실패하므로, 가격과 시각은 연방기금
 * 선물(`yahooFedFundsFutures`)과 같은 이유로 심볼마다 `chart()`를 불러 읽는다. `quote()`는 등락률이 없는 선물의 전 거래일
 * 종가를 읽을 때만 쓴다. 지연 시세일 수 있다(선물은 10분).
 */
export interface YahooChartQuote {
    price: number;
    /**
     * 당일 등락률(%). 선물은 같은 월물의 전 거래일 정산가 대비다. Yahoo의 값을 쓰고, 그 값이 없는 선물은 이
     * `price`와 quote의 전 거래일 종가로 계산한다(같은 정의). 둘 다 없으면 `null`.
     */
    changePct: number | null;
    /** 시세 시각 ISO. 응답에 없으면 `null`. */
    timeIso: string | null;
}

/** Yahoo 클라이언트 큐가 4개씩 돈다(`createYahooClient`). 그보다 작게 잡아 다른 호출이 굶지 않게 한다. */
const YAHOO_CHART_QUOTE_CONCURRENCY = 3;

interface ChartRead {
    readonly quote: YahooChartQuote;
    /** 전 거래일 종가로 등락률을 채울 수 있는 종류(선물)인가. */
    readonly isFuture: boolean;
    /** `meta.shortName`. 선물은 월물이 들어간다(`E-Mini S&P 500 Mar 27`). */
    readonly name: string | null;
}

/**
 * 원 `chart()` 응답(일봉) → 시세. 가격은 `meta.regularMarketPrice`, 없으면 마지막 종가다.
 *
 * 등락률은 Yahoo의 당일 등락률(`meta.regularMarketChangePercent`)만 읽는다. 이 값이 없는 선물은 `getYahooChartQuotes`가 여기서
 * 읽은 가격과 quote의 전 거래일 종가로 계산한다. quote의 등락률을 그대로 옮기지 않는 것은 두 시세의 시각이 달라 등락률이 싣는
 * 가격과 어긋날 수 있어서다. 일봉의 직전 종가로 계산하면 틀리는 경우가 있다:
 * - 연속 선물(`=F`)은 실시간 가격이 일봉보다 며칠 먼저 다음 월물로 넘어가 서로 다른 월물을 견준다.
 * - FX 일봉(`KRW=X`)은 하루가 끝난 시점에서 끊기지 않아 이틀 변화가 된다.
 * - 가장 최근에 끝난 일봉의 종가가 한동안 `null`일 수 있어 그 앞 날짜와 견주게 된다.
 *
 * 값이 없으면 `null`이다(틀린 숫자보다 빈 값이 낫다). FMP 행(`^GSPC`·`^VIX`·`GCUSD`·`BTCUSD` 등)의 `change_pct`는 FMP가
 * 주는 값이라 두 소스의 기준이 같다고 가정하지 않는다.
 */
function mapChartQuote(raw: unknown): ChartRead | null {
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
    return {
        quote: {
            price,
            changePct: toFiniteNumber(meta.regularMarketChangePercent),
            timeIso: toIsoOrNull(meta.regularMarketTime),
        },
        isFuture: meta.instrumentType === 'FUTURE',
        name: nonEmptyStringOrNull(meta.shortName),
    };
}

async function fetchOne(symbol: string, now: Date): Promise<ChartRead | null> {
    const raw: unknown = await getYahooClient().chart(
        symbol,
        {
            period1: new Date(
                now.getTime() - YAHOO_DAILY_WINDOW_DAYS * MS_PER_DAY
            ),
            period2: now,
            interval: '1d',
        },
        { validateResult: false }
    );
    return mapChartQuote(raw);
}

/**
 * `chart()`의 가격과 견줄 전 거래일 종가. 두 응답의 이름이 다르면 `null`이다 — 월물이 바뀌는 동안 chart와 quote가 서로 다른
 * 월물을 가리키면 이름이 갈리고, 그 둘로 계산한 등락률은 틀리다. 한쪽 이름이 없으면 가릴 수 없어 그대로 쓴다.
 */
function previousCloseFor(
    chartName: string | null,
    macro: YahooMacroQuote | null | undefined
): number | null {
    if (!macro) return null;
    const isOtherContract =
        chartName !== null && macro.name !== null && chartName !== macro.name;
    return isOtherContract ? null : macro.previousClose;
}

/**
 * 심볼 여럿의 시세. `YAHOO_CHART_QUOTE_CONCURRENCY`개씩 부르고, 실패한 심볼은 로그 후 `null`이다(나머지는 산다).
 * 등락률이 없는 선물은 전 거래일 종가를 quote 한 번으로 모아 읽어 계산하고, 그래도 없는 심볼은 로그 후 `changePct`만 `null`이다.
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
    const reads = unique.map((symbol, index): [string, ChartRead | null] => {
        const result = settled[index];
        if (result?.status === 'fulfilled') return [symbol, result.value];
        console.warn(
            '[yahooChartQuote] failed',
            symbol,
            redactDbErrorForLog(result?.reason)
        );
        return [symbol, null];
    });
    const lacking = reads.flatMap(([symbol, read]) =>
        read !== null && read.isFuture && read.quote.changePct === null
            ? [symbol]
            : []
    );
    // 던지지 않는다: 읽기에 실패한 심볼은 `null`로 온다.
    const macroQuotes =
        lacking.length === 0
            ? new Map<string, YahooMacroQuote | null>()
            : await getYahooMacroQuotes(lacking);
    return new Map(
        reads.map(([symbol, read]): [string, YahooChartQuote | null] => {
            if (read === null) return [symbol, null];
            const changePct =
                read.quote.changePct ??
                changePctFromPreviousClose(
                    read.quote.price,
                    previousCloseFor(read.name, macroQuotes.get(symbol))
                );
            if (changePct === null)
                console.warn('[yahooChartQuote] no day change', symbol);
            return [symbol, { ...read.quote, changePct }];
        })
    );
}
