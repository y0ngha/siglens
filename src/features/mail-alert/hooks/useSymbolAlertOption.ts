'use client';

import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import type {
    MailAlertLinkAuth,
    SymbolMailAlertKind,
} from '@/entities/mail-alert/model';
import {
    requestSymbolAlertOption,
    type AlertOptionTarget,
    type AlertTopicSwitchOutcome,
} from '../lib/alertTopicSwitchRequest';
import { useMailAlertErrorText } from './useMailAlertErrorText';

/** 저장 결과 한 문장. 종목 알림 패널은 자기 상태 줄에, 메일 설정은 토스트에 보인다. */
export interface SymbolAlertOptionNotice {
    readonly tone: 'ok' | 'error';
    readonly text: string;
}

interface UseSymbolAlertOptionInput {
    /** 선택이 붙는 종목 또는 시장. */
    readonly target: AlertOptionTarget;
    /** `signals`는 범주, `fearGreed`는 받을 공포 탐욕 구간. */
    readonly part: SymbolMailAlertKind;
    /** 범주 또는 구간 값. */
    readonly value: string;
    /** 메일 속 서명 링크로 들어왔을 때만. 링크로는 끌 수만 있다. */
    readonly link?: MailAlertLinkAuth;
    /** 화면이 보여 줄 값을 바꾼다. 저장 전에 먼저 부르고, 실패하면 되돌리는 값으로 다시 부른다. */
    readonly onChange: (on: boolean) => void;
    readonly onNotice: (notice: SymbolAlertOptionNotice) => void;
    /** 마지막 받을 것을 꺼서 서버가 구독자 행을 지웠을 때(저장이 성공한 뒤). */
    readonly onSubscriberRemoved: () => void;
    /** 저장이 성공했을 때. 패널은 여기서 서버 값으로 다시 맞춘다. */
    readonly onSaved?: () => void;
    /** 같은 종목의 저장 요청이 함께 쓰는 변이 키(진행 중 요청 수를 셀 때 쓴다). */
    readonly mutationKey?: readonly unknown[];
}

interface UseSymbolAlertOptionResult {
    readonly pending: boolean;
    readonly toggle: (next: boolean) => void;
}

/**
 * 종목 알림의 세부 선택 스위치·칩 하나. 누르면 화면 값을 먼저 바꾸고(`onChange`) 서버에 저장하며, 실패하면 되돌리고 이유를
 * 알린다(DESIGN.md#DS-21). 값마다 자기 요청의 진행 상태를 가진다(REACT.md#RQ-6). 메일 속 링크로 들어온 화면은 끈 값을 다시
 * 켤 수 없다 — 서버를 부르지 않고 이유만 알린다(항목 스위치와 같은 규칙).
 */
export function useSymbolAlertOption({
    target,
    part,
    value,
    link,
    onChange,
    onNotice,
    onSubscriberRemoved,
    onSaved,
    mutationKey,
}: UseSymbolAlertOptionInput): UseSymbolAlertOptionResult {
    const t = useTranslations('features.mail-alert');
    const errorText = useMailAlertErrorText();
    const { mutate, isPending } = useMutation<
        AlertTopicSwitchOutcome,
        Error,
        boolean
    >({
        mutationKey,
        mutationFn: on =>
            requestSymbolAlertOption({ ...target, part, value, on }, link),
        onMutate: on => onChange(on),
        onSuccess: (outcome, on) => {
            if (outcome.kind === 'failed') {
                onChange(!on);
                onNotice({ tone: 'error', text: errorText(outcome.status) });
                return;
            }
            onNotice({ tone: 'ok', text: on ? t('turnedOn') : t('turnedOff') });
            if (outcome.kind === 'stopped') {
                onSubscriberRemoved();
                return;
            }
            onSaved?.();
        },
        onError: (_error, on) => {
            onChange(!on);
            onNotice({ tone: 'error', text: errorText('unavailable') });
        },
    });

    const toggle = useCallback(
        (next: boolean): void => {
            if (isPending) return;
            if (next && link !== undefined) {
                onNotice({ tone: 'error', text: t('linkOffOnly') });
                return;
            }
            mutate(next);
        },
        [isPending, link, mutate, onNotice, t]
    );
    return { pending: isPending, toggle };
}
