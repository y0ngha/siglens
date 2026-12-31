import 'server-only';
import type {
    Bar,
    GetBarsOptions,
    MarketQuote,
    ProviderTimeframe,
} from '@y0ngha/siglens-core';
import { clampBarsRange } from '@/shared/api/market/barRange';
import { mapOrNull } from '@/shared/api/market/mapOrNull';
import type {
    QuoteSnapshot,
    SiglensMarketProvider,
} from '@/shared/api/market/marketProvider.types';
import {
    MS_PER_HOUR,
    MS_PER_SECOND,
    SECONDS_PER_HOUR,
    SECONDS_PER_MINUTE,
} from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { kstDateKey } from '@/shared/lib/etTimeUtils';
import { toUtcIsoDate } from '@/shared/lib/isoDate';
import { getYahooClient } from './createYahooClient';
import { pickYahooDisplayName } from './displayName';
import { alignLiveTail } from './yahooLiveTail';

const yahooFinance = getYahooClient();

/**
 * core `ProviderTimeframe` → yahoo chart interval(`1Week`은 provider에 묻지 않는다 — core가 일봉에서 집계한다).
 *
 * `4Hour`가 빠져 있는 것은 의도적이다 — yahoo chart의 interval enum에 4시간이 없다
 * (1m/2m/5m/15m/30m/60m/90m/1h/1d/5d/1wk/1mo/3mo). `KR_EQUITY_DESCRIPTOR`의
 * `allowedTimeframes`에서도 제외했으므로 정상 경로로는 도달하지 않지만,
 * 타입상 `ProviderTimeframe`은 여전히 `4Hour`를 포함하므로 `getBars`가 방어한다.
 */
const YAHOO_INTERVAL: Partial<
    Record<ProviderTimeframe, '5m' | '15m' | '30m' | '1h' | '1d'>
> = {
    '5Min': '5m',
    '15Min': '15m',
    '30Min': '30m',
    '1Hour': '1h',
    '1Day': '1d',
};

/** 실시간 꼬리 점을 맞출 봉 길이(초). 일봉은 09:00 KST 스탬프를 그대로 쓰므로 없다. */
const INTRADAY_BAR_SECONDS: Partial<Record<ProviderTimeframe, number>> = {
    '5Min': 5 * SECONDS_PER_MINUTE,
    '15Min': 15 * SECONDS_PER_MINUTE,
    '30Min': 30 * SECONDS_PER_MINUTE,
    '1Hour': SECONDS_PER_HOUR,
};

interface YahooChartQuote {
    date: Date;
    open: number | null;
    high: number | null;
    low: number | null;
    close: number | null;
    volume: number | null;
}

/**
 * yahoo가 간헐적으로 OHLCV가 `null`인 봉을 섞어 반환한다 — 2026-08-16 `005930.KS`
 * 실측에서 15분봉 405개 중 2개, 일봉 484개 중 1개가 `close: null`이었다. 그대로
 * 통과시키면 core의 지표 계산이 NaN으로 오염되므로 여기서 제거한다.
 *
 * `volume`만 `null`인 경우는 거래 없는 구간이므로 0으로 채워 봉 자체는 살린다.
 */
function toBar(raw: YahooChartQuote): Bar | null {
    const { open, high, low, close } = raw;
    if (open === null || high === null || low === null || close === null) {
        return null;
    }
    return {
        time: Math.floor(raw.date.getTime() / MS_PER_SECOND),
        open,
        high,
        low,
        close,
        volume: raw.volume ?? 0,
    };
}

/** 양의 유한수만 그대로 쓰고, 없음·0·음수·NaN은 `fallback`으로 대체한다. */
function positiveOr(
    value: number | undefined | null,
    fallback: number
): number {
    return typeof value === 'number' && Number.isFinite(value) && value > 0
        ? value
        : fallback;
}

/** YYYY-MM-DD → UTC 자정 unix초. 일봉 `Bar.time` 규약(FMP 어댑터와 동일). */
function utcMidnightSeconds(isoDate: string): number {
    return Math.floor(Date.parse(isoDate + 'T00:00:00Z') / MS_PER_SECOND);
}

