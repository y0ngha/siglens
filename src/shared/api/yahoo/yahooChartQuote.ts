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
 * `chart()`로 만든 시세. Yahoo `quote()`는 crumb을 요구해 서버(AWS)에서 401이라 쓰지 않는다 — 연방기금 선물(`yahooFedFundsFutures`)과
 * 같은 이유로 심볼마다 `chart()`를 부른다. 지연 시세일 수 있다(선물은 10분).
 */
export interface YahooChartQuote {
    price: number;
    /** 직전 거래일 종가 대비 등락률(%). 직전 종가를 못 찾으면 `null`. */
    changePct: number | null;
    /** 시세 시각 ISO. 응답에 없으면 `null`. */
    timeIso: string | null;
}

/** 7일이면 연휴가 끼어도 직전 거래일 일봉이 창 안에 들어온다. */
const WINDOW_DAYS = 7;

/** Yahoo 클라이언트 큐가 4개씩 돈다(`createYahooClient`). 그보다 작게 잡아 다른 호출이 굶지 않게 한다. */
export const YAHOO_CHART_QUOTE_CONCURRENCY = 3;

const PERCENT = 100;

/** `ms`가 속한 UTC 달력 날짜(`YYYY-MM-DD`). 문자열 비교가 날짜 순서와 같다. */
function utcDay(ms: number): string {
    return new Date(ms).toISOString().slice(0, 10);
}

/**
 * 원 `chart()` 응답(일봉) → 시세. 가격은 `meta.regularMarketPrice`, 없으면 마지막 종가다.
 * 등락률의 기준은 **시세 시각의 UTC 날짜보다 앞선 마지막 일봉 종가**다 — 진행 중인 오늘 봉을 기준으로 잡으면 0%에 가까워진다.
 *
 * 전제와 한계:
 * - 일봉 날짜는 거래소 시간대 자정이 UTC로 찍힌 값이다. 거래소가 UTC보다 **앞서는** 시간대(예: 도쿄·서울)면 오늘 봉이
 *   UTC로 어제 날짜가 되어 "오늘보다 앞선 봉"이 오늘 봉 자신일 수 있다 → 등락률이 0%에 가까워진다. 이 목록(`MACRO_YAHOO_INSTRUMENTS`)에
 *   그런 지표는 없다(미국 지수·선물·FX·원자재). 앞선 시간대의 지표를 더하려면 이 기준을 거래소 날짜로 바꿔야 한다.
 * - CME 선물(`ES=F`·`NQ=F`·`CL=F`·`NG=F`)은 Globex가 **다음 거래일 봉을 전날 22:00~23:00 UTC에 연다**. 그 시각부터
 *   00:00 UTC 사이에는 시세 시각의 UTC 날짜가 아직 전날이라 기준이 그 전 거래일 종가가 되어, `changePct`가 방금 끝난 세션
 *   하나를 더 포함한다(두 세션 변화). 00:00 UTC 이후에는 정상으로 돌아온다. 표시·반응 계산은 슬롯 간 가격 차이를 쓰므로 이 구간의
 *   `change_pct`에 기대지 않는다.
 * - FMP 행(`^GSPC`·`^VIX`·`GCUSD`·`BTCUSD` 등)의 `change_pct`는 FMP가 주는 전일 종가 기준 값이라 위 규칙과 의미가 조금 다르다.
 *   두 소스의 `change_pct`를 같은 기준이라고 가정하지 않는다.
 */
export function mapChartQuote(raw: unknown): YahooChartQuote | null {
    if (!isRecord(raw)) return null;
    const meta = isRecord(raw.meta) ? raw.meta : {};
    const quotes: unknown[] = Array.isArray(raw.quotes) ? raw.quotes : [];
    const bars = quotes.flatMap((item): { close: number; ms: number }[] => {
        if (!isRecord(item)) return [];
        const close = toFiniteNumber(item.close);
        const iso = toIsoOrNull(item.date);
        if (close === null || iso === null) return [];
        return [{ close, ms: Date.parse(iso) }];
    });
    const price = toFiniteNumber(meta.regularMarketPrice) ?? bars.at(-1)?.close;
    if (price === undefined) return null;
    const timeIso = toIsoOrNull(meta.regularMarketTime);
    const quoteMs = timeIso === null ? bars.at(-1)?.ms : Date.parse(timeIso);
    const prev =
        quoteMs === undefined
            ? undefined
            : bars.findLast(bar => utcDay(bar.ms) < utcDay(quoteMs));
    return {
        price,
        changePct:
            prev === undefined || prev.close === 0
                ? null
                : ((price - prev.close) / prev.close) * PERCENT,
        timeIso,
    };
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
    return mapChartQuote(raw);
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
