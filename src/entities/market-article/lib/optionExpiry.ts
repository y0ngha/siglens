import { addUtcIsoDays } from '@/shared/lib/isoDate';
import type { OptionExpiryKind } from '../model';

export type OptionExpiryMarket = 'us' | 'kr';

/**
 * 월물 옵션 만기 규칙. 미국 주가지수·개별주식 옵션은 매달 셋째 금요일, 한국 코스피200 옵션은 매달 둘째 목요일이다. 요일은
 * `Date#getUTCDay` 번호(일요일 0)다.
 */
const EXPIRY_RULE: Readonly<
    Record<OptionExpiryMarket, { weekday: number; nth: number }>
> = {
    us: { weekday: 5, nth: 3 },
    kr: { weekday: 4, nth: 2 },
};

/** 선물과 옵션이 함께 만기되는 달(미국 쿼드러플 위칭, 한국 선물·옵션 동시 만기). */
const QUARTERLY_MONTHS: ReadonlySet<number> = new Set([3, 6, 9, 12]);

/**
 * 만기일이 휴장이면 직전 거래일로 앞당긴다(두 시장 모두 같은 규칙). 한국은 추석 연휴가 한글날까지 이어지면 일주일을 꼬박
 * 앞당긴다(2025년 10월물은 9일에서 2일로). 상한은 그보다 넉넉히 잡되 잘못된 휴장 달력에서 끝없이 헤매지 않게 둔다.
 */
const MAX_SHIFT_DAYS = 10;

const DAYS_PER_WEEK = 7;

function pad2(value: number): string {
    return String(value).padStart(2, '0');
}

/** `year`년 `month`월(1~12)의 `nth`번째 `weekday` 날짜(`YYYY-MM-DD`). */
function nthWeekdayOfMonth(
    year: number,
    month: number,
    weekday: number,
    nth: number
): string {
    const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const offset = (weekday - firstWeekday + DAYS_PER_WEEK) % DAYS_PER_WEEK;
    const day = 1 + offset + (nth - 1) * DAYS_PER_WEEK;
    return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * 그 달의 월물 옵션 만기일(`YYYY-MM-DD`). 규칙의 날이 휴장이면 직전 거래일이다. 상한 안에 거래일이 없으면(잘못된 휴장 달력)
 * `null`이다.
 */
export function optionExpiryDate(
    market: OptionExpiryMarket,
    year: number,
    month: number,
    isTradingDate: (date: string) => boolean
): string | null {
    const { weekday, nth } = EXPIRY_RULE[market];
    let cursor = nthWeekdayOfMonth(year, month, weekday, nth);
    for (let shift = 0; shift < MAX_SHIFT_DAYS; shift += 1) {
        if (isTradingDate(cursor)) return cursor;
        cursor = addUtcIsoDays(cursor, -1);
    }
    return null;
}

/**
 * `date`(`YYYY-MM-DD`, 그 시장 현지 날짜)가 월물 옵션 만기일이면 그 종류, 아니면 `null`. 3·6·9·12월 만기는 `quarterly`다.
 * 주간 만기는 보지 않는다.
 */
export function optionExpiryKindOn(
    market: OptionExpiryMarket,
    date: string,
    isTradingDate: (date: string) => boolean
): OptionExpiryKind | null {
    const year = Number(date.slice(0, 4));
    const month = Number(date.slice(5, 7));
    if (!Number.isInteger(year) || !Number.isInteger(month)) return null;
    if (optionExpiryDate(market, year, month, isTradingDate) !== date)
        return null;
    return QUARTERLY_MONTHS.has(month) ? 'quarterly' : 'monthly';
}

/** 저장 값(`unknown`)이 옵션 만기 종류인가. */
export function isOptionExpiryKind(value: unknown): value is OptionExpiryKind {
    return value === 'monthly' || value === 'quarterly';
}
