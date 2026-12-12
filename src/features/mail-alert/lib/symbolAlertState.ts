import type { FearGreedLabel } from '@y0ngha/siglens-core';
import {
    DEFAULT_FEAR_GREED_ALERT_ZONES,
    FEAR_GREED_ALERT_ZONES,
    SYMBOL_ALERT_CATEGORIES,
} from '@/entities/mail-alert/lib/mailAlertConstants';
import type {
    SymbolAlertCategory,
    SymbolMailAlertKind,
    SymbolMailAlertState,
} from '@/entities/mail-alert/model';

export type ReadySymbolAlertState = Extract<
    SymbolMailAlertState,
    { status: 'ready' }
>;

/** 목록에 값을 더하거나 빼고 화면 순서(`order`)로 되돌린다. */
export function toggledList<T extends string>(
    order: readonly T[],
    current: readonly T[],
    value: T,
    on: boolean
): T[] {
    return order.filter(item => (item === value ? on : current.includes(item)));
}

/**
 * 범주 하나를 켜거나 끈 뒤의 상태(낙관적 값). 고른 범주가 하나도 없으면 이 종목의 추세·신호 항목은 꺼진 것이다 — 서버가 항목을
 * 지우는 규칙과 같다.
 */
export function withCategory(
    state: ReadySymbolAlertState,
    category: SymbolAlertCategory,
    on: boolean
): ReadySymbolAlertState {
    const categories = toggledList(
        SYMBOL_ALERT_CATEGORIES,
        state.categories,
        category,
        on
    );
    return { ...state, categories, signals: categories.length > 0 };
}

/** 공포 탐욕 구간 하나를 켜거나 끈 뒤의 상태. 고른 구간이 하나도 없으면 공포 탐욕 항목은 꺼진 것이다. */
export function withZone(
    state: ReadySymbolAlertState,
    zone: FearGreedLabel,
    on: boolean
): ReadySymbolAlertState {
    const fearGreedZones = toggledList(
        FEAR_GREED_ALERT_ZONES,
        state.fearGreedZones,
        zone,
        on
    );
    return {
        ...state,
        fearGreedZones,
        fearGreed: fearGreedZones.length > 0,
    };
}

/** 항목 전체를 켜거나 끈 뒤의 상태. 켜면 기본(모든 범주, 극단 구간), 끄면 고른 것도 비운다. */
export function withTopic(
    state: ReadySymbolAlertState,
    kind: SymbolMailAlertKind,
    on: boolean
): ReadySymbolAlertState {
    return kind === 'signals'
        ? {
              ...state,
              signals: on,
              categories: on ? SYMBOL_ALERT_CATEGORIES : [],
          }
        : {
              ...state,
              fearGreed: on,
              fearGreedZones: on ? DEFAULT_FEAR_GREED_ALERT_ZONES : [],
          };
}

/** 실패해서 누르기 전으로 되돌릴 때: 그 항목(`kind`)의 값과 고른 것만 `previous`로 되돌린다. */
export function restoreTopic(
    current: ReadySymbolAlertState,
    previous: ReadySymbolAlertState,
    kind: SymbolMailAlertKind
): ReadySymbolAlertState {
    return kind === 'signals'
        ? {
              ...current,
              signals: previous.signals,
              categories: previous.categories,
          }
        : {
              ...current,
              fearGreed: previous.fearGreed,
              fearGreedZones: previous.fearGreedZones,
          };
}
