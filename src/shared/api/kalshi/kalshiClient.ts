import 'server-only';
import { fetchExternalJson } from '@/shared/api/externalFetch';
import {
    externalFail,
    externalOk,
    type ExternalResult,
} from '@/shared/api/externalResult';
import { parseNumeric, parseText } from '@/shared/api/externalValues';
import type {
    KalshiEvent,
    KalshiMarket,
} from '@/shared/api/kalshi/kalshi.types';
import { OFFLINE_BUILD_SERVICE } from '@/shared/api/offlineBuild';
import { KALSHI_RETRY_BACKOFF_MS } from '@/shared/config/marketExpectations';
import { isRecord } from '@/shared/lib/isRecord';

const KALSHI_BASE_URL = 'https://api.elections.kalshi.com/trade-api/v2';

/**
 * 시리즈 하나의 이벤트는 많아야 십수 개다(KXCPI 13). 한 쪽에 다 담기는 크기라 커서를 따라가지 않는다 —
 * 시리즈가 200개를 넘으면 그때 페이지를 넘긴다.
 */
const EVENTS_PAGE_LIMIT = 200;

/** 시리즈 티커는 영문 대문자·숫자만이다. 설정 값이 URL을 깨지 못하게 거른다. */
const SERIES_TICKER_PATTERN = /^[A-Z0-9]+$/;

/**
 * Kalshi 체결가 `0.0000`은 "체결 없음"이다. 최소 호가 단위가 0.01이라 실제 0달러 체결은 없다.
 */
function lastPriceOrNull(value: unknown): number | null {
    const price = parseNumeric(value);
    return price === null || price === 0 ? null : price;
}

function mapMarket(raw: unknown): KalshiMarket | null {
    if (!isRecord(raw)) return null;
    const ticker = parseText(raw.ticker);
    if (ticker === null) return null;
    return {
        ticker,
        title: parseText(raw.title) ?? '',
        yesSubTitle: parseText(raw.yes_sub_title) ?? '',
        strikeType: parseText(raw.strike_type),
        floorStrike: parseNumeric(raw.floor_strike),
        capStrike: parseNumeric(raw.cap_strike),
        yesBid: parseNumeric(raw.yes_bid_dollars),
        yesAsk: parseNumeric(raw.yes_ask_dollars),
        lastPrice: lastPriceOrNull(raw.last_price_dollars),
        volume24h: parseNumeric(raw.volume_24h_fp),
        openInterest: parseNumeric(raw.open_interest_fp),
        status: parseText(raw.status),
        closeTime: parseText(raw.close_time),
    };
}

function mapEvent(raw: unknown): KalshiEvent | null {
    if (!isRecord(raw)) return null;
    const ticker = parseText(raw.event_ticker);
    const rawMarkets: unknown = raw.markets;
    if (ticker === null || !Array.isArray(rawMarkets)) return null;
    const markets = rawMarkets.flatMap((market): KalshiMarket[] => {
        const mapped = mapMarket(market);
        return mapped === null ? [] : [mapped];
    });
    if (markets.length === 0) return null;
    return {
        ticker,
        seriesTicker: parseText(raw.series_ticker) ?? '',
        title: parseText(raw.title) ?? '',
        subTitle: parseText(raw.sub_title),
        mutuallyExclusive: raw.mutually_exclusive === true,
        strikeDate: parseText(raw.strike_date),
        markets,
    };
}

/** 원 응답 본문 → 이벤트 목록. 모양이 약속과 다르면 `parse`, 쓸 이벤트가 없으면 `empty`. */
export function mapKalshiEvents(body: unknown): ExternalResult<KalshiEvent[]> {
    if (!isRecord(body)) return externalFail('parse');
    const rawEvents: unknown = body.events;
    if (!Array.isArray(rawEvents)) return externalFail('parse');
    if (rawEvents.length === 0) return externalFail('empty');
    const events = rawEvents.flatMap((event): KalshiEvent[] => {
        const mapped = mapEvent(event);
        return mapped === null ? [] : [mapped];
    });
    return events.length === 0 ? externalFail('parse') : externalOk(events);
}

/**
 * 시리즈의 열린 이벤트와 중첩 시장. 열린 이벤트가 없으면 `empty`다 — 주간·월간 시리즈는 열리지 않는
 * 날이 있어 정상이며, 호출부가 `empty`만 삼키고 나머지 사유는 알림 대상으로 센다.
 */
export async function fetchSeriesEvents(
    series: string
): Promise<ExternalResult<KalshiEvent[]>> {
    if (!SERIES_TICKER_PATTERN.test(series)) return externalFail('parse');
    const body = await fetchExternalJson({
        service: OFFLINE_BUILD_SERVICE.KALSHI,
        url: `${KALSHI_BASE_URL}/events?series_ticker=${series}&status=open&with_nested_markets=true&limit=${EVENTS_PAGE_LIMIT}`,
        retryOnceAfterMs: KALSHI_RETRY_BACKOFF_MS,
    });
    return body.ok ? mapKalshiEvents(body.data) : body;
}