type YahooQuote = NonNullable<Awaited<ReturnType<typeof yahooFinance.quote>>>;
/** `hasQuotedPrice`를 통과해 `regularMarketPrice`가 있다고 확정된 시세. */
type PricedYahooQuote = YahooQuote & { regularMarketPrice: number };

/**
 * 쓸 수 있는 시세가 왔는지. 상장폐지/오타 심볼에 대해 yahoo는 throw가 아니라 `undefined`를
 * 돌려준다(실측: `999999.KS` → undefined) — 옵셔널 체이닝 없이 접근하면 TypeError가 된다.
 * `getQuoteOrThrow`와 `getQuoteSnapshot`이 같은 판정을 쓰도록 한 곳에 둔다.
 */
function hasQuotedPrice(
    q: YahooQuote | undefined | null
): q is PricedYahooQuote {
    return !!q && q.regularMarketPrice !== undefined;
}

function toYahooMarketQuote(symbol: string, q: PricedYahooQuote): MarketQuote {
    return {
        symbol,
        price: q.regularMarketPrice,
        changesPercentage: q.regularMarketChangePercent ?? 0,
        // 일부 KRX 종목은 사명 대신 코드 나열이 온다 — `displayName.ts` 참조.
        name: pickYahooDisplayName(symbol, q.longName, q.shortName),
        // core `MarketQuote.timestamp` — yahoo reports the quote time as a `Date`
        // (`regularMarketTime`), converted to unix seconds. Same field
        // `toYahooTodayBar` reads for its own KST trading-date derivation.
        ...(q.regularMarketTime instanceof Date
            ? {
                  timestamp: Math.floor(
                      q.regularMarketTime.getTime() / MS_PER_SECOND
                  ),
              }
            : {}),
    };
}

/**
 * 오늘(최근 거래일) 봉. 날짜는 KST 벽시계 기준으로 뽑는다. 정규장(09:00~15:30 KST =
 * 00:00~06:30 UTC)은 UTC 날짜와 KST 날짜가 같지만, 시간외 체결이나 지연된
 * `regularMarketTime`이 UTC 날짜 경계를 넘길 수 있어 KST로 명시 환산한다.
 */
function toYahooTodayBar(q: PricedYahooQuote): Bar {
    const at =
        q.regularMarketTime instanceof Date ? q.regularMarketTime : new Date();
    const close = q.regularMarketPrice;

    // 장 시작 전·마감 뒤에는 open/high/low가 비어 오거나 **0으로** 온다(실측:
    // 2026-10 KRX 휴장 직후 `regularMarketOpen/DayHigh/DayLow = 0`). `?? close`는
    // undefined만 잡아 0이 그대로 통과하므로, 양의 유한수가 아닌 값은 전부
    // 없는 값으로 보고 종가로 채운다 — 0으로 무너진 봉은 core `hasUsablePrices`에
    // 걸려 시리즈에서 사라지고, 같은 날짜의 확정 EOD 봉까지 가리는 원인이 됐다.
    const open = positiveOr(q.regularMarketOpen, close);
    const high = Math.max(
        positiveOr(q.regularMarketDayHigh, close),
        open,
        close
    );
    const low = Math.min(positiveOr(q.regularMarketDayLow, close), open, close);

    return {
        time: utcMidnightSeconds(kstDateKey(at)),
        open,
        high,
        low,
        close,
        volume: q.regularMarketVolume ?? 0,
    };
}

/**
 * yahoo-finance2 어댑터 — KOSPI/KOSDAQ(`005930.KS` / `247540.KQ`) 전용.
 *
 * FMP 어댑터와 달리 타임존 변환 로직이 거의 없다. yahoo `chart`가 이미 epoch 기반
 * `Date`를 돌려주고 KST는 서머타임이 없어, FMP 어댑터의 ET/DST 계산
 * (`getEtOffsetHours`, `nthSundayDay`)에 해당하는 코드가 전부 불필요하다.
 *
 * 에러 정책은 FMP 어댑터와 동일하게 맞춘다 — 봉 조회 실패는 전파(상위 캐시가 빈
 * 결과를 굳히지 않도록), 시세 조회 실패는 `null`로 degrade.
 */
