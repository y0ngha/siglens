import {
    etDayWallMs,
    etWallClock,
    previousTradingEtDay,
} from '@/shared/api/market/usSessionClock';

/** 같은 시각 비교에서 슬롯을 찾을 때 허용하는 오차(분). 15분 슬롯이라 ±10분이면 가장 가까운 슬롯 하나가 잡힌다. */
export const SAME_TIME_TOLERANCE_MINUTES = 10;

/**
 * `at`과 **같은 ET 벽시계 시각**의 직전 미국 거래일 시각(UTC). 월요일(또는 휴장 다음 날)은 직전 거래일로 건너뛰고,
 * 그 날의 서머타임 오프셋을 따로 적용하므로 전환 주에도 ET 시각이 같다(UTC 시각은 한 시간 어긋날 수 있다).
 * `at`이 주말·휴장일이어도 "그 전의 가장 가까운 거래일"을 돌려준다. 탐색 상한 안에 거래일이 없으면 `null`.
 */
export function sameTimePrevSession(at: Date): Date | null {
    const { day, minuteOfDay } = etWallClock(at.getTime());
    const previous = previousTradingEtDay(day);
    if (previous === null) return null;
    return new Date(etDayWallMs(previous, minuteOfDay));
}
