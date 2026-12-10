import {
    etWallClock,
    isoDateOfEtDay,
    previousTradingEtDay,
    usSessionDayAt,
} from '@/shared/api/market/usSessionClock';

/**
 * "마감 뒤 ~ 다음 개장 전" 구간의 미국 거래 세션을 가리킨다. `/market`이 이 구간에는 AI 브리핑 대신 그 세션의
 * 마감 글을 보여 주려고 쓴다.
 *
 * 구간은 **정규장 마감(반장일 13:00)** 에서 시작해 **다음 거래일 정규장 개장(09:30 ET)** 에서 끝난다. 주말·휴장일은
 * 통째로 구간 안이다. 반환값은 그 구간을 연 마감의 세션 날짜(ET `YYYY-MM-DD`)이고, 장중이면 `null`이다. 글의 슬러그가
 * 세션 날짜라서 호출부가 "이 구간의 글이 이미 나왔는가"를 슬러그 비교로 판정한다.
 *
 * 개장·마감 경계는 `usSessionDayAt`(core 달력)이 주므로 서머타임과 반장일이 따로 어긋나지 않는다. 경계 시각 자체는
 * 개장은 장중(구간 밖), 마감은 구간 안이다 — 마감 분이 지나면 "마감했다".
 */
export function closedSessionDateAt(at: Date): string | null {
    const day = usSessionDayAt(at);
    const { day: etDay, minuteOfDay } = etWallClock(at.getTime());

    if (day.tradingDay && minuteOfDay >= day.closeMinute)
        return isoDateOfEtDay(etDay);
    // 개장 전 거래일 아침이거나 휴장일: 구간을 연 마감은 그 전의 가장 가까운 거래일이다.
    if (!day.tradingDay || minuteOfDay < day.openMinute) {
        const previous = previousTradingEtDay(etDay);
        return previous === null ? null : isoDateOfEtDay(previous);
    }
    return null;
}