export class YahooMarketProvider implements SiglensMarketProvider {
    async getBars(options: GetBarsOptions): Promise<Bar[]> {
        const interval = YAHOO_INTERVAL[options.timeframe];
        if (interval === undefined) {
            console.warn(
                '[YahooMarketProvider] unsupported timeframe:',
                options.timeframe
            );
            return [];
        }

        // `options.limit`은 FMP 어댑터와 같은 이유로 전달하지 않는다 — yahoo chart도
        // 개수가 아니라 기간(period1/period2)으로 범위를 정한다. 호출부가 날짜 창으로
        // 스코프를 잡는다(core `barsApi`가 timeframe별 lookback을 계산해 `from`을 채운다).
        const result = await yahooFinance.chart(options.symbol, {
            period1: options.from ?? this.defaultPeriod1(options.timeframe),
            ...(options.before !== undefined
                ? { period2: options.before }
                : {}),
            interval,
        });

        // Safe cast: 라이브러리의 `chart` 반환 타입은 interval에 따라 필드가 달라지는
        // 넓은 유니온이라 우리가 소비하는 부분집합과 구조적으로 대응하지 않는다.
        // `YahooChartQuote`는 OHLCV를 전부 nullable로 선언하고 `toBar`가 결측을
        // 걸러내므로, 실제 응답이 이 형상을 벗어나도 런타임에서 흡수된다.
        const quotes = result.quotes as unknown as YahooChartQuote[];
        // 소스 쪽 정규화. 읽기 경로(`eodHistoryCache`)에도 같은 클램프가 있다 — 이 수정 전에
        // 쓰인 캐시 엔트리를 위한 것이고, 새로 받는 봉은 여기서 고친다.
        const { bars, fixed } = clampBarsRange(
            quotes.map(toBar).filter((bar): bar is Bar => bar !== null)
        );
        // 호출당 한 줄. 고친 봉이 없으면 남기지 않는다.
        if (fixed > 0) {
            console.warn(
                `[YahooMarketProvider] ohlc-normalized symbol=${options.symbol} timeframe=${options.timeframe} fixed=${fixed} total=${bars.length}`
            );
        }
        const barSeconds = INTRADAY_BAR_SECONDS[options.timeframe];
        return barSeconds === undefined
            ? [...bars]
            : [...alignLiveTail(bars, barSeconds)];
    }

    /**
     * `from` 없이 호출된 경우의 기간 하한. core `barsApi`는 항상 `from`을 채우지만
     * yahoo `chart`는 `period1`이 필수이므로 방어값이 필요하다. 일봉은 2년,
     * 인트라데이는 60일 — yahoo가 인트라데이에 두는 조회 한계와 같은 크기다.
     */
    private defaultPeriod1(timeframe: ProviderTimeframe): string {
        const days = timeframe === '1Day' ? 730 : 60;
        const from = new Date(Date.now() - days * 24 * MS_PER_HOUR);
        return toUtcIsoDate(from);
    }

    /**
     * **인프라 실패를 삼키지 않는 변형.** `null`은 오직 "그런 종목이 없다"만 뜻한다.
     *
     * `getQuote`는 두 가지를 모두 `null`로 접는다 — 호출부가 "미상장"과 "yahoo가 지금
     * 안 된다"를 구분할 수 없어, 장애 중에 실재하는 종목이 하드 404를 받는다. 미국 경로는
     * `throwOnInfraFailure: true`로 그 둘을 갈라 degrade 200 + noindex로 떨어뜨린다.
     */
    async getQuoteOrThrow(symbol: string): Promise<MarketQuote | null> {
        const q = await yahooFinance.quote(symbol);
        if (!hasQuotedPrice(q)) return null;
        return toYahooMarketQuote(symbol, q);
    }

