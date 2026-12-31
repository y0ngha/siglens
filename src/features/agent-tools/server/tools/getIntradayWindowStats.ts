import 'server-only';
import type { Bar, MarketSessionSpec } from '@y0ngha/siglens-core';
import { staleKrListingDate } from '@/entities/ticker/lib/freshness';
import { marketProfileForAssetInfo } from '@/entities/ticker/lib/resolveMarketProfile';
import {
    type AssetLookup,
    resolveAssetLookup,
    resolvedInstrumentFields,
} from '@/entities/ticker/server/resolveAssetInfo';
import {
    buildWindowView,
    fitsTimeframe,
    isShortOfHistory,
    parseWindowArgs,
    type WindowContext,
    type WindowRequest,
    type WindowTimeframe,
    type WindowView,
} from '@/features/agent-tools/lib/intradayWindow';
import { resolveUserTimeZone } from '@/features/agent-tools/lib/userTimeZone';
import type { ToolExecutor } from '@/features/agent-tools/model';
import { boundedStep } from '@/features/agent-tools/server/boundedStep';
import {
    GET_INTRADAY_WINDOW_STATS_TOOL,
    WINDOW_SESSIONS_DEFAULT,
} from '@/features/agent-tools/spec/getIntradayWindowStats';
import { getCachedMarketDataProvider } from '@/shared/api/market/getCachedMarketDataProvider';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import {
    getDescriptor,
    isKrEquitySymbol,
    profileIdForSymbol,
} from '@/shared/config/marketProfile/registry';
import { MS_PER_DAY, MS_PER_MINUTE, MS_PER_SECOND } from '@/shared/config/time';
import { toUtcIsoDate } from '@/shared/lib/isoDate';
import { logToolDegrade } from '@/shared/lib/logToolDegrade';
import { withTimeout } from '@/shared/lib/withTimeout';

/**
 * 자산 조회를 기다리는 최대 시간. 보통 DB 한 번이라 짧게 잡는다. 이 답이 없으면 어느 시장의 시각인지 몰라 실패로 답한다.
 */
const ASSET_TIMEOUT_MS = 4 * MS_PER_SECOND;
/**
 * 봉 한 번을 기다리는 최대 시간. 시간 예산(SERVER.md#CC-7): 자산 조회 4초 + 5분봉 12초 + 15분봉 12초 = 28초로 core 도구
 * 제한(30초) 안이다. 넘긴 읽기는 뒤에서 마저 돌아 캐시를 채운다.
 */
const BARS_TIMEOUT_MS = 12 * MS_PER_SECOND;

/** 봉 캐시가 장중에 묵는 시간. 이만큼은 봉에 아직 안 들어온 거래가 있을 수 있다. */
const BARS_CACHE_LAG_MS = MS_PER_MINUTE;

/**
 * 가장 오래된 구간보다 앞에서부터 받을 달력 일수. 주말과 연휴를 넘겨 `sessions`개 세션이 들어온다. 봉 캐시 키에 시작 날짜가
 * 들어가므로 세션 수마다 다른 값을 쓰지 않고 두 단계로 묶는다.
 */
const LOOKBACK_DAYS = {
    scheduled: { few: 15, many: 23 },
    'always-open': { few: 7, many: 12 },
} as const satisfies Record<
    MarketSessionSpec['kind'],
    { few: number; many: number }
>;

function lookbackStart(
    request: WindowRequest,
    session: MarketSessionSpec,
    now: Date
): Date {
    const { few, many } = LOOKBACK_DAYS[session.kind];
    const isFew =
        request.dates === null && request.sessions <= WINDOW_SESSIONS_DEFAULT;
    return new Date(now.getTime() - (isFew ? few : many) * MS_PER_DAY);
}

/** 봉을 읽는다. 실패와 시간 초과는 `null`, 이력이 없으면 빈 배열이다. */
async function loadBars(
    session: MarketSessionSpec,
    symbol: string,
    timeframe: WindowTimeframe,
    from: Date
): Promise<Bar[] | null> {
    try {
        return await withTimeout<Bar[] | null>(
            getCachedMarketDataProvider(session).getBars({
                symbol,
                timeframe,
                // 캐시 키에 들어가는 값이라 시각을 떼고 날짜만 넘긴다.
                from: toUtcIsoDate(from),
            }),
            BARS_TIMEOUT_MS,
            null
        );
    } catch (error) {
        logToolDegrade(GET_INTRADAY_WINDOW_STATS_TOOL, 'bars read', error);
        return null;
    }
}

