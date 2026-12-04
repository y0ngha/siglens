'use client';

import { useQuery } from '@tanstack/react-query';
import type { FearGreedSnapshot } from '@y0ngha/siglens-core';
import { useState } from 'react';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { QUERY_KEYS } from '@/shared/config/queryConfig';
import { useHydrated } from '@/shared/hooks/useHydrated';
import { lastClosedSessionDate } from '@/shared/lib/marketSessionDate';
import { getSymbolFearGreedChipAction } from '../actions/getSymbolFearGreedChipAction';

/** {@link useFreshFearGreedChip} 입력. */
export interface UseFreshFearGreedChipOptions {
    symbol: string;
    marketProfile: MarketProfileId;
    /** 서버가 HTML에 넣은 칩 값. */
    snapshot: FearGreedSnapshot | null;
    /** `snapshot`을 계산한 세션 날짜(`requestSessionWindow().current`, `YYYY-MM-DD`). */
    snapshotSessionDate: string;
}

/**
 * 헤더 공포·탐욕 칩 값. 서버 HTML의 값이 지난 세션 것이면 지금 세션 값으로 바꾼다.
 *
 * 칩은 탭마다 ISR HTML에 따로 박히고, 거의 찾지 않는 탭은 며칠 묵은 HTML이 stale로 나간 뒤 CDN에
 * 그대로 머문다. 그래서 같은 종목인데 종합 탭만 "극심한 공포 22", 다른 탭은 "공포 34"처럼 갈렸다.
 * 하이드레이션 뒤 브라우저 시각으로 마지막 마감 세션을 구해(서버와 같은 `lastClosedSessionDate`)
 * HTML의 세션보다 새로울 때만 액션을 부른다. 같으면 요청이 없다.
 *
 * 하이드레이션 전과 요청이 끝나기 전에는 서버 값을 그대로 돌려줘 하이드레이션 불일치가 없다.
 * 액션이 `null`(실패·데이터 부족)을 주면 서버 값을 유지한다 — 낡은 값이라도 "데이터 부족"보다 낫다.
 */
export function useFreshFearGreedChip({
    symbol,
    marketProfile,
    snapshot,
    snapshotSessionDate,
}: UseFreshFearGreedChipOptions): FearGreedSnapshot | null {
    const isHydrated = useHydrated();
    // 마운트 시점에 한 번만 읽는다. 렌더마다 시계를 읽으면 결과가 렌더 시점에 따라 흔들린다.
    const [currentSessionDate] = useState(() =>
        lastClosedSessionDate(sessionSpecFor(marketProfile), new Date())
    );
    // `YYYY-MM-DD`라 문자열 비교가 날짜 비교다.
    const isStale = isHydrated && currentSessionDate > snapshotSessionDate;
    const { data } = useQuery({
        queryKey: QUERY_KEYS.symbolFearGreedChip(symbol, currentSessionDate),
        queryFn: () => getSymbolFearGreedChipAction(symbol),
        enabled: isStale,
        staleTime: Infinity,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    });
    return isStale && data != null ? data : snapshot;
}
