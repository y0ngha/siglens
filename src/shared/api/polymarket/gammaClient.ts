import 'server-only';
import { fetchExternalJson } from '@/shared/api/externalFetch';
import {
    externalFail,
    externalOk,
    type ExternalResult,
} from '@/shared/api/externalResult';
import { parseNumeric, parseText } from '@/shared/api/externalValues';
import { OFFLINE_BUILD_SERVICE } from '@/shared/api/offlineBuild';
import type {
    PolymarketEvent,
    PolymarketMarket,
} from '@/shared/api/polymarket/polymarket.types';
import { isRecord } from '@/shared/lib/isRecord';

const GAMMA_BASE_URL = 'https://gamma-api.polymarket.com';
const EVENTS_PAGE_LIMIT = 100;

/** 태그·슬러그는 소문자·숫자·하이픈이다. 설정 값이 URL을 깨지 못하게 거른다. */
const SLUG_PATTERN = /^[a-z0-9-]+$/;

/** `"[\"Yes\", \"No\"]"` 같은 JSON 문자열 배열. 문자열이 아니거나 배열이 아니면 `null`. */
function parseJsonArray(value: unknown): unknown[] | null {
    if (typeof value !== 'string') return null;
    try {
        const parsed: unknown = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : null;
    } catch {
        return null;
    }
}

function mapMarket(raw: unknown): PolymarketMarket | null {
    if (!isRecord(raw)) return null;
    const id = parseText(raw.id);
    const outcomes = parseJsonArray(raw.outcomes);
    const rawPrices = parseJsonArray(raw.outcomePrices);
    if (id === null || outcomes === null || rawPrices === null) return null;
    const prices = rawPrices.map(parseNumeric);
    const labels = outcomes.filter(
        (label): label is string => typeof label === 'string'
    );
    // 결과와 가격의 길이가 다르거나 가격이 하나라도 해석되지 않으면 이 시장은 쓰지 않는다.
    if (
        labels.length === 0 ||
        labels.length !== outcomes.length ||
        labels.length !== prices.length
    ) {
        return null;
    }
    const outcomePrices = prices.filter(
        (price): price is number => price !== null
    );
    if (outcomePrices.length !== prices.length) return null;
    return {
        id,
        question: parseText(raw.question) ?? '',
        groupItemTitle: parseText(raw.groupItemTitle),
        outcomes: labels,
        outcomePrices,
        bestBid: parseNumeric(raw.bestBid),
        bestAsk: parseNumeric(raw.bestAsk),
        spread: parseNumeric(raw.spread),
        lastTradePrice: parseNumeric(raw.lastTradePrice),
        volume24hr: parseNumeric(raw.volume24hr),
        liquidity: parseNumeric(raw.liquidityNum ?? raw.liquidity),
        oneWeekPriceChange: parseNumeric(raw.oneWeekPriceChange),
        endDate: parseText(raw.endDate),
    };
}

function mapEvent(raw: unknown): PolymarketEvent | null {
    if (!isRecord(raw)) return null;
    const id = parseText(raw.id);
    const slug = parseText(raw.slug);
    const rawMarkets: unknown = raw.markets;
    if (id === null || slug === null || !Array.isArray(rawMarkets)) return null;
    const markets = rawMarkets.flatMap((market): PolymarketMarket[] => {
        const mapped = mapMarket(market);
        return mapped === null ? [] : [mapped];
    });
    if (markets.length === 0) return null;
    return {
        id,
        slug,
        title: parseText(raw.title) ?? '',
        endDate: parseText(raw.endDate),
        volume24hr: parseNumeric(raw.volume24hr),
        liquidity: parseNumeric(raw.liquidity),
        openInterest: parseNumeric(raw.openInterest),
        negRisk: raw.negRisk === true,
        markets,
    };
}

/** 원 응답 본문(이벤트 배열) → 이벤트 목록. 모양이 다르면 `parse`, 비어 있으면 `empty`. */
export function mapPolymarketEvents(
    body: unknown
): ExternalResult<PolymarketEvent[]> {
    if (!Array.isArray(body)) return externalFail('parse');
    if (body.length === 0) return externalFail('empty');
    const events = body.flatMap((event: unknown): PolymarketEvent[] => {
        const mapped = mapEvent(event);
        return mapped === null ? [] : [mapped];
    });
    return events.length === 0 ? externalFail('parse') : externalOk(events);
}

/** 태그(`fed`)의 열린 이벤트를 24시간 거래액 순으로. */
export async function fetchEventsByTag(
    tag: string
): Promise<ExternalResult<PolymarketEvent[]>> {
    if (!SLUG_PATTERN.test(tag)) return externalFail('parse');
    const body = await fetchExternalJson({
        service: OFFLINE_BUILD_SERVICE.POLYMARKET,
        url: `${GAMMA_BASE_URL}/events?tag_slug=${tag}&closed=false&limit=${EVENTS_PAGE_LIMIT}&order=volume24hr&ascending=false`,
    });
    return body.ok ? mapPolymarketEvents(body.data) : body;
}

/** 슬러그로 이벤트 하나. 없는 슬러그는 빈 배열로 오므로 `empty`. */
export async function fetchEventBySlug(
    slug: string
): Promise<ExternalResult<PolymarketEvent>> {
    if (!SLUG_PATTERN.test(slug)) return externalFail('parse');
    const body = await fetchExternalJson({
        service: OFFLINE_BUILD_SERVICE.POLYMARKET,
        url: `${GAMMA_BASE_URL}/events?slug=${slug}`,
    });
    if (!body.ok) return body;
    const events = mapPolymarketEvents(body.data);
    if (!events.ok) return events;
    const [first] = events.data;
    return first === undefined ? externalFail('empty') : externalOk(first);
}
