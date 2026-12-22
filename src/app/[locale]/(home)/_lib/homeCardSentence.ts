import type { Trend } from '@y0ngha/siglens-core';
import { MONTH_BARS, RECENT_DAYS, type HomeCardFacts } from './homeCardFacts';

/** 첫 문장: 흐름. 화면이 종류마다 카탈로그 문장을 고른다. */
export type HomeCardFlow =
    | 'goldenCross'
    | 'deathCross'
    | 'upBoth'
    | 'downBoth'
    | 'longUp'
    | 'longDown'
    | 'up'
    | 'down'
    | 'flat';

/** 둘째 문장: 최근에 가장 크게 움직인 것. `percent`는 부호 없는 정수다. */
export type HomeCardMove =
    | { readonly kind: 'recentUp' | 'recentDown'; readonly percent: number }
    | { readonly kind: 'monthUp' | 'monthDown'; readonly percent: number }
    | { readonly kind: 'nearHigh' | 'nearLow' | 'steady' };

export interface HomeCardSentence {
    readonly flow: HomeCardFlow;
    readonly move: HomeCardMove;
    /** 차트에서 색으로 짚을 마지막 봉 수(문장이 말하는 구간). 0이면 짚지 않는다. */
    readonly highlightBars: number;
}

/** 이만큼은 움직여야 문장으로 말한다(%). */
const NOTABLE_MOVE_PERCENT = 5;
/** 1년 고점·저점에 "가깝다"고 말하는 거리(%). */
const NEAR_EXTREME_PERCENT = 3;

function flowOf(
    facts: HomeCardFacts,
    trend: Trend,
    longTrend: Trend | null
): HomeCardFlow {
    if (facts.signal === 'golden_cross') return 'goldenCross';
    if (facts.signal === 'death_cross') return 'deathCross';
    if (longTrend === 'bullish') {
        return trend === 'bullish' ? 'upBoth' : 'longUp';
    }
    if (longTrend === 'bearish') {
        return trend === 'bearish' ? 'downBoth' : 'longDown';
    }
    if (trend === 'bullish') return 'up';
    return trend === 'bearish' ? 'down' : 'flat';
}

function isNotable(percent: number | null): percent is number {
    return percent !== null && Math.abs(percent) >= NOTABLE_MOVE_PERCENT;
}

function moveOf(facts: HomeCardFacts): {
    move: HomeCardMove;
    highlightBars: number;
} {
    const { recentPercent, monthPercent } = facts;
    if (isNotable(recentPercent)) {
        return {
            move: {
                kind: recentPercent > 0 ? 'recentUp' : 'recentDown',
                percent: Math.round(Math.abs(recentPercent)),
            },
            highlightBars: RECENT_DAYS,
        };
    }
    if (isNotable(monthPercent)) {
        return {
            move: {
                kind: monthPercent > 0 ? 'monthUp' : 'monthDown',
                percent: Math.round(Math.abs(monthPercent)),
            },
            highlightBars: MONTH_BARS,
        };
    }
    if (facts.pctFromYearHigh >= -NEAR_EXTREME_PERCENT) {
        return { move: { kind: 'nearHigh' }, highlightBars: 0 };
    }
    if (facts.pctAboveYearLow <= NEAR_EXTREME_PERCENT) {
        return { move: { kind: 'nearLow' }, highlightBars: 0 };
    }
    return { move: { kind: 'steady' }, highlightBars: 0 };
}

/**
 * 카드의 두 문장을 고른다. AI를 새로 부르지 않고 추세 판정과 최근 등락으로만 정해, 분석이 없는 종목도 네 로케일도
 * 같은 규칙으로 말한다. 흐름이 지금까지를 말할 뿐 앞으로를 말하지 않는다.
 */
export function homeCardSentence(
    facts: HomeCardFacts,
    trend: Trend,
    longTrend: Trend | null
): HomeCardSentence {
    return { flow: flowOf(facts, trend, longTrend), ...moveOf(facts) };
}
