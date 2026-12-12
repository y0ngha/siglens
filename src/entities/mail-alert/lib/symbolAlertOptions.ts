import type { FearGreedLabel, SignalType } from '@y0ngha/siglens-core';
import type { MailAlertChange, SymbolAlertCategory } from '../model';
import {
    DEFAULT_FEAR_GREED_ALERT_ZONES,
    FEAR_GREED_ALERT_ZONES,
    SIGNAL_ALERT_CATEGORY,
    SYMBOL_ALERT_CATEGORIES,
} from './mailAlertConstants';

/** `mail_alert_topics.options`에서 읽은 값. 모양과 값은 믿지 않고 이 파일이 걸러 쓴다. */
type StoredOptions =
    | {
          readonly categories?: unknown;
          readonly zones?: unknown;
      }
    | null
    | undefined;

/** 허용 목록에 있는 값만 남기고 화면 순서(`order`)로 정렬한다. 중복은 하나로 접는다. */
function keepKnown<T extends string>(
    order: readonly T[],
    values: readonly unknown[]
): T[] {
    return order.filter(item => values.includes(item));
}

function listOf(value: unknown): readonly unknown[] {
    return Array.isArray(value) ? value : [];
}

/**
 * 저장된 `symbol` 항목의 세부 선택 → 받을 범주. 선택이 없거나(`null`) 알아볼 수 있는 값이 하나도 없으면 `undefined`다 —
 * 모든 범주를 받는 기존 동작이다. 모르는 값(나중에 지운 범주)은 버린다.
 */
export function categoriesFromStored(
    options: StoredOptions
): readonly SymbolAlertCategory[] | undefined {
    const known = keepKnown(
        SYMBOL_ALERT_CATEGORIES,
        listOf(options?.categories)
    );
    return known.length === 0 ? undefined : known;
}

/** 저장된 `symbol_fear_greed` 항목의 세부 선택 → 받을 구간. 없으면 `undefined`(극단 구간). */
export function zonesFromStored(
    options: StoredOptions
): readonly FearGreedLabel[] | undefined {
    const known = keepKnown(FEAR_GREED_ALERT_ZONES, listOf(options?.zones));
    return known.length === 0 ? undefined : known;
}

/** 항목이 받는 범주 전부(세부 선택이 없으면 다섯 모두). */
export function resolveCategories(
    categories: readonly SymbolAlertCategory[] | undefined
): readonly SymbolAlertCategory[] {
    return categories ?? SYMBOL_ALERT_CATEGORIES;
}

/** 항목이 받는 구간 전부(세부 선택이 없으면 극단 둘). */
export function resolveZones(
    zones: readonly FearGreedLabel[] | undefined
): readonly FearGreedLabel[] {
    return zones ?? DEFAULT_FEAR_GREED_ALERT_ZONES;
}

function sameSet(left: readonly string[], right: readonly string[]): boolean {
    return (
        left.length === right.length && left.every(item => right.includes(item))
    );
}

/**
 * 고른 범주 → 저장 값. 다섯을 모두 고르면 `null`이다: 세부 선택이 없던 기존 행과 같은 표현이라 한 상태가 한 모양으로만
 * 저장된다.
 */
export function categoriesToStored(
    categories: readonly SymbolAlertCategory[]
): { categories: SymbolAlertCategory[] } | null {
    const ordered = keepKnown(SYMBOL_ALERT_CATEGORIES, categories);
    return sameSet(ordered, SYMBOL_ALERT_CATEGORIES)
        ? null
        : { categories: ordered };
}

/** 고른 구간 → 저장 값. 극단 둘만 고르면 `null`(기존 동작과 같은 표현). */
export function zonesToStored(
    zones: readonly FearGreedLabel[]
): { zones: FearGreedLabel[] } | null {
    const ordered = keepKnown(FEAR_GREED_ALERT_ZONES, zones);
    return sameSet(ordered, DEFAULT_FEAR_GREED_ALERT_ZONES)
        ? null
        : { zones: ordered };
}

/**
 * 달라진 점 한 줄이 어느 범주인지. 가격대 줄(`level`)은 지지선·저항선, 진입 구간과 무효화 기준(`plan_zone`,
 * `plan_stopped`)은 매매 계획이다.
 */
export function categoryOfChange(change: MailAlertChange): SymbolAlertCategory {
    switch (change.kind) {
        case 'trend':
            return 'trend';
        case 'level':
            return 'level';
        case 'plan_zone':
        case 'plan_stopped':
            return 'plan';
    }
}

/** 새 신호 유형의 방향 범주. 방향을 알 수 없는 유형은 `null`이다. */
export function categoryOfSignal(
    signalType: SignalType
): 'bullish' | 'bearish' | null {
    return SIGNAL_ALERT_CATEGORY[signalType] ?? null;
}
