'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import type {
    FearGreedMailAlertState,
    MailAlertFearGreedMarket,
} from '@/entities/mail-alert/model';
import {
    requestAlertTopicSwitch,
    type AlertTopicSwitchOutcome,
} from '../lib/alertTopicSwitchRequest';
import {
    restoreMarket,
    withMarket,
    type ReadyFearGreedAlertState,
} from '../lib/fearGreedAlertState';
import { forgetGuestAlert } from '../lib/forgetGuestAlert';
import type { FearGreedAlertStateKey } from './useFearGreedAlertState';
import { useMailAlertErrorText } from './useMailAlertErrorText';
import type { SymbolAlertNotice } from './useSymbolAlertSwitch';

/** 공포 탐욕 패널의 저장 요청들이 함께 쓰는 변이 키(종목 패널의 `switchMutationKey`와 같은 이유다). */
export function fearGreedMutationKey(
    markets: readonly string[]
): readonly ['mail-alert-fear-greed-switch', string] {
    return ['mail-alert-fear-greed-switch', markets.join(',')];
}

/**
 * 시장마다 차례로 켜거나 끈다. 하나라도 실패하면 거기서 멈추고 그 결과를 돌려준다(앞 시장은 저장된 채다: 호출자가 곧 서버
 * 값으로 맞춘다). 모두 저장되면 마지막 결과다(마지막 시장을 끄며 구독이 끝났으면 `stopped`).
 */
async function switchInOrder(
    targets: readonly MailAlertFearGreedMarket[],
    next: boolean
): Promise<AlertTopicSwitchOutcome> {
    const [first, ...rest] = targets;
    if (first === undefined) return { kind: 'saved' };
    const outcome = await requestAlertTopicSwitch(
        { kind: 'fear_greed', market: first },
        next
    );
    return outcome.kind === 'failed' || rest.length === 0
        ? outcome
        : switchInOrder(rest, next);
}

interface UseFearGreedAlertSwitchInput {
    /** 패널이 묻는 시장 전부(변이 키와 저장 뒤 다시 맞출 쿼리를 정한다). */
    readonly markets: readonly MailAlertFearGreedMarket[];
    /** 이 스위치가 켜고 끄는 시장들. 시장 줄은 하나, "알림 받기" 버튼은 패널의 시장 전부다. */
    readonly targets: readonly MailAlertFearGreedMarket[];
    readonly queryKey: FearGreedAlertStateKey;
    readonly onNotice: (notice: SymbolAlertNotice) => void;
    /** 비회원이 마지막 항목을 꺼서 신청 정보가 지워졌을 때. */
    readonly onGuestStopped: () => void;
}

/**
 * 공포 탐욕 패널의 시장 스위치(또는 시장 전부를 켜는 버튼) 하나. 종목 패널의 스위치(`useSymbolAlertSwitch`)와 같은 규칙이다:
 * 캐시를 먼저 바꾸고 저장하며, 실패하면 이 스위치의 시장만 되돌리고 이유를 알린다. 저장 뒤에는 진행 중인 다른 저장이 없을 때만
 * 서버 값으로 다시 맞춘다. 시장 여럿을 켤 때는 차례로 더한다(이미 받는 시장은 서버가 그대로 둔다).
 */
export function useFearGreedAlertSwitch({
    markets,
    targets,
    queryKey,
    onNotice,
    onGuestStopped,
}: UseFearGreedAlertSwitchInput): {
    readonly pending: boolean;
    readonly toggle: (next: boolean) => void;
} {
    const queryClient = useQueryClient();
    const t = useTranslations('features.mail-alert');
    const errorText = useMailAlertErrorText();
    const mutationKey = fearGreedMutationKey(markets);
    // 누르기 전 값이 ready가 아니었으면 낙관적 값을 쓰지 않았으니 되돌릴 것도 없다. 그사이 패널이 처음(new)으로 바뀌었으면
    // 그 상태를 그대로 둔다(이전 ready로 되살리지 않는다).
    const rollback = (previous: FearGreedMailAlertState | undefined): void => {
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — ready가 아니면 아래 갱신도 current를 그대로 돌려준다
        if (previous?.status !== 'ready') return;
        queryClient.setQueryData<FearGreedMailAlertState>(queryKey, current =>
            current?.status === 'ready'
                ? targets.reduce<ReadyFearGreedAlertState>(
                      (state, market) => restoreMarket(state, previous, market),
                      current
                  )
                : current
        );
    };
    const { mutate, isPending } = useMutation<
        AlertTopicSwitchOutcome,
        Error,
        boolean,
        { readonly previous: FearGreedMailAlertState | undefined }
    >({
        mutationKey,
        mutationFn: next => switchInOrder(targets, next),
        onMutate: async next => {
            await queryClient.cancelQueries({ queryKey });
            const previous =
                queryClient.getQueryData<FearGreedMailAlertState>(queryKey);
            if (previous?.status === 'ready') {
                queryClient.setQueryData<FearGreedMailAlertState>(
                    queryKey,
                    targets.reduce<ReadyFearGreedAlertState>(
                        (state, market) => withMarket(state, market, next),
                        previous
                    )
                );
            }
            return { previous };
        },
        onSuccess: (outcome, next, context) => {
            if (outcome.kind === 'failed') {
                rollback(context.previous);
                onNotice({ tone: 'error', text: errorText(outcome.status) });
                void queryClient.invalidateQueries({ queryKey });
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
                // 서버가 쿠키도 지웠다. 다음에는 주소 확인부터다.
                forgetGuestAlert(queryClient, queryKey);
                onGuestStopped();
                return;
            }
            if (queryClient.isMutating({ mutationKey }) > 1) return;
            void queryClient.invalidateQueries({ queryKey });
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
