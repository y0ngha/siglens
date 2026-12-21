'use client';

import { useQuery } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/shared/config/queryConfig';
import { listChartPriceAlertOptionsAction } from '../actions/listChartPriceAlertOptionsAction';

/** 옵션이 신선한 시간. 길게 두면 분석·시세가 바뀐 뒤에도 낡은 가격을 약속한다. */
const OPTIONS_STALE_MS = 30_000;

/**
 * 패널이 열린 동안만 서버에서 읽는 알림 옵션(종류와 서버가 고른 가격). 짧게(30초) 재사용한다 — 닫았다 다시 열 때마다 읽기
 * 한도(`PRICE_ALERT_RATE_LIMIT.optionsPerIp`)를 쓰지 않게 하되, 낡은 가격을 오래 약속하지는 않도록 짧다. 보인 가격이 낡아도
 * 만들기가 서버 가격과 다르면 만들지 않으므로(`proposal_expired`) 안전하고, 그때 호출부가 다시 읽는다. 한도에 걸린 결과도 같은
 * 시간 동안 그대로 보여 한도 위에서 다시 두드리지 않는다.
 */
export function useChartPriceAlertOptions(symbol: string) {
    return useQuery({
        queryKey: QUERY_KEYS.chartPriceAlertOptions(symbol),
        queryFn: () => listChartPriceAlertOptionsAction(symbol),
        gcTime: OPTIONS_STALE_MS,
        staleTime: OPTIONS_STALE_MS,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    });
}
