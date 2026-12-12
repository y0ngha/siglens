'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';
import type {
    MailAlertChangeResult,
    MailAlertLinkAuth,
    MailAlertTopic,
} from '@/entities/mail-alert/model';
import {
    BUTTON_OUTLINE,
    BUTTON_OUTLINE_DANGER,
} from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { Switch } from '@/shared/ui/Switch';
import {
    useMailAlertErrorText,
    type MailAlertErrorStatus,
} from '../hooks/useMailAlertErrorText';
import { useMailAlertManage } from '../hooks/useMailAlertManage';
import {
    useMailAlertTopicSelection,
    type SelectableMailAlertTopic,
} from '../hooks/useMailAlertTopicSelection';
import { useMailAlertTopicSwitch } from '../hooks/useMailAlertTopicSwitch';
import {
    MailAlertPriceAlerts,
    type MailAlertManageFiredAlert,
    type MailAlertManagePriceAlert,
} from './MailAlertPriceAlerts';
import { MailAlertTopicOptions } from './MailAlertTopicOptions';

/**
 * 변경 결과에서 사용자에게 알릴 오류만 꺼낸다. 이미 없는 항목(`not_found`)은 끄려던 목적이 이뤄진 상태라 오류가
 * 아니다.
 */
function errorStatusOf(
    result: MailAlertChangeResult | undefined
): MailAlertErrorStatus | null {
    if (result === undefined) return null;
    return result.status === 'ok' ||
        result.status === 'subscriber_removed' ||
        result.status === 'not_found'
        ? null
        : result.status;
}

/** 서버가 항목마다 번역해 넘기는 표시 이름(종목 이름, 신호 이름, 시장 이름이 든 문장). */
export interface MailAlertManageTopic {
    readonly topic: MailAlertTopic;
    readonly label: string;
}

const ROW = 'flex min-h-11 items-center justify-between gap-4 py-3';
const ROW_LABEL = 'text-sm text-secondary-100';

interface TopicRowProps {
    /** 항목의 안정된 키(훅이 계산한다). */
    readonly topicId: string;
    readonly item: MailAlertManageTopic;
    readonly on: boolean;
    readonly link?: MailAlertLinkAuth;
    readonly onChange: (key: string, on: boolean) => void;
    readonly onSubscriberRemoved: () => void;
}

interface TopicRowFrameProps {
    readonly label: string;
    readonly shown: boolean;
    readonly pending: boolean;
    readonly onToggle: (next: boolean) => void;
    /** 켜져 있을 때 줄 아래에 붙는 칸. */
    readonly children?: ReactNode;
}

/** 항목 한 줄의 틀: 이름과 스위치, 그 아래 칸. */
function TopicRowFrame({
    label,
    shown,
    pending,
    onToggle,
    children,
}: TopicRowFrameProps) {
    const labelId = useId();
    return (
        <li className="py-3">
            <div className="flex min-h-11 items-center justify-between gap-4">
                <span id={labelId} className={ROW_LABEL}>
                    {label}
                </span>
                <Switch
                    checked={shown}
                    onCheckedChange={onToggle}
                    pending={pending}
                    labelledBy={labelId}
                />
            </div>
            {children}
        </li>
    );
}

interface SelectableTopicRowProps extends Omit<TopicRowProps, 'item'> {
    readonly item: MailAlertManageTopic & {
        readonly topic: SelectableMailAlertTopic;
    };
}

/**
 * 세부 선택이 있는 항목(종목의 추세·신호와 공포 탐욕, 시장 공포 탐욕) 한 줄. 켜져 있으면 받을 알림을 고르는 접힌 칸이 아래에 붙는다 — 범주를 모두 끄면 서버가
 * 항목을 지우므로 줄도 꺼진 모양이 된다. 세부 선택 상태는 이 줄만 쥔다(다른 종류의 줄은 이 훅을 부르지 않는다).
 */
