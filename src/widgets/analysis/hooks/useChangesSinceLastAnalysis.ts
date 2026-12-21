'use client';

import { useQuery } from '@tanstack/react-query';
import type { ChatSymbolChanges } from '@/entities/chat-conversation/types';
import { QUERY_KEYS } from '@/shared/config/queryConfig';
import { useHumanInteracted } from '@/shared/hooks/useHumanInteracted';
import { fetchChangesSinceLastAnalysis } from '../utils/fetchChangesSinceLastAnalysis';

/**
 * 분석 카드의 "지난 분석 이후 달라진 점". GET 경로(`/api/analysis/changes-since`)가 페이지가 뜬 뒤에 계산한다 — 카드가 분석 표시를 늦추지 않는다. 서버 액션이
 * 아닌 이유: 첫 사람 입력은 대개 탭 누르기라, 그때 부른 서버 액션이 Next 라우터 액션 큐를 타 화면 이동을 되돌렸다.
 * 사람 입력이 있은 뒤에만 부른다(크롤러 렌더마다 DB·일봉을 읽지 않게, `ChartContent`의 봉 복원 재조회와 같은 이유).
 *
 * 한 번 받은 값은 화면에 있는 동안 다시 받지 않는다(`staleTime: Infinity`) — 시세가 바뀐다고 줄이 바뀌면 읽던 글이
 * 흔들린다. 실패는 재시도 없이 "줄 없음"이다. 호출자 등급마다 값이 달라 `gcTime: 0`으로 둔다.
 */
export function useChangesSinceLastAnalysis(
    symbol: string,
    analyzedAt: string | undefined,
    enabled: boolean
): ChatSymbolChanges | null {
    const humanInteracted = useHumanInteracted();
    const { data } = useQuery({
        queryKey: QUERY_KEYS.changesSinceLastAnalysis(symbol, analyzedAt ?? ''),
        queryFn: ({ signal }) =>
            fetchChangesSinceLastAnalysis(symbol, analyzedAt ?? '', signal),
        enabled: enabled && humanInteracted && analyzedAt !== undefined,
        gcTime: 0,
        staleTime: Infinity,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    });
    return data ?? null;
}
