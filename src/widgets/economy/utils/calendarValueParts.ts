/**
 * 캘린더 이벤트의 예상·이전·실제 값 줄 — 값이 있는 조각만 이어 붙인다.
 */
import { MARKET_ARTICLE_USD_LABEL } from '@/shared/config/marketArticle';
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
 * 금액(재정수지·무역수지)을 싣는 이벤트. FMP 단위 칸은 배수(`B`)만 알려 주고 통화는 비어 있어,
 * 수치만 보면 `-2,575억`이 무슨 돈인지 알 수 없다. 이 캘린더는 미국 지표 중심이라 달러로 붙인다.
 */
const MONEY_EVENT_PATTERN =
    /\b(budget balance|budget (deficit|surplus)|balance of trade|(goods )?trade balance|trade (deficit|surplus))\b/i;

/** 이벤트 이름이 금액 지표면 통화 표기(`달러`), 아니면 `null`. */
export function calendarCurrencyOf(event: string): string | null {
    return MONEY_EVENT_PATTERN.test(event) ? MARKET_ARTICLE_USD_LABEL : null;
}

/** 단위 칸이 배수(K·M·B·T) 또는 값 종류(`Index`)라 숫자만 남기거나 큰 단위로 푸는 경우. */
export function isRewrittenCalendarUnit(unit: string): boolean {
    return unit === DROPPED_UNIT || Object.hasOwn(SCALE_MULTIPLIER, unit);
}

/**
 * 값 하나를 화면 글로 만든다. `Index`는 접미사를 떼고, 한국어 화면의 `K`·`M`·`B`·`T`는 `19만 1,750`·`-2,575억`처럼
 * 한국식 큰 단위로 푼다. 금액 지표(`currency`가 있다)는 `-1,830억 달러`처럼 통화를 뒤에 붙인다.
 * 그 밖의 단위와 다른 로케일은 `formatNum` 그대로다.
 */
export function formatCalendarValue(
    value: number | null,
    unit: string,
    locale: Locale,
    currency: string | null = null
): string {
    if (unit === DROPPED_UNIT) return formatNum(value, '', locale);
    const multiplier = SCALE_MULTIPLIER[unit];
    if (
        locale === DEFAULT_LOCALE &&
        multiplier !== undefined &&
        Number.isFinite(value)
    ) {
        const amount = formatKoreanUnits((value as number) * multiplier);
        return currency === null ? amount : `${amount} ${currency}`;
    }
    return formatNum(value, unit, locale);
}

/**
 * 실제값이 발표된 결과인가. 예상·이전이 둘 다 없는데 실제가 `0`이면 FMP가 아직 안 채운 자리표시값이다(대부분 연설·경매 일정).
 */
export function hasActualResult({
    estimate,
    previous,
    actual,
}: Pick<CalendarGridEvent, 'estimate' | 'previous' | 'actual'>): boolean {
    const hasBaseline = Number.isFinite(estimate) || Number.isFinite(previous);
    return Number.isFinite(actual) && (hasBaseline || actual !== 0);
}

/**
 * 예상·이전·실제 값 줄을 **값이 있는 것만** 이어 붙인다. FMP가 값을 안 주는 지표(대부분
 * 연설·경매 일정)에 `N/A`를 줄지어 띄우지 않도록 유한수가 아닌 값은 라벨째 뺀다.
 *
 * 자리표시값 `0`({@link hasActualResult})도 뺀다 — 그대로 두면 `실제 0%`가 마치 발표된 결과처럼 읽힌다.
 */
export function buildValueParts(
    ev: CalendarGridEvent,
    t: ValuePartTranslator,
    locale: Locale
): string[] {
    const { estimate, previous, actual, unit } = ev;
    const currency = calendarCurrencyOf(ev.event);
    return [
        Number.isFinite(estimate)
            ? t('EconomicCalendarGrid.forecastPart', {
                  v0: formatCalendarValue(estimate, unit, locale, currency),
              })
            : null,
        Number.isFinite(previous)
            ? t('EconomicCalendarGrid.previousPart', {
                  v0: formatCalendarValue(previous, unit, locale, currency),
              })
            : null,
        hasActualResult(ev)
            ? t('EconomicCalendarGrid.actualPart', {
                  v0: formatCalendarValue(actual, unit, locale, currency),
              })
            : null,
    ].filter((part): part is string => part !== null);
}
