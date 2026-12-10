import 'server-only';
import { fmpGet } from '@/shared/api/fmp/httpClient';
import { toFiniteNumber } from '@/shared/api/fmp/toFiniteNumber';
import { fromFmpSymbol } from '@/shared/lib/fmpSymbol';
import { isPlainRecord } from '@/shared/lib/isPlainRecord';

/**
 * FMP 시장 전체 캘린더(`earnings-calendar`, `dividends-calendar`) 클라이언트.
 *
 * 종목별 캘린더(`earnings`, `dividends`)와 달리 **날짜 범위 하나로 시장 전체**를 받는다. 하루 60~230행이라
 * (2026-12-10 실측: 실적 84행, 배당락 235행) 어느 종목이 주요한지는 호출부(`entities/market-calendar`)가 고른다.
 *
 * 캐시는 여기서 하지 않는다 — 호출부가 `getOrSetCache`로 감싼다. 응답 모양이 깨졌으면 `[]`가 아니라 throw한다:
 * 빈 배열은 "그날 일정 없음"(정상)이라 캐시에 굳으면 하루 동안 일정이 없는 글이 나간다.
 */

/** 실적 캘린더 한 행. 숫자는 발표 전이면 `null`이다(`0`이 아니다). */
export interface FmpEarningsCalendarRow {
    /** 앱 정식 표기(`BRK.B`). */
    symbol: string;
    /** 발표일(`YYYY-MM-DD`). 장전·장후 구분은 FMP에 없다. */
    date: string;
    epsActual: number | null;
    epsEstimated: number | null;
    revenueActual: number | null;
    revenueEstimated: number | null;
}

/** 배당락 캘린더 한 행. 날짜 필드는 와이어에서 빈 문자열일 수 있어 `null`로 바꾼다. */
export interface FmpDividendsCalendarRow {
    /** 앱 정식 표기(`BRK.B`). */
    symbol: string;
    /** 배당락일(`YYYY-MM-DD`). */
    exDate: string;
    recordDate: string | null;
    paymentDate: string | null;
    declarationDate: string | null;
    /** 주당 현금배당 원 금액(`dividend`). 분할 소급 조정값(`adjDividend`)이 아니다. */
    amount: number;
    /** 소급 조정 배당(`adjDividend`). */
    adjAmount: number | null;
    /** 배당 수익률(%). */
    yieldPct: number | null;
    /** `Quarterly`, `Semi-Annual`, `Irregular` 등 FMP가 적은 주기. */
    frequency: string | null;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isoDateOrNull(value: unknown): string | null {
    return typeof value === 'string' && ISO_DATE.test(value) ? value : null;
}

function nonEmptyStringOrNull(value: unknown): string | null {
    return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function toEarningsRow(item: unknown): FmpEarningsCalendarRow | null {
    if (!isPlainRecord(item)) return null;
    const symbol = nonEmptyStringOrNull(item.symbol);
    const date = isoDateOrNull(item.date);
    if (symbol === null || date === null) return null;
    return {
        symbol: fromFmpSymbol(symbol),
        date,
        epsActual: toFiniteNumber(item.epsActual),
        epsEstimated: toFiniteNumber(item.epsEstimated),
        revenueActual: toFiniteNumber(item.revenueActual),
        revenueEstimated: toFiniteNumber(item.revenueEstimated),
    };
}

function toDividendsRow(item: unknown): FmpDividendsCalendarRow | null {
    if (!isPlainRecord(item)) return null;
    const symbol = nonEmptyStringOrNull(item.symbol);
    const exDate = isoDateOrNull(item.date);
    const amount = toFiniteNumber(item.dividend);
    if (symbol === null || exDate === null || amount === null) return null;
    return {
        symbol: fromFmpSymbol(symbol),
        exDate,
        recordDate: isoDateOrNull(item.recordDate),
        paymentDate: isoDateOrNull(item.paymentDate),
        declarationDate: isoDateOrNull(item.declarationDate),
        amount,
        adjAmount: toFiniteNumber(item.adjDividend),
        yieldPct: toFiniteNumber(item.yield),
        frequency: nonEmptyStringOrNull(item.frequency),
    };
}

/**
 * 배열이어야 하고, 행이 있는데 전부 깨졌으면 throw한다. 일부만 깨졌으면 깨진 행만 버린다.
 * 200으로 오는 `{"Error Message": …}` 본문을 "일정 없음"으로 읽지 않게 하는 가드다.
 */
function mapRows<T>(
    raw: unknown,
    label: string,
    toRow: (item: unknown) => T | null
): T[] {
    if (!Array.isArray(raw))
        throw new Error(`FMP ${label}: response is not an array`);
    // `Array.isArray`가 `any[]`로 좁히므로 `unknown[]`로 받아 항목을 `toRow`가 직접 검사한다.
    const items: unknown[] = raw;
    const rows = items.flatMap(item => {
        const row = toRow(item);
        return row === null ? [] : [row];
    });
    if (items.length > 0 && rows.length === 0)
        throw new Error(`FMP ${label}: every row is malformed`);
    return rows;
}

/** 와이어 응답 → 실적 행. 테스트가 직접 부른다. */
export function normalizeEarningsCalendar(
    raw: unknown
): FmpEarningsCalendarRow[] {
    return mapRows(raw, 'earnings-calendar', toEarningsRow);
}

/** 와이어 응답 → 배당락 행. 테스트가 직접 부른다. */
export function normalizeDividendsCalendar(
    raw: unknown
): FmpDividendsCalendarRow[] {
    return mapRows(raw, 'dividends-calendar', toDividendsRow);
}

/** `from`~`to`(둘 다 포함, `YYYY-MM-DD`) 사이 시장 전체 실적 발표 일정. */
export async function fetchEarningsCalendar(
    from: string,
    to: string
): Promise<FmpEarningsCalendarRow[]> {
    return normalizeEarningsCalendar(
        await fmpGet<unknown>('earnings-calendar', { from, to })
    );
}

/** `from`~`to`(둘 다 포함, `YYYY-MM-DD`) 사이 시장 전체 배당락 일정. */
export async function fetchDividendsCalendar(
    from: string,
    to: string
): Promise<FmpDividendsCalendarRow[]> {
    return normalizeDividendsCalendar(
        await fmpGet<unknown>('dividends-calendar', { from, to })
    );
}
