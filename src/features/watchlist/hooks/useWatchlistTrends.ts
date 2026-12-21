'use client';

import { useQuery } from '@tanstack/react-query';
import type { Trend } from '@y0ngha/siglens-core';
import { peekCachedTrendsAction } from '@/entities/analysis/actions/peekCachedTrendsAction';
import {
    QUERY_KEYS,
    WATCHLIST_STALE_TIME_MS,
} from '@/shared/config/queryConfig';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';

const NO_TRENDS: Readonly<Record<string, Trend>> = {};

/**
 * 홈 카드에 보이는 행들의 흐름(캐시된 분석 추세). 행마다 따로 부르지 않고 보이는 목록을 한 번에 보낸다 — 서버 액션이
 * 개수 상한·동시성·시간 제한을 쥐고 캐시만 읽는다(`peekCachedTrendsAction`). 흐름이 없거나 아직 모르면 그 심볼이
 * 결과에 없고, 행은 흐름 자리를 비운다(같은 줄 안이라 나중에 들어와도 아래를 밀지 않는다).
 *
 * 분석 캐시는 수 시간 단위로 바뀌므로 관심종목과 같은 주기로 둔다.
 *
 * @param symbols 지금 그리는 행의 심볼(순서대로). 비면 요청하지 않는다.
 * @param enabled 행을 그릴 뷰포트가 정해졌는가. 정해지기 전에는 요청하지 않는다.
 */
export function useWatchlistTrends(
    symbols: readonly string[],
    enabled: boolean
): Readonly<Record<string, Trend>> {
    const locale = useResolvedLocale();
    const { data } = useQuery({
        queryKey: QUERY_KEYS.watchlistTrends(locale, symbols),
        queryFn: () => peekCachedTrendsAction(symbols, locale),
        staleTime: WATCHLIST_STALE_TIME_MS,
        enabled: enabled && symbols.length > 0,
    });
    return data ?? NO_TRENDS;
}
