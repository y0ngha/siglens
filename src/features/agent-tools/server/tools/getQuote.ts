import 'server-only';
import type { MarketQuote } from '@y0ngha/siglens-core';
import { buildDayMarketQuote } from '@/entities/extended-hours/lib/buildDayMarketQuote';
import type {
    DayMarketQuote,
    DayMarketTrade,
} from '@/entities/extended-hours/model';
import { loadDayMarketTrade } from '@/entities/extended-hours/server/loadDayMarketTrade';
import {
    assessFreshness,
    type FreshnessView,
    staleKrListingDate,
} from '@/entities/ticker/lib/freshness';
import { resolveMarketProfile } from '@/entities/ticker/lib/resolveMarketProfile';
import {
    resolveAssetInfoOrNull,
    resolvedInstrumentFields,
} from '@/entities/ticker/server/resolveAssetInfo';
import { rankingBy } from '@/features/agent-tools/lib/ranking';
import type { ToolExecutor } from '@/features/agent-tools/model';
import { getCachedMarketDataProvider } from '@/shared/api/market/getCachedMarketDataProvider';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import {
    dayMarketWindowAt,
    type DayMarketWindow,
} from '@/shared/api/market/usSessionClock';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import { QUOTE_MAX_AGE_MS } from '@/shared/config/quoteFreshness';
import { MS_PER_SECOND } from '@/shared/config/time';

const MAX_SYMBOLS = 3;

/**
 * `MarketQuote.timestamp` (core, unix seconds) is the provider's own quote
 * time, when the adapter reports one — `FmpMarketProvider`/`YahooMarketProvider`
 * both pass it through now (spec §3.8, audit B10). Falls
 * back to fetch time + `asOfIsFetchTime: true` only when the field is
 * absent, so a provider outage/degraded row that genuinely has no quote time
 * still gets an honest `asOf`.
 */
function quoteAsOf(quote: MarketQuote): {
    asOf: string;
    asOfIsFetchTime?: true;
    freshness?: FreshnessView;
} {
    if (quote.timestamp !== undefined && Number.isFinite(quote.timestamp)) {
        const asOfMs = quote.timestamp * MS_PER_SECOND;
        return {
            asOf: new Date(asOfMs).toISOString(),
            freshness: assessFreshness({
                asOfMs,
                maxAgeMs: QUOTE_MAX_AGE_MS,
                nowMs: Date.now(),
            }),
        };
    }
    return { asOf: new Date().toISOString(), asOfIsFetchTime: true };
}

/** 열려 있는 데이장과 그 안의 마지막 체결(못 찾으면 `null`). */
interface OpenDayMarket {
    window: DayMarketWindow;
    trade: DayMarketTrade | null;
}

/** 지금 데이장이면 그 창과 마지막 체결을, 아니면(지수 포함) `null`. 던지지 않고, 기다림은 `loadDayMarketTrade`의 상한을 넘지 않는다. */
async function loadOpenDayMarket(
    providerSymbol: string,
    allowYahoo: boolean
): Promise<OpenDayMarket | null> {
    const now = new Date();
    const window = dayMarketWindowAt(now);
    if (window === null || providerSymbol.startsWith('^')) return null;
    return {
        window,
        trade: await loadDayMarketTrade(
            providerSymbol,
            window,
            now,
            allowYahoo
        ),
    };
}

/**
 * 데이장이 열려 있는 동안 미국 종목에만 붙는 `dayMarket` 필드. 체결을 못 찾으면 `null`을 실어 "데이장이지만 가격은 없다"를
 * 모델이 알게 한다. 데이장 밖에서는 필드 자체가 없다. `price`는 그대로 정규장 시세다.
 */
function dayMarketField(
    open: OpenDayMarket | null,
    quote: MarketQuote
): { dayMarket?: DayMarketQuote | null } {
    if (open === null) return {};
    if (open.trade === null) return { dayMarket: null };
    return {
        dayMarket: buildDayMarketQuote(
            open.trade,
            { price: quote.price, timestampSec: quote.timestamp },
            open.window
        ),
    };
}

/** 한 심볼의 시세 행. 공급자 오류는 던지므로 호출부가 심볼 단위로 잡는다. */
async function quoteFor(symbol: string, allowYahoo: boolean) {
    const [profile, asset] = await Promise.all([
        resolveMarketProfile(symbol),
        resolveAssetInfoOrNull(symbol, 'get_quote'),
    ]);
    const providerSymbol = asset?.fmpSymbol ?? symbol;
    const [quote, openDayMarket] = await Promise.all([
        getCachedMarketDataProvider(sessionSpecFor(profile)).getQuote(
            providerSymbol
        ),
        profile === 'us-equity'
            ? loadOpenDayMarket(providerSymbol, allowYahoo)
            : null,
    ]);
    if (quote === null) return { symbol, found: false };
    // 한국의 죽은 리스팅(잘못된 접미사 등)은 가격이 아니라 데이터 오류로 돌린다.
    const lastTradeDate = staleKrListingDate(
        profile,
        quote.timestamp === undefined
            ? undefined
            : quote.timestamp * MS_PER_SECOND,
        Date.now()
    );
    if (lastTradeDate !== null)
        return {
            symbol,
            found: false,
            error: 'stale_listing' as const,
            lastTradeDate,
        };
    const descriptor = getDescriptor(profile);
    return {
        symbol,
        ...resolvedInstrumentFields(asset),
        found: true,
        price: quote.price,
        changesPercentage: quote.changesPercentage,
        currency: descriptor.priceFormat.currency,
        marketProfile: profile,
        quoteDelayMinutes: descriptor.quoteDelayMinutes,
        ...quoteAsOf(quote),
        ...dayMarketField(openDayMarket, quote),
    };
}

/**
 * Per-symbol profile → session spec (KR = Yahoo, US/crypto = FMP), quoted
 * through `fmpSymbol` when the canonical symbol differs from the one the
 * provider expects (e.g. indices). `quoteDelayMinutes` is surfaced so the
 * model doesn't present a 20-minute-delayed KR quote as real-time.
 */
export const getQuoteTool: ToolExecutor = async (args, _ctx, runtime) => {
    // Yahoo는 재배포 약관이 없는 비공식 소스라 공개 API 경로에서는 데이장 체결에도 쓰지 않는다.
    const allowYahoo = runtime.allowUnofficialSources !== false;
    const symbols = (args.symbols as string[])
        .slice(0, MAX_SYMBOLS)
        .map(s => s.toUpperCase());
    // Each lookup catches its own failure — one symbol's provider error (e.g.
    // FMP rate limit on a single ticker) must not blank out every other
    // requested quote in the same call.
    const quotes = await Promise.all(
        symbols.map(symbol =>
            quoteFor(symbol, allowYahoo).catch(() => ({ symbol, found: false }))
        )
    );
    const ranking = rankingBy(
        'byChangePct',
        quotes.map(quote => ({
            name: quote.symbol,
            value: 'price' in quote ? quote.changesPercentage : null,
        }))
    );
    return {
        asOf: new Date().toISOString(),
        source: 'market data provider (60s in-session cache)',
        ...(ranking !== null && { ranking }),
        quotes,
    };
};
