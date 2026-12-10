'use client';

import { useQuery } from '@tanstack/react-query';
import {
    QUERY_GC_TIME_MS,
    QUERY_KEYS,
    QUERY_STALE_TIME_MS,
} from '@/shared/config/queryConfig';
import { fetchMarketWrapMailOpen } from '../lib/fetchMarketWrapMailOpen';

/**
 * 아침 시장 요약 카드를 보여도 되는가. 열림 여부(방침 시행일·킬 스위치)는 시각에 따라 바뀌는데 시장 글 화면은 정적(ISR)이라
 * 렌더 때 읽으면 닫힘이 캐시에 굳는다. 그래서 하이드레이션 뒤에 GET 라우트로 묻는다. 읽지 못하면(실패·로딩) `undefined`이고
 * 호출부는 닫힘으로 취급한다. 모든 방문자가 같은 값이라 키에 신원이 없다.
 */
export function useMarketWrapMailOpen(): boolean | undefined {
    const { data } = useQuery({
        queryKey: QUERY_KEYS.marketWrapMailOpen(),
        queryFn: ({ signal }) => fetchMarketWrapMailOpen(signal),
        staleTime: QUERY_STALE_TIME_MS,
        gcTime: QUERY_GC_TIME_MS,
        retry: false,
        refetchOnWindowFocus: false,
    });
    return data;
}
