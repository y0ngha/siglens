import {
    HOURS_PER_DAY,
    KST_OFFSET_HOURS,
    MS_PER_HOUR,
} from '@/shared/config/time';
import type { QuoteRow } from '../model';

/** 정규장(09:00~18:00 KST) 시각. 18시부터 다음 날 09시 전까지는 야간 거래다. */
const REGULAR_SESSION_START_HOUR = 9;
const NIGHT_SESSION_START_HOUR = 18;

/**
 * 한국 장 시작 전 글의 선물 행이 **전 거래일 정규장 종가**에 멈춘 값인가. 네이버 증권은 야간 체결을 주지 않아 선물은 보통
 * 전 거래일 15시 35분 즈음의 마지막 체결이다 — 월요일 아침이면 금요일 값이다. 그런 값은 "지금 거래 중"이 아니라
 * "전 거래일 마감"이라고 밝혀야 하고 제목 맨 앞에 올리지 않는다. 야간(18시~다음 날 9시 KST) 체결이면 새 값이다.
 * 체결 시각을 모르면 새 값으로 볼 근거가 없어 종가로 본다.
 */
export function isPreviousCloseFutures(row: Pick<QuoteRow, 'asOf'>): boolean {
    if (row.asOf === null) return true;
    const tradedMs = Date.parse(row.asOf);
    if (Number.isNaN(tradedMs)) return true;
    const kstHour =
        Math.floor(tradedMs / MS_PER_HOUR + KST_OFFSET_HOURS) % HOURS_PER_DAY;
    return (
        kstHour >= REGULAR_SESSION_START_HOUR &&
        kstHour < NIGHT_SESSION_START_HOUR
    );
}
