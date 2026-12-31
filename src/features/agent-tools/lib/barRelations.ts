import {
    finishedBarVolume,
    type Bar,
    type MarketSessionSpec,
    type Timeframe,
} from '@y0ngha/siglens-core';
import { MS_PER_MINUTE } from '@/shared/config/time';

/**
 * `get_bars_indicators`가 숫자와 함께 싣는 관계 값. 모델이 숫자를 견주어 "위/아래", "양봉/음봉"을 정하다 틀리던 것을 코드가
 * 정해 준다.
 */

/** 봉의 방향(종가 대 시가). 진행 중인 봉이면 지금까지의 방향이다. */
export type CandleDirection = 'up' | 'down' | 'flat';

/** 종가가 시가보다 높으면 `up`, 낮으면 `down`, 같으면 `flat`. 둘 중 하나라도 유한하지 않으면 `null`이다. */
export function candleDirection({
    open,
    close,
}: Pick<Bar, 'open' | 'close'>): CandleDirection | null {
    if (!Number.isFinite(open) || !Number.isFinite(close)) return null;
    if (close > open) return 'up';
    return close < open ? 'down' : 'flat';
}

/** 현재가가 각 단순 이동평균의 위·아래 어느 쪽인지. 이름은 `MA20` 꼴이고 짧은 기간부터다. */
export interface MaPositionView {
    above: string[];
    below: string[];
    at: string[];
}

/** 부동소수 잡음(같은 종가들의 평균이 그 종가와 마지막 자리에서 어긋나는 것)만 같은 값으로 본다. */
const SAME_PRICE_RATIO = 1e-9;

/**
 * 이동평균까지의 거리(`(종가 - 평균) / 평균`, 반올림 전)의 부호를 말로 옮긴다. `priceVsMa`의 `ma…Pct`와 같은 값을 받으므로 둘이
 * 어긋나지 않는다. 평균을 구할 봉이 모자란 기간(`null`)은 세 목록 어디에도 넣지 않는다.
 *
 * @param ratios - 기간 → 거리. 정수 키라 순회 순서가 짧은 기간부터다.
 */
export function maPositionView(
    ratios: Readonly<Record<string, number | null>>
): MaPositionView {
    const known = Object.entries(ratios).flatMap(([period, ratio]) =>
        ratio === null ? [] : [{ name: `MA${period}`, ratio }]
    );
    const namesOf = (isOnSide: (ratio: number) => boolean): string[] =>
        known.filter(({ ratio }) => isOnSide(ratio)).map(({ name }) => name);
    return {
        above: namesOf(ratio => ratio > SAME_PRICE_RATIO),
        below: namesOf(ratio => ratio < -SAME_PRICE_RATIO),
        at: namesOf(ratio => Math.abs(ratio) <= SAME_PRICE_RATIO),
    };
}

/** 봉이 끝났는지를 판정하는 시계: 거래소의 세션과, 데이터가 닿은 시각. */
export interface BarClock {
    session: MarketSessionSpec;
    now: Date;
}

/**
 * 지연 시세의 마지막 봉은 지연만큼 늦게 다 찬다. 그래서 봉과 세션이 끝났는지는 지금이 아니라 데이터가 닿은 시각으로 판정한다.
 *
 * @param quoteDelayMinutes - 시장 프로필에 적힌 시세 지연(분).
 */
export const barClockAt = (
    session: MarketSessionSpec,
    now: Date,
    quoteDelayMinutes: number
): BarClock => ({
    session,
    now: new Date(now.getTime() - quoteDelayMinutes * MS_PER_MINUTE),
});

/** 마지막으로 끝난 봉의 거래량 배수와 그 봉. */
export interface FinishedVolume {
    /** 그 앞 20개 봉의 평균 거래량에 대한 배수(반올림 전). 봉이 모자라면 `null`이다. */
    ratio: number | null;
    bar: Bar;
}

/**
 * 마지막으로 끝난 봉과 그 거래량 배수(core `finishedBarVolume`). 끝난 봉이 하나도 없으면 `null`이다. 도구가 읽는 분봉은 정규장
 * 봉뿐이라(확장 시간 봉은 화면 표시용으로만 받는다) core의 `includesExtendedHours`를 넘기지 않는다.
 */
export function finishedVolume(
    bars: readonly Bar[],
    timeframe: Timeframe,
    clock: BarClock
): FinishedVolume | null {
    const { ratio, barTime } = finishedBarVolume(bars, timeframe, clock);
    const bar = bars.findLast(({ time }) => time === barTime);
    return bar === undefined ? null : { ratio, bar };
}
