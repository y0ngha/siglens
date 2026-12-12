'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import type {
    SymbolMailAlertKind,
    SymbolMailAlertState,
} from '@/entities/mail-alert/model';
import type { QUERY_KEYS } from '@/shared/config/queryConfig';
import {
    requestAlertTopicSwitch,
    type AlertTopicSwitchOutcome,
} from '../lib/alertTopicSwitchRequest';
import { setGuestAlertKnown } from '../lib/guestAlertIdentity';
import { restoreTopic, withTopic } from '../lib/symbolAlertState';
import { symbolAlertTopic } from '../lib/symbolAlertTopic';
import { useMailAlertErrorText } from './useMailAlertErrorText';

/** 패널의 상태 줄에 띄우는 한 문장. */
export interface SymbolAlertNotice {
    readonly tone: 'ok' | 'error';
    readonly text: string;
}

interface UseSymbolAlertSwitchInput {
    readonly symbol: string;
    readonly kind: SymbolMailAlertKind;
    readonly queryKey: ReturnType<typeof QUERY_KEYS.mailAlertSymbolState>;
    /**
     * 저장 결과 문장. 패널은 모달이라 그 위에 토스트를 띄울 수 없어(토스트는 모달 아래 층이다) 패널 안의 상태 줄이
     * 받아 보여 준다.
     */
    readonly onNotice: (notice: SymbolAlertNotice) => void;
    /** 비회원이 마지막 항목을 꺼서 신청 정보가 지워졌을 때. 패널이 끝난 상태를 보인다. */
    readonly onGuestStopped: () => void;
}

/** [[useSymbolAlertSwitch]]가 스위치에 넘기는 진행 상태와 토글 함수. `toggle`은 진행 상태가 바뀌면 새로 만들어진다. */
interface UseSymbolAlertSwitchResult {
    readonly pending: boolean;
    readonly toggle: (next: boolean) => void;
}

/**
 * 한 종목의 스위치 저장 요청들이 함께 쓰는 변이 키(항목 스위치와 세부 선택 스위치가 함께 쓴다). 스위치를 잇달아 누르면 요청이 겹치는데,
 * 먼저 끝난 요청이 상태를 다시 읽으면 아직 저장 중인 다른 스위치의 낙관적 값이 서버의 옛 값으로 덮여 깜빡인다.
 */
export function switchMutationKey(symbol: string) {
    return ['mail-alert-symbol-switch', symbol.toUpperCase()] as const;
}

/**
 * 종목 알림 패널의 스위치 하나. 누르면 캐시의 상태를 먼저 바꾸고(스위치가 바로 움직인다) 서버에 저장한다.
 * 실패하면 누르기 전 상태로 되돌리고 이유를 알린다(DESIGN.md#DS-21). 스위치마다 자기 요청의 진행 상태를 가진다
 * (REACT.md#RQ-6). 저장 뒤에는 서버 값으로 다시 맞춘다(다른 탭에서 바뀐 값도 따라온다) — 같은 종목의 다른 스위치
 * 저장이 아직 진행 중이면 맞추지 않고 마지막으로 끝나는 요청이 맞춘다. 되돌릴 때도 이 스위치의 값만 되돌린다.
 */
export function useSymbolAlertSwitch({
    symbol,
    kind,
    queryKey,
    onNotice,
    onGuestStopped,
}: UseSymbolAlertSwitchInput): UseSymbolAlertSwitchResult {
    const queryClient = useQueryClient();
    const t = useTranslations('features.mail-alert');
    const errorText = useMailAlertErrorText();
    const mutationKey = switchMutationKey(symbol);
    /** 실패하면 이 스위치의 값만 누르기 전으로 되돌린다(다른 스위치의 낙관적 값은 건드리지 않는다). */
    const rollback = (previous: SymbolMailAlertState | undefined): void => {
        if (previous?.status !== 'ready') {
            queryClient.setQueryData(queryKey, previous);
            return;
        }
        queryClient.setQueryData<SymbolMailAlertState>(queryKey, current =>
            current?.status === 'ready'
                ? restoreTopic(current, previous, kind)
                : previous
        );
    };
    /**
     * 진행 중인 같은 종목의 스위치 저장이 이 요청 하나뿐일 때만 서버 값으로 다시 맞춘다. `onSuccess`가 불리는 시점에는
     * 이 요청도 아직 pending으로 세어진다(TanStack v5는 콜백 뒤에 상태를 success로 바꾼다).
     */
    const resync = (): void => {
        if (queryClient.isMutating({ mutationKey }) > 1) return;
        void queryClient.invalidateQueries({ queryKey });
    };
    const { mutate, isPending } = useMutation<
        AlertTopicSwitchOutcome,
        Error,
        boolean,
        { readonly previous: SymbolMailAlertState | undefined }
    >({
        mutationKey,
        mutationFn: next =>
            requestAlertTopicSwitch(symbolAlertTopic(symbol, kind), next),
        onMutate: async next => {
            await queryClient.cancelQueries({ queryKey });
            const previous =
                queryClient.getQueryData<SymbolMailAlertState>(queryKey);
            if (previous?.status === 'ready') {
                queryClient.setQueryData<SymbolMailAlertState>(
                    queryKey,
                    withTopic(previous, kind, next)
                );
            }
            return { previous };
        },
        onSuccess: (outcome, next, context) => {
            if (outcome.kind === 'failed') {
                rollback(context.previous);
                onNotice({ tone: 'error', text: errorText(outcome.status) });
                return;
            }
            onNotice({
                tone: 'ok',
                text: next ? t('turnedOn') : t('turnedOff'),
            });
            if (
                outcome.kind === 'stopped' &&
                context.previous?.status === 'ready' &&
                context.previous.owner === 'guest'
            ) {
                // 서버가 쿠키도 지웠다 — 다음에는 주소 확인부터다.
                setGuestAlertKnown(false);
                const stopped: SymbolMailAlertState = {
                    status: 'new',
                    accountEmail: null,
                };
                queryClient.setQueryData(queryKey, stopped);
                onGuestStopped();
                return;
            }
            resync();
        },
        onError: (_error, _next, context) => {
            rollback(context?.previous);
            onNotice({ tone: 'error', text: errorText('unavailable') });
        },
    });

    const toggle = useCallback(
        (next: boolean): void => {
            if (!isPending) mutate(next);
        },
        [isPending, mutate]
    );
    return { pending: isPending, toggle };
}
