import 'server-only';
import {
    computeBarsEffectiveTtl,
    isRegularSessionOpen,
    US_EQUITY_SESSION,
} from '@y0ngha/siglens-core';
import { parseText } from '@/shared/api/externalValues';
import { fmpGet } from '@/shared/api/fmp/httpClient';
import { toFiniteNumber } from '@/shared/api/fmp/toFiniteNumber';
import { getOrSetCache } from '@/shared/cache/getOrSetCache';
import { SECONDS_PER_MINUTE } from '@/shared/config/time';
import { fromFmpSymbol } from '@/shared/lib/fmpSymbol';
import { isPlainRecord } from '@/shared/lib/isPlainRecord';

/**
 * FMP 미국 시장 순위(`biggest-gainers`, `biggest-losers`, `most-actives`) 클라이언트.
 *
 * 실제 응답의 행은 `symbol`, `price`, `name`, `change`, `changesPercentage`, `exchange`뿐이다. 거래량도 기준 시각도 없어,
 * 거래량 순위는 순서로만 알 수 있고 시각은 우리가 받은 시각(`fetchedAt`)을 쓴다. 회사 크기로 거르지 않은 순위라 위쪽은 대개
 * 아주 작은 회사다.
 */
export const MARKET_MOVER_KINDS = ['gainers', 'losers', 'actives'] as const;
/** {@link MARKET_MOVER_KINDS} 중 하나. */
export type MarketMoverKind = (typeof MARKET_MOVER_KINDS)[number];

const ENDPOINTS: Readonly<Record<MarketMoverKind, string>> = {
    gainers: 'biggest-gainers',
    losers: 'biggest-losers',
    actives: 'most-actives',
};

/** 순위의 한 줄. */
export interface FmpMarketMover {
    /** 앱 정식 표기(`BRK.B`). */
    symbol: string;
    name: string | null;
    price: number | null;
    changePct: number | null;
    exchange: string | null;
}

/** 한 순위와 받은 시각. */
export interface FmpMarketMovers {
    /** 이 목록을 받은 시각(ISO). */
    fetchedAt: string;
    /** 공급자가 준 순서. */
    rows: FmpMarketMover[];
}

/** 정규장에는 순위가 계속 바뀐다. */
const OPEN_TTL_SECONDS = 5 * SECONDS_PER_MINUTE;
/** 장이 닫힌 동안에는 덜 바뀌지만, 마감 직후의 정정이 늦지 않게 반영되도록 길게 두지 않는다. */
const CLOSED_TTL_SECONDS = 30 * SECONDS_PER_MINUTE;

function moversTtlSeconds(now: Date): number {
    return isRegularSessionOpen(US_EQUITY_SESSION, now)
        ? OPEN_TTL_SECONDS
        : // 다음 개장을 넘겨 어제 순위를 들고 있지 않는다.
          Math.min(
              CLOSED_TTL_SECONDS,
              computeBarsEffectiveTtl('1Day', now, US_EQUITY_SESSION)
          );
}

function toMover(item: unknown): FmpMarketMover | null {
    if (!isPlainRecord(item)) return null;
    const symbol = parseText(item.symbol);
    if (symbol === null) return null;
    return {
        symbol: fromFmpSymbol(symbol),
        name: parseText(item.name),
        price: toFiniteNumber(item.price),
        changePct: toFiniteNumber(item.changesPercentage),
        exchange: parseText(item.exchange),
    };
}

/** 와이어 응답 → 순위 행. 순위가 빈 날은 없으므로 빈 배열도 장애로 보고 던진다(SERVER.md#SA-18). */
export function normalizeMarketMovers(
    raw: unknown,
    label: string
): FmpMarketMover[] {
    if (!Array.isArray(raw))
        throw new Error(`FMP ${label}: response is not an array`);
    const rows = raw.map(toMover).filter(row => row !== null);
    if (rows.length === 0)
        throw new Error(`FMP ${label}: response has no usable row`);
    return rows;
}

/**
 * 미국 시장 순위. 모든 사용자가 같은 목록을 읽는다(키 `market:movers:v1:<kind>`). 정규장 5분, 장외 최대 30분이고 다음 개장을
 * 넘기지 않는다. 실패하면 던진다. FMP 요청은 캐시가 비었을 때 1회다.
 */
export function getFmpMarketMovers(
    kind: MarketMoverKind
): Promise<FmpMarketMovers> {
    const endpoint = ENDPOINTS[kind];
    return getOrSetCache(
        `market:movers:v1:${kind}`,
        () => moversTtlSeconds(new Date()),
        async () => ({
            fetchedAt: new Date().toISOString(),
            rows: normalizeMarketMovers(
                await fmpGet<unknown>(endpoint),
                endpoint
            ),
        })
    );
}
