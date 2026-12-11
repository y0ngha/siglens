/**
 * 캘린더 이벤트의 예상·이전·실제 값 줄 — 값이 있는 조각만 이어 붙인다.
 */
import { DEFAULT_LOCALE, type Locale } from '@/shared/i18n/locales';
import { formatKoreanUnits } from '@/shared/lib/formatKoreanUnits';
import { formatNum } from '@/shared/lib/formatNum';
import type { CalendarGridEvent } from '../model/calendarTypes';

/** 값 줄의 예상·이전·실제 조각 구분자. */
export const VALUE_PART_SEPARATOR = ' | ';

type ValuePartKey =
    | 'EconomicCalendarGrid.forecastPart'
    | 'EconomicCalendarGrid.previousPart'
    | 'EconomicCalendarGrid.actualPart';

/** 값 줄 조각을 푸는 번역 함수 — `widgets.economy` 번역자를 좁힌 형태. */
export type ValuePartTranslator = (
    key: ValuePartKey,
    values: { v0: string }
) => string;

/** FMP가 단위 칸에 줄여 쓰는 배수. 한국어 화면에서는 조·억·만 단위로 풀어 쓴다. */
const SCALE_MULTIPLIER: Readonly<Record<string, number>> = {
    K: 1e3,
    M: 1e6,
    B: 1e9,
    T: 1e12,
};

/** 값이 아니라 지수의 종류를 알리는 단위. 숫자만 보이면 충분하다(`340.6Index` → `340.6`). */
const DROPPED_UNIT = 'Index';

/**
 * 값 하나를 화면 글로 만든다. `Index`는 접미사를 떼고, 한국어 화면의 `K`·`M`·`B`·`T`는 `19만 1,750`·`-2,575억`처럼
 * 한국식 큰 단위로 푼다. 그 밖의 단위와 다른 로케일은 `formatNum` 그대로다.
 */
export function formatCalendarValue(
    value: number | null,
    unit: string,
    locale: Locale
): string {
    if (unit === DROPPED_UNIT) return formatNum(value, '', locale);
    const multiplier = SCALE_MULTIPLIER[unit];
    if (
        locale === DEFAULT_LOCALE &&
        multiplier !== undefined &&
        Number.isFinite(value)
    ) {
        return formatKoreanUnits((value as number) * multiplier);
    }
    return formatNum(value, unit, locale);
}

/**
 * 예상·이전·실제 값 줄을 **값이 있는 것만** 이어 붙인다. FMP가 값을 안 주는 지표(대부분
 * 연설·경매 일정)에 `N/A`를 줄지어 띄우지 않도록 유한수가 아닌 값은 라벨째 뺀다.
 *
 * 예상·이전이 둘 다 없는데 실제가 `0`이면 FMP가 아직 안 채운 자리표시값이므로 실제도 뺀다 —
 * 그대로 두면 `실제 0%`가 마치 발표된 결과처럼 읽힌다.
 */
export function buildValueParts(
    ev: CalendarGridEvent,
    t: ValuePartTranslator,
    locale: Locale
): string[] {
    const { estimate, previous, actual, unit } = ev;
    const hasBaseline = Number.isFinite(estimate) || Number.isFinite(previous);
    const showActual = Number.isFinite(actual) && (hasBaseline || actual !== 0);
    return [
        Number.isFinite(estimate)
            ? t('EconomicCalendarGrid.forecastPart', {
                  v0: formatCalendarValue(estimate, unit, locale),
              })
            : null,
        Number.isFinite(previous)
            ? t('EconomicCalendarGrid.previousPart', {
                  v0: formatCalendarValue(previous, unit, locale),
              })
            : null,
        showActual
            ? t('EconomicCalendarGrid.actualPart', {
                  v0: formatCalendarValue(actual, unit, locale),
              })
            : null,
    ].filter((part): part is string => part !== null);
}
