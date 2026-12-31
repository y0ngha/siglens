import type { MarketSessionSpec } from '@y0ngha/siglens-core';
import type { EarningsSession } from '@/entities/analyst-views/model';
import {
    isTradingDate,
    previousSessionDate,
} from '@/shared/lib/marketSessionDate';

/**
 * 다음 실적일이 오늘에서 얼마나 떨어져 있는지를 말로 옮긴 값.
 *
 * - `from`: 세는 기준일. 상장 거래소의 오늘 날짜라서 한국 시각의 날짜와 다를 수 있다.
 * - `day`: 달력 날짜로 센 거리. 금요일에 본 월요일 실적은 'tomorrow'가 아니라 'in 3 days'다.
 * - `tradingDay`: 그날이 `from`의 바로 다음(`next`)·직전(`last`) 거래일인지. 주말과 휴장일을 건너뛴다. 아니면 `null`.
 * - `session`: 장전·장중·장후. 모르면 `null`이다.
 */
export interface EarningsWhen {
    from: string;
    day: string;
    tradingDay: 'next' | 'last' | null;
    session: EarningsSession | null;
}

/** 날짜 거리(`date` − `from`)를 말로. 0은 오늘, 음수는 지난 날이다. */
function dayWords(days: number): string {
    if (days === 0) return 'today';
    if (days === 1) return 'tomorrow';
    if (days === -1) return '1 day ago';
    return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

function adjacentTradingDay(
    date: string,
    from: string,
    spec: MarketSessionSpec
): EarningsWhen['tradingDay'] {
    if (spec.kind === 'always-open' || !isTradingDate(spec, date)) return null;
    if (date > from)
        return previousSessionDate(spec, date) <= from ? 'next' : null;
    return previousSessionDate(spec, from) === date ? 'last' : null;
}

/**
 * @param date - 실적일 `YYYY-MM-DD`.
 * @param days - `from`에서 `date`까지의 달력 일수(`daysToEarnings`와 같은 값). 셀 수 없으면 `null`이고 결과도 `null`이다.
 * @param from - 결과의 `asOf`를 거래소 현지 날짜로 바꾼 것.
 */
export function earningsWhen(input: {
    date: string | null;
    days: number | null;
    from: string;
    session: EarningsSession | null;
    spec: MarketSessionSpec;
}): EarningsWhen | null {
    const { date, days, from, session, spec } = input;
    if (date === null || days === null) return null;
    return {
        from,
        day: dayWords(days),
        tradingDay: adjacentTradingDay(date, from, spec),
        session,
    };
}