function SelectableTopicRow({
    topicId,
    item,
    on,
    link,
    onChange,
    onSubscriberRemoved,
}: SelectableTopicRowProps) {
    const { topic } = item;
    const selection = useMailAlertTopicSelection({
        topic,
        link,
        onSubscriberRemoved,
    });
    const { pending, toggle } = useMailAlertTopicSwitch({
        topic,
        link,
        onChange: (next, isRollback) => {
            // 사용자가 다시 켠 항목은 서버가 기본 선택으로 만든다. 되돌림(꺼 보려다 실패)은 원래 선택을 그대로 둔다.
            if (next && !isRollback) selection.reset();
            onChange(topicId, next);
        },
        onSubscriberRemoved,
    });
    const shown = on && !selection.isEmptied;
    return (
        <TopicRowFrame
            label={item.label}
            shown={shown}
            pending={pending}
            onToggle={toggle}
        >
            {shown && (
                <MailAlertTopicOptions
                    kind={topic.kind}
                    categories={selection.categories}
                    zones={selection.zones}
                    bindings={selection.bindings}
                />
            )}
        </TopicRowFrame>
    );
}

/** 세부 선택이 없는 항목(신호 허브, 시장 글) 한 줄: 이름과 스위치뿐이다. */
function PlainTopicRow({
    topicId,
    item,
    on,
    link,
    onChange,
    onSubscriberRemoved,
}: TopicRowProps) {
    const { pending, toggle } = useMailAlertTopicSwitch({
        topic: item.topic,
        link,
        onChange: next => onChange(topicId, next),
        onSubscriberRemoved,
    });
    return (
        <TopicRowFrame
            label={item.label}
            shown={on}
            pending={pending}
            onToggle={toggle}
        />
    );
}

/** 항목 한 줄: 종류에 따라 세부 선택이 있는 줄과 없는 줄로 나뉜다. 줄마다 자기 저장 요청과 진행 상태를 가진다. */
function TopicRow(props: TopicRowProps) {
    const { item } = props;
    if (
        item.topic.kind === 'symbol' ||
        item.topic.kind === 'symbol_fear_greed' ||
        item.topic.kind === 'fear_greed'
    ) {
        return (
            <SelectableTopicRow
                {...props}
                item={{ ...item, topic: item.topic }}
            />
        );
    }
    return <PlainTopicRow {...props} />;
}

interface MailAlertManageProps {
    readonly maskedEmail: string;
    readonly topics: readonly MailAlertManageTopic[];
    /** 진행 중인 가격대 알림. 공개 전이거나 없으면 빈 배열이다. */
    readonly priceAlerts: readonly MailAlertManagePriceAlert[];
    /** 최근에 알린 가격대 알림. */
    readonly firedPriceAlerts: readonly MailAlertManageFiredAlert[];
    readonly includePortfolio: boolean | null;
    /** 구독자 행이 있는지. 있으면 받는 항목이 없어도 "알림 모두 끄기"를 둔다. */
    readonly hasSubscriber: boolean;
    readonly link?: MailAlertLinkAuth;
}

/**
 * 메일 설정의 "알림" 구역 본문(`/email-report`와 `/email-report/alerts`가 같은 부품을 쓴다): 받는 주소, 항목별
 * 스위치, 보유종목과 관심종목 전체 스위치(회원), 가격대 알림(지우기), 알림 모두 끄기(한 번 더 묻는다). 스위치는
 * 누르면 바로 저장하고 결과를 토스트로 알린다. 끈 항목은 이 화면에 머무는 동안 꺼진 스위치로 남아 다시 켤 수 있다.
 * 모두 끄면 서버가 신청 정보와 발송 기록을 지운 뒤 완료 문구만 남는다. "알림 모두 끄기"와 메일의 수신거부 링크가
 * 오는 자리(`#unsubscribe`)는 구독자 행이 있는 동안 늘 있다(`useMailAlertManage`의 `canStopAll`).
 */
