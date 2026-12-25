import { optionExpiryKindOn } from '@/entities/market-article/lib/optionExpiry';
import type { OptionExpiryKind } from '@/entities/market-article/model';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';
import { MS_PER_MINUTE } from '@/shared/config/time';
import { addUtcIsoDays } from '@/shared/lib/isoDate';
import {
    isTradingDate,
    previousSessionDate,
} from '@/shared/lib/marketSessionDate';

/** 거래일을 못 찾고 헤매지 않게 하는 상한(일). 긴 연휴(추석·설 9일)보다 넉넉하다. */
const MAX_SEARCH_DAYS = 14;

if (KR_EQUITY_SESSION.kind !== 'scheduled')
    throw new Error('[market-report-kr] KR_EQUITY_SESSION must be scheduled');
const SPEC = KR_EQUITY_SESSION;

/** 한국 세션 날짜 `date`(KST) **다음** 거래일. 주말·`KR_MARKET_HOLIDAYS`를 건너뛴다. 상한 안에서 못 찾으면 `null`. */
export function nextKrTradingDate(date: string): string | null {
    let cursor = date;
    for (let i = 0; i < MAX_SEARCH_DAYS; i++) {
        cursor = addUtcIsoDays(cursor, 1);
        if (isTradingDate(SPEC, cursor)) return cursor;
    }
    return null;
}

/**
 * 일정(`KrNextSession`)에 펼쳐 넣을 코스피200 옵션 만기 필드. `date`(KST)가 월물·분기 만기일이 아니면 빈 객체다. 휴장 달력은
 * `KR_MARKET_HOLIDAYS`라 그 범위 밖 해의 휴장 이동은 반영되지 않는다(`nextKrTradingDate`와 같은 한계).
 */
export function krOptionExpiryField(date: string): {
    optionExpiry?: OptionExpiryKind;
} {
    const kind = optionExpiryKindOn('kr', date, candidate =>
        isTradingDate(SPEC, candidate)
    );
    return kind === null ? {} : { optionExpiry: kind };
}

/** 한국 세션 날짜 `date`(KST) **직전** 거래일. */
export function previousKrTradingDate(date: string): string {
    return previousSessionDate(SPEC, date);
}

/** 거래일 `date`(KST)의 정규장 마감 시각(epoch ms). 수능일처럼 늦게 닫는 날은 그 마감이다. */
export function krSessionCloseMs(date: string): number {
    const noon = new Date(`${date}T12:00:00+09:00`);
    const closeMinute = SPEC.closeMinuteFor?.(noon) ?? SPEC.closeMinute;
    return Date.parse(`${date}T00:00:00+09:00`) + closeMinute * MS_PER_MINUTE;
}
