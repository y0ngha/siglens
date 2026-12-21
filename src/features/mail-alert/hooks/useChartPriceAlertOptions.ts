'use client';

import { useQuery } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/shared/config/queryConfig';
import { listChartPriceAlertOptionsAction } from '../actions/listChartPriceAlertOptionsAction';

/**
 * 패널이 열린 동안만 서버에서 읽는 알림 옵션(종류와 서버가 고른 가격). 호출자 등급마다 값이 달라 `gcTime: 0`이고, 한 번 연
 * 패널 안에서는 다시 받지 않는다(`staleTime: Infinity`) — 가격이 바뀌면 약속한 값이 흔들린다.
 */
export function useChartPriceAlertOptions(symbol: string, enabled: boolean) {
    return useQuery({
        queryKey: QUERY_KEYS.chartPriceAlertOptions(symbol),
        queryFn: () => listChartPriceAlertOptionsAction(symbol),
        enabled,
        gcTime: 0,
        staleTime: Infinity,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    });
}
