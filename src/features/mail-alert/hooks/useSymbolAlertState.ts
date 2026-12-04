'use client';

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useMemo, useSyncExternalStore } from 'react';
import { useAuthHint } from '@/entities/auth/hooks/useAuthHint';
import { getSymbolMailAlertStateAction } from '@/entities/mail-alert/actions/getSymbolMailAlertStateAction';
import { isMailAlertLaunched } from '@/entities/mail-alert/lib/mailAlertConstants';
import type { SymbolMailAlertState } from '@/entities/mail-alert/model';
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

/**
 * 이 탭이 알림을 신청한 비회원 브라우저임을 서버 응답으로 알게 되면 기억해, 다른 종목의 버튼도 상태를 읽게 한다.
 * ☆ 담기 토스트(`useMailAlertStarOffer`)도 같은 키·같은 함수로 캐시를 함께 쓴다.
 */
export async function fetchSymbolAlertState(
    symbol: string
): Promise<SymbolMailAlertState> {
    const state = await getSymbolMailAlertStateAction(symbol);
    if (state.status === 'ready' && state.owner === 'guest') {
        setGuestAlertKnown(true);
    }
    if (state.status === 'new') setGuestAlertKnown(false);
    return state;
}

/** [[useSymbolAlertState]]가 돌려주는 쿼리와, 변경 훅이 같은 캐시 항목을 고칠 때 쓰는 키. */
export interface SymbolAlertStateResult {
    readonly query: UseQueryResult<SymbolMailAlertState>;
    readonly queryKey: ReturnType<typeof QUERY_KEYS.mailAlertSymbolState>;
}

/**
 * 종목 화면의 알림 버튼·패널·공포 탐욕 탭 카드가 함께 읽는 이 종목의 알림 상태(React Query, 종목 단위 캐시).
 *
 * 누가 받는지 알 길이 있을 때만 서버에 묻는다: 로그인 힌트 쿠키가 있거나, 이 탭에서 서버가 같은 브라우저의 신청
 * 주소를 알아본 적이 있거나(`guestAlertIdentity`), 사용자가 패널을 열었을 때(`requested`)다. 셋 다 아니면 호출하지
 * 않는다 — 처음 온 비회원의 종목 화면마다 서버 액션을 보내지 않는다.
 */
export function useSymbolAlertState(
    symbol: string,
    { requested }: { readonly requested: boolean }
): SymbolAlertStateResult {
    const hasSession = useAuthHint();
    const guestKnown = useSyncExternalStore(
        subscribeGuestAlertKnown,
        getGuestAlertKnown,
        getServerGuestAlertKnown
    );
    // 변경 훅의 콜백이 이 키를 deps로 쥐므로 종목과 신원이 그대로면 같은 배열을 돌려준다.
    const queryKey = useMemo(
        () =>
            QUERY_KEYS.mailAlertSymbolState(
                symbol,
                hasSession ? 'member' : 'guest'
            ),
        [symbol, hasSession]
    );
    const query = useQuery({
        queryKey,
        queryFn: () => fetchSymbolAlertState(symbol),
        enabled:
            isMailAlertLaunched() && (hasSession || guestKnown || requested),
        staleTime: QUERY_STALE_TIME_MS,
        gcTime: QUERY_GC_TIME_MS,
        retry: false,
        refetchOnWindowFocus: false,
    });
    return { query, queryKey };
}
