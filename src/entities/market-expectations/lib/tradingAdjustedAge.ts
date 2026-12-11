import { US_EQUITY_SESSION } from '@y0ngha/siglens-core';
import { MS_PER_DAY } from '@/shared/config/time';
import { toUtcIsoDate } from '@/shared/lib/isoDate';
import {
    isTradingDate,
    zonedDate,
    zonedWallClockToUtc,
} from '@/shared/lib/marketSessionDate';

/**
 * 이보다 오래된 값은 휴장 보정을 하지 않고 나이 그대로 돌려준다. 연속 휴장은 길어야 나흘(연말·신정 주간)이라 보름이면
 * 어떤 휴장 구간도 덮고, 상한이 있어야 아주 오래된 값에서 달력 순회가 길어지지 않는다.
 */
const MAX_ADJUSTED_SPAN_DAYS = 14;

const nextIsoDate = (isoDate: string): string =>
    toUtcIsoDate(new Date(Date.parse(`${isoDate}T00:00:00Z`) + MS_PER_DAY));

/**
 * 값을 받은 뒤 지금까지의 나이(ms)에서 **미국 정규장이 쉬는 날(주말·NYSE 휴장일)이 차지한 시간**을 뺀다.
 *
 * 시장 기대의 핵심 값은 연방기금 선물과 미국 이벤트의 예측시장이라 미국 장이 쉬는 날에는 새 정보가 없다. 수집 시각(`asOf`)이
 * 금요일 오후인 값은 일요일 정오에 43시간 묵었지만 시장은 그동안 닫혀 있었으므로 "하루 넘게 멈춘" 값이 아니다. 휴장일 달력은
 * 미국 시간(`America/New_York`) 기준이고 NYSE 휴장일 규칙은 core의 거래소 캘린더(`closeMinuteFor`)를 그대로 쓴다.
 *
 * 평일의 나이는 줄이지 않는다: 개장일에 수집이 26시간 넘게 멈추면 여전히 낡은 값이다. `asOf`가 `now`보다 늦으면(시계 어긋남)
 * 음수 그대로 돌려준다.
 */
export function tradingAdjustedAgeMs(asOfMs: number, nowMs: number): number {
    const ageMs = nowMs - asOfMs;
    // 읽을 수 없는 시각(NaN)은 달력 순회에 넣지 않고 그대로 돌려줘 호출부의 유한성 검사가 걸러 낸다.
    if (!Number.isFinite(ageMs)) return ageMs;
    // Stryker disable next-line ConditionalExpression,EqualityOperator: `ageMs <= 0`은 빠른 길일 뿐이다. 0 이하의 나이는 순회가 0을 더하고 끝나 같은 값을 돌려준다.
    if (ageMs <= 0 || ageMs > MAX_ADJUSTED_SPAN_DAYS * MS_PER_DAY) return ageMs;
    const spec = US_EQUITY_SESSION;
    if (spec.kind !== 'scheduled') return ageMs;

    const lastDate = zonedDate(new Date(nowMs), spec.timeZone);
    let date = zonedDate(new Date(asOfMs), spec.timeZone);
    let closedMs = 0;
    // 날짜 비교는 `YYYY-MM-DD` 사전식이 곧 시간순이다. `asOf`가 `now`보다 늦으면(음수 나이) 순회가 한 날짜도 못 돌거나 같은 날
    // 안에서 0을 더하고 끝나 음수 나이가 그대로 나온다. 걸음 수 상한은 방어용이다: 위 조기 반환이 구간을 제한하지만, 달력 변환
    // 함수가 날짜를 앞으로 보내지 못하는 입력(깨진 날짜 문자열)을 받아도 순회가 끝나게 한다.
    for (
        let step = 0;
        date <= lastDate && step <= MAX_ADJUSTED_SPAN_DAYS + 1;
        step++
    ) {
        const following = nextIsoDate(date);
        if (!isTradingDate(spec, date)) {
            const start = Math.max(
                zonedWallClockToUtc(date, 0, spec.timeZone).getTime(),
                asOfMs
            );
            const end = Math.min(
                zonedWallClockToUtc(following, 0, spec.timeZone).getTime(),
                nowMs
            );
            closedMs += Math.max(0, end - start);
        }
        date = following;
    }
    return ageMs - closedMs;
}
