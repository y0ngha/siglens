import {
    computeRelativeVolume,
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

/** core `computeRelativeVolume`의 평균 기간. {@link isFinishedBar}의 앞자리 봉 수에만 쓴다. */
const RELATIVE_VOLUME_WINDOW = 20;

/**
 * 봉이 `clock.now`에 끝났는가. core는 이 판정(반장·휴장일·24시간 시장 포함)을 `computeRelativeVolume` 안에서만 쓰고 내보내지
 * 않으므로, 끝난 봉 20개 뒤에 이 봉을 놓고 배수가 나오는지로 묻는다: 끝나지 않았으면 core가 그 봉을 건너뛰어, 남은 봉의 앞이 20개에
 * 못 미쳐 `null`이다. 규칙을 여기에 다시 적으면 core와 어긋난다.
 *
 * 임시 우회다: core가 `finishedBarVolume`(배수와 그 봉의 시각)을 공개 export하면 이 함수를 지우고 그것을 쓴다.
 */
export function isFinishedBar(
    bar: Bar,
    timeframe: Timeframe,
    clock: BarClock
): boolean {
    const finished: Bar = { ...bar, time: 0, volume: 1 };
    return (
        computeRelativeVolume(
            [
                ...Array.from(
                    { length: RELATIVE_VOLUME_WINDOW },
                    () => finished
                ),
                { ...bar, volume: 1 },
            ],
            timeframe,
            clock
        ) !== null
    );
}

/** 마지막으로 끝난 봉의 거래량 배수와 그 봉. */
export interface FinishedVolume {
    /** 그 앞 20개 봉의 평균 거래량에 대한 배수(반올림 전). 봉이 모자라면 `null`이다. */
    ratio: number | null;
    bar: Bar;
}

/** 마지막으로 끝난 봉을 뒤에서부터 찾아 거래량 배수를 읽는다. 끝난 봉이 하나도 없으면 `null`이다. */
export function finishedVolume(
    bars: readonly Bar[],
    timeframe: Timeframe,
    clock: BarClock
): FinishedVolume | null {
    const bar = bars.findLast(b => isFinishedBar(b, timeframe, clock));
    return bar === undefined
        ? null
        : { ratio: computeRelativeVolume(bars, timeframe, clock), bar };
}
