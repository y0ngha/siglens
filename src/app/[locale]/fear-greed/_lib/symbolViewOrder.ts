import { unstable_cache } from 'next/cache';
import { DrizzleSymbolViewRepository } from '@/entities/symbol-view/api';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { POPULAR_CRYPTOS } from '@/shared/config/popular-cryptos';
import { POPULAR_TICKERS } from '@/shared/config/popular-tickers';
import { SECONDS_PER_HOUR } from '@/shared/config/time';
import { getDatabaseClient } from '@/shared/db/client';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { kstDateKey, kstDateKeyDaysBefore } from '@/shared/lib/etTimeUtils';

/** 허브 종목 목록을 정렬할 조회수 창(KST 일 수, 오늘 포함). */
export const SYMBOL_VIEW_ORDER_LOOKBACK_DAYS = 7;

/** 캐시 키. 값 모양이 바뀌면 접미사를 올린다(옛 캐시 항목을 읽지 않게). */
const VIEW_ORDER_CACHE_KEY = 'fear-greed-symbol-view-order-v1';

/**
 * 허브 세 곳(미국·한국·크립토)이 나열하는 종목 전체(`loadFearGreedSymbolLinks`와 같은 입력). 캐시에는 이 안의
 * 종목만 싣는다 — 조회 집계에는 허브 목록 밖 종목(전 상장 종목)도 쌓여 그대로 담으면 캐시 값이 수천 행이 된다.
 * 이 목록이 상한이라 캐시 값은 많아야 수백 행(심볼 + 숫자)이다.
 */
const HUB_SYMBOLS: ReadonlySet<string> = new Set(
    [...POPULAR_TICKERS, ...POPULAR_CRYPTOS].map(symbol => symbol.toUpperCase())
);

/** 한 종목의 창 안 조회수. 캐시 직렬화를 위해 Map이 아니라 배열 행이다. */
type ViewRow = readonly [symbol: string, views: number];

async function readViewRows(fromDate: string): Promise<ViewRow[]> {
    const tallies = await new DrizzleSymbolViewRepository(
        getDatabaseClient().db
    ).topViewed(fromDate, 1);
    return tallies.flatMap(({ symbol, views }): ViewRow[] => {
        const upper = symbol.toUpperCase();
        return HUB_SYMBOLS.has(upper) ? [[upper, views]] : [];
    });
}

/**
 * 종목별 최근 조회수(`symbol_views_daily`, 종목 페이지 비콘이 쌓는 집계). 허브 하단 종목 목록을 "많이 본 순"으로
 * 세우는 입력이다. 창의 첫날(KST)이 키에 들어가 날이 바뀌면 새 항목을 읽고, 같은 날 안에서는 1시간 캐시라 허브
 * 렌더(ISR 1시간)마다 DB를 치지 않는다.
 *
 * 읽지 못하거나(빌드 중 DB 없음, 연결 실패) 집계가 비면 `null`이다 — 호출부는 이름순 그대로 둔다. 목록은 크롤
 * 경로라 정렬을 못 해도 링크가 빠지면 안 된다. 실패한 렌더는 형제 로더처럼 짧게 다시 만들게 한다.
 */
export async function loadSymbolViewOrder(): Promise<ReadonlyMap<
    string,
    number
> | null> {
    const fromDate = kstDateKeyDaysBefore(
        kstDateKey(new Date()),
        SYMBOL_VIEW_ORDER_LOOKBACK_DAYS - 1
    );
    try {
        const rows = await unstable_cache(
            () => readViewRows(fromDate),
            [VIEW_ORDER_CACHE_KEY, fromDate],
            { revalidate: SECONDS_PER_HOUR }
        )();
        return rows.length === 0 ? null : new Map(rows);
    } catch (error) {
        console.warn(
            '[fear-greed] symbol view order unavailable, keeping name order',
            redactDbErrorForLog(error)
        );
        await shortenRevalidateForRuntimeDegrade();
        return null;
    }
}

/**
 * 목록에 조회가 하나라도 있는 종목이 있는가. 없으면 "많이 본 순" 안내도 정렬도 의미가 없다.
 */
export function hasViewedSymbol(
    items: readonly { readonly symbol: string }[],
    views: ReadonlyMap<string, number>
): boolean {
    return items.some(item => (views.get(item.symbol.toUpperCase()) ?? 0) > 0);
}

/**
 * 조회수 많은 순으로 세운다. 순수 함수다. 조회가 없는 종목은 뒤에 원래 순서(이름순) 그대로 남고, 조회수가 같으면
 * 원래 순서를 지킨다(안정 정렬). 항목은 빠지거나 늘지 않는다.
 */
export function orderBySymbolViews<T extends { readonly symbol: string }>(
    items: readonly T[],
    views: ReadonlyMap<string, number>
): T[] {
    const viewsOf = (item: T): number =>
        views.get(item.symbol.toUpperCase()) ?? 0;
    return items.toSorted((a, b) => viewsOf(b) - viewsOf(a));
}
