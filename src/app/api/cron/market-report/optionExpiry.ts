import { optionExpiryKindOn } from '@/entities/market-article/lib/optionExpiry';
import type { OptionExpiryKind } from '@/entities/market-article/model';
import { isTradingEtDay } from '@/shared/api/market/usSessionClock';
import { MS_PER_DAY } from '@/shared/config/time';

/** ET 날짜 `YYYY-MM-DD`가 미국 거래일(주말·NYSE 휴장일 제외)인가. */
function isUsTradingDate(date: string): boolean {
    return isTradingEtDay(
        Math.floor(Date.parse(`${date}T00:00:00Z`) / MS_PER_DAY)
    );
}

/**
 * 일정(`SnapshotNextSession`)에 펼쳐 넣을 미국 옵션 만기 필드. `date`가 월물·분기 만기일이 아니면 빈 객체다 — 저장 JSON에
 * 필드를 남기지 않는다.
 */
export function usOptionExpiryField(date: string): {
    optionExpiry?: OptionExpiryKind;
} {
    const kind = optionExpiryKindOn('us', date, isUsTradingDate);
    return kind === null ? {} : { optionExpiry: kind };
}