/**
 * 하루 중 두 시각 사이의 거래량과 시고저종을 최근 거래일마다 구하고, 가장 최근 구간의 거래량을 앞선 구간들과 비교한다
 * (core `computeSessionWindowStats`). 5분봉이 충분히 먼 과거까지 오지 않고 구간이 15분 경계에 맞으면 15분봉으로 한 번 더 읽는다.
 */
export const getIntradayWindowStatsTool: ToolExecutor = async (
    args,
    ctx,
    runtime
) => {
    const request = parseWindowArgs(args);
    if ('error' in request) return request;
    const symbol = String(args.symbol).toUpperCase();
    const now = new Date();

    const unreadable = {
        symbol,
        available: false,
        reason: 'provider_failed',
    };
    const { asset, lookupFailed } = await boundedStep<AssetLookup>(
        GET_INTRADAY_WINDOW_STATS_TOOL,
        'asset lookup',
        () => resolveAssetLookup(symbol, GET_INTRADAY_WINDOW_STATS_TOOL),
        ASSET_TIMEOUT_MS,
        { asset: null, lookupFailed: true }
    );
    // 코인은 심볼 모양으로 가릴 수 없다. 조회에 실패한 채 읽으면 코인을 뉴욕 정규장 시각으로 집계하게 된다.
    if (lookupFailed) return unreadable;
    const profile =
        asset === null
            ? profileIdForSymbol(symbol)
            : marketProfileForAssetInfo(asset);
    const session = sessionSpecFor(profile);
    const { quoteDelayMinutes, priceFormat } = getDescriptor(profile);
    const exchangeZone =
        session.kind === 'always-open' ? 'UTC' : session.timeZone;
    const timeZone =
        request.zone === 'exchange'
            ? exchangeZone
            : resolveUserTimeZone(runtime.userTimeZone, ctx.locale);

    const providerSymbol = asset?.fmpSymbol ?? symbol;
    const requestedFrom = lookbackStart(request, session, now);
    const bars = await loadBars(session, providerSymbol, '5Min', requestedFrom);
    if (bars === null) return unreadable;
    const last = bars.at(-1);
    if (last === undefined) return { symbol, found: false };
    // 조회가 성공했는데 자산이 없고 봉은 있는 심볼은 코인일 수 있다: 코인 목록을 읽지 못한 조회도 던지지 않고 "없음"으로 끝난다.
    // 한국 상장은 심볼 모양이 시장을 확정한다.
    if (asset === null && !isKrEquitySymbol(symbol)) return unreadable;
    const lastTradeDate = staleKrListingDate(
        profile,
        last.time * MS_PER_SECOND,
        now.getTime()
    );
    if (lastTradeDate !== null)
        return { symbol, found: false, error: 'stale_listing', lastTradeDate };

    const context: Omit<WindowContext, 'timeframe'> = {
        timeZone,
        session,
        now,
        dataAsOf: new Date(
            now.getTime() -
                quoteDelayMinutes * MS_PER_MINUTE -
                BARS_CACHE_LAG_MS
        ),
        delayMinutes: quoteDelayMinutes,
    };
    const fine = buildWindowView(bars, request, {
        ...context,
        timeframe: '5Min',
    });
    const coarse =
        isShortOfHistory(bars, fine, request, requestedFrom, session) &&
        fitsTimeframe(request, '15Min')
            ? await loadCoarser(providerSymbol, request, requestedFrom, context)
            : null;
    const isCoarseBetter =
        coarse !== null && coarse.sessions.length > fine.view.sessions.length;
    return {
        asOf: now.toISOString(),
        source: 'market data provider intraday bars',
        symbol,
        ...resolvedInstrumentFields(asset),
        currency: priceFormat.currency,
        timeframe: isCoarseBetter ? '15Min' : '5Min',
        window: { from: request.from, to: request.to, timeZone },
        ...(isCoarseBetter ? coarse : fine.view),
    };
};

async function loadCoarser(
    symbol: string,
    request: WindowRequest,
    from: Date,
    context: Omit<WindowContext, 'timeframe'>
): Promise<WindowView | null> {
    const bars = await loadBars(context.session, symbol, '15Min', from);
    return bars === null || bars.length === 0
        ? null
        : buildWindowView(bars, request, { ...context, timeframe: '15Min' })
              .view;
}
