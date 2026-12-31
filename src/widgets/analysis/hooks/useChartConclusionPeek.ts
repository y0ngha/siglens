'use client';

import { useQuery } from '@tanstack/react-query';
import type { InstrumentKind } from '@y0ngha/siglens-core';
import type { ChartConclusionPeek } from '@/entities/analysis/lib/chartConclusionPeek';
import { useUserTier } from '@/features/symbol-model/hooks/useUserTier';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { QUERY_KEYS, QUERY_STALE_TIME_MS } from '@/shared/config/queryConfig';
import { useCurrentLocale } from '@/shared/i18n/LocaleContext';
import { fetchChartConclusionPeek } from '../utils/fetchChartConclusionPeek';

/** 결론 띠의 세 상태. 띠는 세 상태 모두 같은 높이로 그린다. */
export type ChartConclusionPeekState =
    | { status: 'pending' }
    | { status: 'ready'; peek: ChartConclusionPeek }
    | { status: 'none' };

const PENDING: ChartConclusionPeekState = { status: 'pending' };
const NONE: ChartConclusionPeekState = { status: 'none' };

/**
 * 같은 종목의 캐시된 차트 분석 요약을 마운트 뒤 묻는다(`fetchChartConclusionPeek`, 읽기 전용 — 새로 만들지 않는다).
 *
 * 보는 사람의 tier가 정해진 뒤에 묻는다 — tier가 키에 있어(`QUERY_KEYS.chartConclusionPeek`) 그 전에 물으면 회원은
 * 비회원 키로 한 번 더 묻게 된다. 실패(네트워크·HTTP)도 `none`으로 둔다 — 띠는 보조 안내라 오류 문구를 따로 두지
 * 않고, 같은 링크로 차트 탭에 가면 거기서 평소대로 분석을 받는다. 재시도·포커스 재조회는 끈다.
 *
 * 미스(`null`)는 바로 낡은 값으로 둔다 — 차트 탭에서 방금 만든 분석이 다음 탭의 띠에 다시 묻는 것으로 보이게 한다.
 * 결과는 기본 주기 동안 재사용한다(칩으로 같은 칸 안을 오가도 다시 묻지 않는다).
 */
export function useChartConclusionPeek(
    symbol: string,
    marketProfile: MarketProfileId,
    instrumentKind: InstrumentKind | undefined
): ChartConclusionPeekState {
    const locale = useCurrentLocale();
    const { tier, isLoading: isTierLoading } = useUserTier();
    const query = useQuery({
        queryKey: QUERY_KEYS.chartConclusionPeek(
            symbol,
            locale,
            tier,
            instrumentKind
        ),
        queryFn: ({ signal }) =>
            fetchChartConclusionPeek(
                { symbol, locale, marketProfile, instrumentKind },
                signal
            ),
        enabled: !isTierLoading,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        staleTime: ({ state }) =>
            state.data === null ? 0 : QUERY_STALE_TIME_MS,
    });

    if (query.isPending) return PENDING;
    if (query.isError || query.data === null) return NONE;
    return { status: 'ready', peek: query.data };
}
