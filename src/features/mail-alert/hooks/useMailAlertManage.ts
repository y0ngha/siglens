'use client';

import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { cancelPriceAlertAction } from '@/entities/mail-alert/actions/cancelPriceAlertAction';
import { setMailAlertIncludePortfolioAction } from '@/entities/mail-alert/actions/setMailAlertIncludePortfolioAction';
import { unsubscribeMailAlertAction } from '@/entities/mail-alert/actions/unsubscribeMailAlertAction';
import { topicKey } from '@/entities/mail-alert/lib/topics';
import type {
    MailAlertChangeResult,
    MailAlertLinkAuth,
    MailAlertTopic,
} from '@/entities/mail-alert/model';
import { useToast } from '@/shared/ui/ToastProvider';
import { useMailAlertErrorText } from './useMailAlertErrorText';

interface UseMailAlertManageInput<
    T extends { readonly topic: MailAlertTopic },
    A extends { readonly id: string },
    F extends { readonly id: string },
> {
    /** 화면에 그릴 항목들(서버가 번역한 이름을 함께 든다). */
    readonly topics: readonly T[];
    /** 진행 중인 가격대 알림. */
    readonly priceAlerts: readonly A[];
    /** 최근에 알린 가격대 알림. */
    readonly firedPriceAlerts: readonly F[];
    /** 회원이면 현재 값, 아니면 `null`(스위치를 보이지 않는다). */
    readonly includePortfolio: boolean | null;
    /** 렌더 시점에 구독자 행이 있었는지(서버가 읽은 값). */
    readonly hasSubscriber: boolean;
    /** 메일 속 서명 링크로 들어왔을 때만. 아니면 서버가 세션·쿠키로 소유자를 정한다. */
    readonly link?: MailAlertLinkAuth;
}

/** 항목 한 줄: 안정된 키(React key이자 꺼 둔 항목을 가리키는 값), 원래 항목, 지금 켜져 있는지. */
export interface MailAlertManageTopicRow<T> {
    readonly key: string;
    readonly item: T;
    readonly on: boolean;
}

/** 이미 없는 것(`not_found`)도 화면에서는 뺀다 — 끄려던 목적이 이미 이뤄졌다. */
function isGone(result: MailAlertChangeResult): boolean {
    return (
        result.status === 'ok' ||
        result.status === 'subscriber_removed' ||
        result.status === 'not_found'
    );
}

/**
 * 메일 설정 화면 알림 구역의 변경들 가운데 항목 스위치(`useMailAlertTopicSwitch`) 밖의 것: 꺼 둔 항목, 가격대 알림
 * 지우기, 보유종목·관심종목 전체 스위치, 알림 모두 끄기. 요청마다 자기 진행 상태와 결과를 가진다(REACT.md#RQ-6).
 *
 * 마지막 받을 것을 끄면 서버가 구독자 행도 지운다(`subscriber_removed`). 비회원(쿠키나 링크로 들어온 화면)은 그
 * 순간 신청 정보가 사라져 다시 켤 수 없으므로 끝난 상태(`isAllStopped`)가 된다. 회원은 계정 주소로 다시 켤 수 있어
 * 스위치가 모두 꺼진 화면에 그대로 머문다. 알림 모두 끄기는 누구에게나 끝난 상태다.
 *
 * "알림 모두 끄기"(`canStopAll`)는 구독자 행이 있는 동안 늘 보인다 — 받는 항목이 하나도 없어도(알린 가격대 알림만
 * 남은 비회원) 메일의 수신거부 링크로 온 사람이 신청 정보를 지울 수 있어야 한다. 회원 화면에서 마지막 것을 꺼 행이
 * 지워지면 지울 것이 없으니 숨기고, 다시 무언가를 켜면 보인다.
 */
export function useMailAlertManage<
    T extends { readonly topic: MailAlertTopic },
    A extends { readonly id: string },
    F extends { readonly id: string },
>({
    topics,
    priceAlerts,
    firedPriceAlerts,
    includePortfolio,
    hasSubscriber,
    link,
}: UseMailAlertManageInput<T, A, F>) {
    const isMember = includePortfolio !== null;
    const [offKeys, setOffKeys] = useState<readonly string[]>([]);
    const [removedAlertIds, setRemovedAlertIds] = useState<readonly string[]>(
        []
    );
    const [isAllStopped, setAllStopped] = useState(false);
    const [isSubscriberRemoved, setSubscriberRemoved] = useState(false);
    const [portfolioOn, setPortfolioOn] = useState(includePortfolio === true);

    const t = useTranslations('features.mail-alert');
    const errorText = useMailAlertErrorText();
    const { showToast } = useToast();

    const cancelAlert = useMutation<MailAlertChangeResult, Error, string>({
        mutationFn: alertId => cancelPriceAlertAction(alertId, link),
        onSuccess: (result, alertId) => {
            if (result.status === 'subscriber_removed') {
                setSubscriberRemoved(true);
                if (!isMember) setAllStopped(true);
            }
            if (isGone(result)) {
                setRemovedAlertIds(ids => [...ids, alertId]);
            }
        },
    });
    const unsubscribeAll = useMutation<MailAlertChangeResult, Error, void>({
        mutationFn: () => unsubscribeMailAlertAction(link),
        onSuccess: result => {
            if (isGone(result)) setAllStopped(true);
        },
    });
    const setPortfolio = useMutation<MailAlertChangeResult, Error, boolean>({
        mutationFn: value => setMailAlertIncludePortfolioAction(value),
        onMutate: value => setPortfolioOn(value),
        onSuccess: (result, value) => {
            if (result.status === 'subscriber_removed') {
                setSubscriberRemoved(true);
            }
            if (
                result.status === 'ok' ||
                result.status === 'subscriber_removed'
            ) {
                showToast({
                    message: value ? t('turnedOn') : t('turnedOff'),
                });
                return;
            }
            setPortfolioOn(!value);
            showToast({ message: errorText(result.status) });
        },
        onError: (_error, value) => {
            setPortfolioOn(!value);
            showToast({ message: errorText('unavailable') });
        },
    });

    const setTopicOn = useCallback((key: string, on: boolean): void => {
        setOffKeys(keys =>
            on ? keys.filter(k => k !== key) : [...new Set([...keys, key])]
        );
    }, []);
    const handleSubscriberRemoved = useCallback((): void => {
        setSubscriberRemoved(true);
        if (!isMember) setAllStopped(true);
    }, [isMember]);

    const off = new Set(offKeys);
    const topicRows: readonly MailAlertManageTopicRow<T>[] = topics.map(
        item => {
            const key = topicKey(item.topic);
            return { key, item, on: !off.has(key) };
        }
    );
    const removedAlerts = new Set(removedAlertIds);
    const visibleAlerts = priceAlerts.filter(
        alert => !removedAlerts.has(alert.id)
    );
    const visibleFired = firedPriceAlerts.filter(
        alert => !removedAlerts.has(alert.id)
    );
    const hasSomethingOn =
        topicRows.some(row => row.on) ||
        portfolioOn ||
        visibleAlerts.length > 0;
    const canStopAll =
        hasSomethingOn || (hasSubscriber && !isSubscriberRemoved);

    return {
        topicRows,
        visibleAlerts,
        visibleFired,
        canStopAll,
        setTopicOn,
        handleSubscriberRemoved,
        isAllStopped,
        portfolioOn,
        cancelAlert,
        unsubscribeAll,
        setPortfolio,
    };
}
