'use client';

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useMemo, useSyncExternalStore } from 'react';
import { useAuthHint } from '@/entities/auth/hooks/useAuthHint';
import { getFearGreedMailAlertStateAction } from '@/entities/mail-alert/actions/getFearGreedMailAlertStateAction';
import { isMailAlertLaunched } from '@/entities/mail-alert/lib/mailAlertConstants';
import type {
    FearGreedMailAlertState,
    MailAlertFearGreedMarket,
} from '@/entities/mail-alert/model';
import {
    QUERY_GC_TIME_MS,
    QUERY_KEYS,
    QUERY_STALE_TIME_MS,
} from '@/shared/config/queryConfig';
import {
    getGuestAlertKnown,
    getServerGuestAlertKnown,
    setGuestAlertKnown,
    subscribeGuestAlertKnown,
} from '../lib/guestAlertIdentity';

export type FearGreedAlertStateKey = ReturnType<
    typeof QUERY_KEYS.mailAlertFearGreedState
>;

/** 종목 상태(`fetchSymbolAlertState`)와 같이, 서버가 이 브라우저의 신청 주소를 알아보면 다른 버튼도 상태를 읽게 한다. */
async function fetchFearGreedAlertState(
    markets: readonly MailAlertFearGreedMarket[]
): Promise<FearGreedMailAlertState> {
    const state = await getFearGreedMailAlertStateAction({ markets });
    // Stryker disable next-line ConditionalExpression: 결과가 같음 — owner는 ready에만 있어 앞 조건은 타입 좁히기용이다
    if (state.status === 'ready' && state.owner === 'guest') {
        setGuestAlertKnown(true);
    }
    if (state.status === 'new') setGuestAlertKnown(false);
    return state;
}

/**
 * 공포 탐욕 알림 버튼과 패널이 함께 읽는 시장별 상태(React Query). 종목 상태(`useSymbolAlertState`)와 같은 규칙으로,
 * 누가 받는지 알 길이 있을 때(회원 힌트, 이 탭에서 알아본 비회원 주소, 패널을 연 때)만 서버에 묻는다.
 */
export function useFearGreedAlertState(
    markets: readonly MailAlertFearGreedMarket[],
    { requested }: { readonly requested: boolean }
): {
    readonly query: UseQueryResult<FearGreedMailAlertState>;
    readonly queryKey: FearGreedAlertStateKey;
} {
    const hasSession = useAuthHint();
    const guestKnown = useSyncExternalStore(
        subscribeGuestAlertKnown,
        getGuestAlertKnown,
        getServerGuestAlertKnown
    );
    const marketsKey = markets.join(',');
    const queryKey = useMemo(
        () =>
            QUERY_KEYS.mailAlertFearGreedState(
                marketsKey,
                hasSession ? 'member' : 'guest'
            ),
        [marketsKey, hasSession]
    );
    const query = useQuery({
        queryKey,
        queryFn: () => fetchFearGreedAlertState(markets),
        enabled:
            isMailAlertLaunched() && (hasSession || guestKnown || requested),
        staleTime: QUERY_STALE_TIME_MS,
        gcTime: QUERY_GC_TIME_MS,
        retry: false,
        refetchOnWindowFocus: false,
    });
    return { query, queryKey };
}
