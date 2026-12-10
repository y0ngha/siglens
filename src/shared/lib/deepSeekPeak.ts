import { MS_PER_DAY, MS_PER_MINUTE } from '@/shared/config/time';

/**
 * DeepSeek 피크 시간대 판정 — 평일(UTC) `[01:00, 04:05)`와 `[06:00, 10:05)`.
 *
 * 이 창은 중국 업무시간(CST 09:00~12:05, 14:00~18:05, 평일)이다. 그 시간대에 DeepSeek 트래픽이 몰려 응답이
 * 느려지므로 호출 수를 줄이려는 값이다. DeepSeek이 공표한 오프피크 할인 창(UTC 16:30~00:30)의 여집합이 **아니다**
 * — 두 창은 목적이 달라 경계가 맞지 않는다.
 *
 * 경계는 시작 포함·끝 제외이고 끝은 정시보다 5분 늦다(`04:05`, `10:05`). 끝 직전에 시작한 요청이 응답을 받는 동안
 * 창 끝을 넘겨 겹치기 때문에 5분 여유를 둔다. 자원을 많이 쓰는 LLM 단계만 이 값을 보고 호출 수를 줄인다 — 수집·저장
 * 단계는 보지 않는다.
 */

interface UtcWindow {
    startMinute: number;
    endMinute: number;
}

const WINDOWS: readonly UtcWindow[] = [
    { startMinute: 1 * 60, endMinute: 4 * 60 + 5 },
    { startMinute: 6 * 60, endMinute: 10 * 60 + 5 },
];

/** 1970-01-01(목)이 0일째라 `(일수 + 4) % 7`이 요일(0=일)이다. */
const EPOCH_WEEKDAY_OFFSET = 4;
const SUNDAY = 0;
const SATURDAY = 6;

export function isDeepSeekPeak(now: Date): boolean {
    const ms = now.getTime();
    const day = Math.floor(ms / MS_PER_DAY);
    const weekday = (day + EPOCH_WEEKDAY_OFFSET) % 7;
    if (weekday === SUNDAY || weekday === SATURDAY) return false;
    const minuteOfDay = Math.floor((ms - day * MS_PER_DAY) / MS_PER_MINUTE);
    return WINDOWS.some(
        w => minuteOfDay >= w.startMinute && minuteOfDay < w.endMinute
    );
}