    /**
     * 리스팅 판정용 시세 — 표시명과 함께 `quoteType`과 마지막 거래 시각(ms)을 **한 번의** `quote`로 준다.
     *
     * 한국 종목 이름 해석(`fetchKrEquityQuoteName`)이 죽은 리스팅(예: 2024-07에 멈춘 `253450.KS`
     * MUTUALFUND)을 걸러야 하는데, core `MarketQuote`에는 `quoteType`이 없다. 따로 부르면 yahoo 호출이
     * 두 번이 된다. 계약은 {@link getQuoteOrThrow}와 같다: 인프라 실패는 던지고, 시세가 없으면 `null`.
     */
    async getListingOrThrow(symbol: string): Promise<{
        name: string;
        quoteType: string | null;
        lastTradeMs: number | null;
    } | null> {
        const q = await yahooFinance.quote(symbol);
        if (!hasQuotedPrice(q)) return null;
        return {
            name: pickYahooDisplayName(symbol, q.longName, q.shortName),
            quoteType: q.quoteType ?? null,
            lastTradeMs:
                q.regularMarketTime instanceof Date
                    ? q.regularMarketTime.getTime()
                    : null,
        };
    }

    /**
     * yahoo `quoteType`('EQUITY'·'ETF' 등)을 그대로 돌려준다. core `MarketQuote`에는 이 필드가
     * 없어 {@link getQuoteOrThrow}로는 종목/ETF 구분을 못 한다 — KRX 호가 단위 표 선택
     * (`resolveKrxTickTable`)이 유일한 소비자다.
     *
     * `getQuoteOrThrow`와 같은 계약이다: 인프라 실패는 던지고, 시세가 없는 종목(`undefined`)이나
     * `quoteType` 부재는 `null`이다. 호출부가 "모름"을 캐시하지 않도록 둘을 구분할 수 있어야 한다.
     */
    async getQuoteTypeOrThrow(symbol: string): Promise<string | null> {
        const q = await yahooFinance.quote(symbol);
        if (!hasQuotedPrice(q)) return null;
        return q.quoteType ?? null;
    }

    /**
     * `getQuoteSnapshot`에 위임하지 않는다 — 시세 조회의 원형은 {@link getQuoteOrThrow}이고
     * (인프라 실패를 던져야 하는 호출부가 있다), 이 메서드는 그 실패를 `null`로 접는 얇은
     * 래퍼다. 캐시 계층(`CachedMarketDataProvider`)은 이 메서드가 아니라 스냅샷을 부르므로
     * 중복 호출은 거기서 이미 사라졌다.
     */
    async getQuote(symbol: string): Promise<MarketQuote | null> {
        try {
            return await this.getQuoteOrThrow(symbol);
        } catch (error) {
            console.warn(
                '[YahooMarketProvider] getQuote failed:',
                symbol,
                redactDbErrorForLog(error)
            );
            return null;
        }
    }

    /**
     * 오늘(최근 거래일) 봉을 quote로 조회한다. EOD 캐시의 live tail 전용.
     * `CachedMarketDataProvider`는 이 메서드 대신 {@link getQuoteSnapshot}을 부른다.
     */
    async getTodayBar(symbol: string): Promise<Bar | null> {
        return (await this.getQuoteSnapshot(symbol)).todayBar;
    }

    /**
     * yahoo `quote` 한 번으로 시세와 오늘 봉을 함께 만든다. 캐시 계층은 예전에 `getQuote`와
     * `getTodayBar`를 따로 불러 같은 `yahooFinance.quote(symbol)`가 두 번 나갔다 — FMP
     * 어댑터와 같은 이유로 캐시 계층이 이 메서드 하나만 부르게 했다(`getQuote`는 위 주석대로
     * 따로 남는다). 실패(예외)·종목 없음은 둘 다 `null`로 degrade한다.
     */
    async getQuoteSnapshot(symbol: string): Promise<QuoteSnapshot> {
        let q: Awaited<ReturnType<typeof yahooFinance.quote>>;
        try {
            q = await yahooFinance.quote(symbol);
        } catch (error) {
            console.warn(
                '[YahooMarketProvider] quote snapshot fetch failed:',
                symbol,
                redactDbErrorForLog(error)
            );
            return { quote: null, todayBar: null };
        }
        if (!hasQuotedPrice(q)) return { quote: null, todayBar: null };
        return {
            quote: mapOrNull('YahooMarketProvider', 'getQuote', symbol, () =>
                toYahooMarketQuote(symbol, q)
            ),
            todayBar: mapOrNull(
                'YahooMarketProvider',
                'today-quote',
                symbol,
                () => toYahooTodayBar(q)
            ),
        };
    }
}
