'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import {
    DEFAULT_FEAR_GREED_ALERT_ZONES,
    SYMBOL_ALERT_CATEGORIES,
} from '@/entities/mail-alert/lib/mailAlertConstants';
import type {
    SymbolMailAlertKind,
    SymbolMailAlertState,
} from '@/entities/mail-alert/model';
import { useSymbolAlertState } from './useSymbolAlertState';
import type { SymbolAlertNotice } from './useSymbolAlertSwitch';

/**
 * 종목 알림 패널의 상태: 서버가 알려 준 이 종목의 알림 상태, 스위치 저장 결과 문장, 그리고 두 가지 전환.
 *
 * - 처음인 비회원이 코드 확인을 마치면(`handleSubscribed`) 캐시를 "들어온 자리의 스위치만 켜진 상태"로 바로
 *   바꿔 스위치 화면으로 넘어가고, 곧이어 서버 값으로 다시 맞춘다(이미 받던 다른 항목이 있으면 그때 켜진다).
 * - 비회원이 마지막 항목을 끄면(`handleGuestStopped`) 서버가 신청 정보를 지운 것이라 끝난 상태를 보인다.
 */
export function useSymbolAlertPanel(
    symbol: string,
    entry: SymbolMailAlertKind
) {
    const [notice, setNotice] = useState<SymbolAlertNotice | null>(null);
    const [isGuestStopped, setGuestStopped] = useState(false);
    const queryClient = useQueryClient();
    const { query, queryKey } = useSymbolAlertState(symbol, {
        requested: true,
    });
    const { data } = query;
    // 인증 전 회원이 자기 계정 주소를 확인하면 그 행은 계정에 연결돼 회원 소유가 된다.
    const subscribedOwner =
        data?.status === 'new' && data.accountEmail !== null
            ? 'member'
            : 'guest';

    const handleSubscribed = useCallback(
        (maskedEmail: string): void => {
            setGuestStopped(false);
            const subscribed: SymbolMailAlertState = {
                status: 'ready',
                owner: subscribedOwner,
                maskedEmail,
                signals: entry === 'signals',
                fearGreed: entry === 'fearGreed',
                // 새로 만든 항목은 기본 선택이다: 모든 범주, 극단 구간.
                categories: entry === 'signals' ? SYMBOL_ALERT_CATEGORIES : [],
                fearGreedZones:
                    entry === 'fearGreed' ? DEFAULT_FEAR_GREED_ALERT_ZONES : [],
                // 코드 확인으로 막 신청한 경우라 전체 알림은 꺼져 있다. 곧 다시 읽어 맞춘다.
                portfolio: false,
            };
            queryClient.setQueryData(queryKey, subscribed);
            void queryClient.invalidateQueries({ queryKey });
        },
        [queryClient, queryKey, subscribedOwner, entry]
    );
    const handleGuestStopped = useCallback((): void => {
        setGuestStopped(true);
    }, []);

    return {
        state: data,
        isPending: query.isPending,
        isError: query.isError,
        queryKey,
        notice,
        setNotice,
        isGuestStopped,
        handleSubscribed,
        handleGuestStopped,
    };
}