export function MailAlertManage({
    maskedEmail,
    topics,
    priceAlerts,
    firedPriceAlerts,
    includePortfolio,
    hasSubscriber,
    link,
}: MailAlertManageProps) {
    const t = useTranslations('features.mail-alert');
    const errorText = useMailAlertErrorText();
    const portfolioLabelId = useId();
    const [isConfirmingStopAll, setConfirmingStopAll] = useState(false);
    const manage = useMailAlertManage({
        topics,
        priceAlerts,
        firedPriceAlerts,
        includePortfolio,
        hasSubscriber,
        link,
    });

    if (manage.isAllStopped) {
        return (
            <p role="status" className="text-sm text-secondary-200">
                {t('allStopped')}
            </p>
        );
    }
    const { visibleAlerts, visibleFired } = manage;
    const hasNothingListed =
        topics.length === 0 &&
        visibleAlerts.length === 0 &&
        visibleFired.length === 0;
    const failureStatus = [manage.cancelAlert, manage.unsubscribeAll]
        .map(mutation => errorStatusOf(mutation.data))
        .find(status => status !== null);

    return (
        <div className="space-y-4">
            <p className="text-sm text-secondary-300">
                {t('sendTo', { email: maskedEmail })}
            </p>
            <div>
                {hasNothingListed && (
                    <p className="text-sm text-secondary-400">
                        {t('noTopics')}
                    </p>
                )}
                <ul className="divide-y divide-secondary-700">
                    {manage.topicRows.map(row => (
                        <TopicRow
                            key={row.key}
                            topicId={row.key}
                            item={row.item}
                            on={row.on}
                            link={link}
                            onChange={manage.setTopicOn}
                            onSubscriberRemoved={manage.handleSubscriberRemoved}
                        />
                    ))}
                    {includePortfolio !== null && (
                        <li className={ROW}>
                            <div>
                                <span
                                    id={portfolioLabelId}
                                    className={cn(ROW_LABEL, 'block')}
                                >
                                    {t('portfolioAll')}
                                </span>
                                <span className="mt-0.5 block text-xs text-secondary-400">
                                    {t('portfolioAllHint')}
                                </span>
                            </div>
                            <Switch
                                checked={manage.portfolioOn}
                                onCheckedChange={next => {
                                    if (!manage.setPortfolio.isPending) {
                                        manage.setPortfolio.mutate(next);
                                    }
                                }}
                                pending={manage.setPortfolio.isPending}
                                labelledBy={portfolioLabelId}
                            />
                        </li>
                    )}
                </ul>
            </div>
            <MailAlertPriceAlerts
                alerts={visibleAlerts}
                fired={visibleFired}
                pendingId={
                    manage.cancelAlert.isPending
                        ? (manage.cancelAlert.variables ?? null)
                        : null
                }
                onCancel={alertId => manage.cancelAlert.mutate(alertId)}
            />
            {/* 늘 렌더해 두는 알림 자리(내용이 생길 때 읽힌다). 비어 있을 때는 높이를 차지하지 않는다. */}
            <p aria-live="polite" className="text-sm text-ui-danger-text">
                {failureStatus === undefined || failureStatus === null
                    ? null
                    : errorText(failureStatus)}
            </p>
            {manage.canStopAll && (
                // 메일 하단의 수신거부 링크(`#unsubscribe`)가 이 자리로 온다. `scroll-mt-24`가 sticky 헤더 아래로 내린다.
                <div
                    id="unsubscribe"
                    className="scroll-mt-24 space-y-3 border-t border-secondary-700 pt-4"
                >
                    {isConfirmingStopAll ? (
                        <div className="space-y-3">
                            <p className="text-sm text-secondary-300">
                                {t('stopAllConfirm')}
                            </p>
                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    aria-disabled={
                                        manage.unsubscribeAll.isPending
                                    }
                                    onClick={() => {
                                        if (!manage.unsubscribeAll.isPending) {
                                            manage.unsubscribeAll.mutate();
                                        }
                                    }}
                                    className={cn(
                                        BUTTON_OUTLINE_DANGER,
                                        'h-11 px-4 text-sm'
                                    )}
                                >
                                    {t('stopAllYes')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setConfirmingStopAll(false)}
                                    className={cn(
                                        BUTTON_OUTLINE,
                                        'h-11 px-4 text-sm'
                                    )}
                                >
                                    {t('cancel')}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={() => setConfirmingStopAll(true)}
                            className={cn(
                                BUTTON_OUTLINE_DANGER,
                                'h-11 px-4 text-sm'
                            )}
                        >
                            {t('stopAll')}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
