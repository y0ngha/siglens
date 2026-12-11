import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';
import { addUtcIsoDays } from '@/shared/lib/isoDate';
import {
    isTradingDate,
    previousSessionDate,
} from '@/shared/lib/marketSessionDate';

/** 거래일을 못 찾고 헤매지 않게 하는 상한(일). 긴 연휴(추석·설 9일)보다 넉넉하다. */
export const MAX_SEARCH_DAYS = 14;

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

/** 한국 세션 날짜 `date`(KST) **직전** 거래일. */
export function previousKrTradingDate(date: string): string {
    return previousSessionDate(SPEC, date);
}
