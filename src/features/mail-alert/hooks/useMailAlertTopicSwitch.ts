'use client';

import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import type {
    MailAlertLinkAuth,
    MailAlertTopic,
} from '@/entities/mail-alert/model';
import { useToast } from '@/shared/ui/ToastProvider';
import {
    requestAlertTopicSwitch,
    type AlertTopicSwitchOutcome,
} from '../lib/alertTopicSwitchRequest';
import { useMailAlertErrorText } from './useMailAlertErrorText';

interface UseMailAlertTopicSwitchInput {
    readonly topic: MailAlertTopic;
    /** 메일 속 서명 링크로 들어왔을 때만. 링크로는 끌 수만 있다. */
    readonly link?: MailAlertLinkAuth;
    /**
     * 스위치가 보여 줄 값을 바꾼다. 저장 전에 먼저 부르고, 실패하면 되돌리는 값으로 다시 부른다(`isRollback`이 참).
     * 되돌림은 사용자가 고른 값이 아니라 원래 값으로 돌아가는 것이다.
     */
    readonly onChange: (on: boolean, isRollback: boolean) => void;
    /** 마지막 받을 것을 꺼서 서버가 구독자 행을 지웠을 때. */
    readonly onSubscriberRemoved: () => void;
}

/** [[useMailAlertTopicSwitch]]가 스위치에 넘기는 진행 상태와 토글 함수. `toggle`은 진행 상태가 바뀌면 새로 만들어진다. */
interface UseMailAlertTopicSwitchResult {
    readonly pending: boolean;
    readonly toggle: (next: boolean) => void;
}

/**
 * 메일 설정 화면의 알림 항목 스위치 하나. 누르면 스위치를 먼저 움직이고 서버에 저장하며, 실패하면 되돌리고 이유를
 * 토스트로 알린다(DESIGN.md#DS-21). 항목마다 자기 요청의 진행 상태를 가진다(REACT.md#RQ-6).
 *
 * 메일 속 서명 링크로 들어온 화면에서는 끈 항목을 다시 켤 수 없다: 링크의 권한은 지우는 것뿐이고, 세션이나 쿠키의
 * 주소로 대신 켜면 링크가 가리키는 주소가 아닌 다른 구독에 담길 수 있다. 그때는 서버를 부르지 않고 이유를 알린다.
 */
export function useMailAlertTopicSwitch({
    topic,
    link,
    onChange,
    onSubscriberRemoved,
}: UseMailAlertTopicSwitchInput): UseMailAlertTopicSwitchResult {
    const t = useTranslations('features.mail-alert');
    const errorText = useMailAlertErrorText();
    const { showToast } = useToast();
    const { mutate, isPending } = useMutation<
        AlertTopicSwitchOutcome,
        Error,
        boolean
    >({
        mutationFn: next => requestAlertTopicSwitch(topic, next, link),
        onMutate: next => onChange(next, false),
        onSuccess: (outcome, next) => {
            if (outcome.kind === 'failed') {
                onChange(!next, true);
                showToast({ message: errorText(outcome.status) });
                return;
            }
            showToast({ message: next ? t('turnedOn') : t('turnedOff') });
            if (outcome.kind === 'stopped') onSubscriberRemoved();
        },
        onError: (_error, next) => {
            onChange(!next, true);
            showToast({ message: errorText('unavailable') });
        },
    });

    const toggle = useCallback(
        (next: boolean): void => {
            if (isPending) return;
            if (next && link !== undefined) {
                showToast({ message: t('linkOffOnly') });
                return;
            }
            mutate(next);
        },
        [isPending, link, mutate, showToast, t]
    );
    return { pending: isPending, toggle };
}
