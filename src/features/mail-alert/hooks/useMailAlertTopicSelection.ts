'use client';

import type { FearGreedLabel } from '@y0ngha/siglens-core';
import { useState } from 'react';
import {
    DEFAULT_FEAR_GREED_ALERT_ZONES,
    FEAR_GREED_ALERT_ZONES,
    SYMBOL_ALERT_CATEGORIES,
} from '@/entities/mail-alert/lib/mailAlertConstants';
import {
    resolveCategories,
    resolveZones,
} from '@/entities/mail-alert/lib/symbolAlertOptions';
import type {
    MailAlertLinkAuth,
    MailAlertTopic,
    SymbolAlertCategory,
} from '@/entities/mail-alert/model';
import { useToast } from '@/shared/ui/ToastProvider';
import { toggledList } from '../lib/symbolAlertState';
import type { SymbolAlertOptionBindings } from '../ui/SymbolAlertOptions';

/** 세부 선택이 있는 항목: 종목 추세·신호, 종목 공포 탐욕, 시장 공포 탐욕. 이 종류의 줄만 이 훅을 부른다. */
export type SelectableMailAlertTopic = Extract<
    MailAlertTopic,
    { kind: 'symbol' | 'symbol_fear_greed' | 'fear_greed' }
>;

interface UseMailAlertTopicSelectionInput {
    readonly topic: SelectableMailAlertTopic;
    readonly link?: MailAlertLinkAuth;
    readonly onSubscriberRemoved: () => void;
}

/**
 * 메일 설정 화면에서 종목 항목 하나의 세부 선택(받을 범주, 받을 공포 탐욕 구간)을 쥐는 상태. 줄이 쥐고 있어야 접힌 칸이
 * 사라졌다 다시 그려져도 저장 실패 때 되돌리는 값이 맞다.
 *
 * - 처음 값은 서버가 읽은 저장값이다(고르지 않은 항목은 모든 범주, 극단 구간).
 * - `reset`: 사용자가 항목을 꺼 두었다가 다시 켰다. 서버가 기본 선택으로 만들므로 화면도 기본으로 둔다.
 * - `isEmptied`: 범주를 모두 꺼서 서버가 항목을 지웠다. 줄의 스위치를 꺼진 모양으로 보인다.
 */
export function useMailAlertTopicSelection({
    topic,
    link,
    onSubscriberRemoved,
}: UseMailAlertTopicSelectionInput) {
    const { showToast } = useToast();
    const [categories, setCategories] = useState<
        readonly SymbolAlertCategory[]
    >(
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — 다른 종류의 항목은 `categories`가 없어 `resolveCategories`도 전체 범주를 돌려준다
        topic.kind === 'symbol'
            ? resolveCategories(topic.categories)
            : SYMBOL_ALERT_CATEGORIES
    );
    const [zones, setZones] = useState<readonly FearGreedLabel[]>(
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — 다른 종류의 항목은 `zones`가 없어 `resolveZones`도 기본 구간을 돌려준다
        topic.kind === 'symbol'
            ? DEFAULT_FEAR_GREED_ALERT_ZONES
            : resolveZones(topic.zones)
    );
    const bindings: SymbolAlertOptionBindings = {
        target:
            topic.kind === 'fear_greed'
                ? { market: topic.market }
                : { symbol: topic.symbol },
        link,
        onCategoryChange: (category, on) =>
            setCategories(current =>
                toggledList(SYMBOL_ALERT_CATEGORIES, current, category, on)
            ),
        onZoneChange: (zone, on) =>
            setZones(current =>
                toggledList(FEAR_GREED_ALERT_ZONES, current, zone, on)
            ),
        onNotice: notice => showToast({ message: notice.text }),
        onSubscriberRemoved,
    };
    return {
        categories,
        zones,
        bindings,
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — 다른 종류의 항목은 범주 상태를 바꾸는 길이 없어 `categories`가 비지 않는다
        isEmptied: topic.kind === 'symbol' && categories.length === 0,
        reset: (): void => {
            setCategories(SYMBOL_ALERT_CATEGORIES);
            setZones(DEFAULT_FEAR_GREED_ALERT_ZONES);
        },
    };
}
