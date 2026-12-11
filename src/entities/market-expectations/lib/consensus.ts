import { compareToConsensus } from '@y0ngha/siglens-core';
import type { ConsensusComparison } from '@y0ngha/siglens-core';
import {
    matchCalendarEvent,
    type CalendarRowKey,
} from '@/entities/market-expectations/lib/calendarEventMatch';
import type { MarketExpectation } from '@/entities/market-expectations/model';

export interface ToolConsensus {
    readonly estimate: number;
    readonly unit: string;
    readonly marketVsConsensus: ConsensusComparison;
}

/** 예정된 발표의 예상치(경제 캘린더). 도구가 읽어 넘기고, 못 읽었으면 빈 배열이다. */
export interface CalendarEstimateRow extends CalendarRowKey {
    readonly estimate: number | null;
    readonly unit: string;
}

const MAX_OPEN_ENDED_PROB_SHARE = 0.1;
const MAX_BUCKET_WIDTH_RATIO = 1.5;

interface MarketCenter {
    readonly center: number;
    readonly tolerance: number;
    readonly unit: string;
}

/** 결과 구간들의 확률 가중 중심. 경계를 모르는 결과가 있으면 `null`. */
function marketCenter(item: MarketExpectation): MarketCenter | null {
    const outcomes = item.outcomes ?? [];
    const parts = outcomes.map(outcome => {
        const bounds = outcome.bounds;
        if (bounds === undefined) return null;
        const { lower, upper } = bounds;
        if (lower === null && upper === null) return null;
        const mid =
            lower !== null && upper !== null
                ? (lower + upper) / 2
                : (lower ?? upper ?? 0);
        const width = lower !== null && upper !== null ? upper - lower : null;
        return { mid, width, prob: outcome.prob, unit: bounds.unit ?? '' };
    });
    if (parts.length === 0 || parts.some(part => part === null)) return null;
    const known = parts.flatMap(part => (part === null ? [] : [part]));
    const total = known.reduce((sum, part) => sum + part.prob, 0);
    const widths = known.flatMap(part =>
        part.width === null || part.width <= 0 ? [] : [part.width]
    );
    if (total <= 0 || widths.length === 0) return null;
    // 열린 끝 구간이 크면 확률 가중 중심이 한쪽 끝 값에 끌려가고, 폭이 들쭉날쭉하면 허용 오차가 의미를 잃는다.
    // 경계가 닫혀 있고 폭이 고른 분포만 예상치와 비교한다.
    const openProb = known
        .filter(part => part.width === null)
        .reduce((sum, part) => sum + part.prob, 0);
    if (openProb / total > MAX_OPEN_ENDED_PROB_SHARE) return null;
    if (Math.max(...widths) / Math.min(...widths) > MAX_BUCKET_WIDTH_RATIO)
        return null;
    return {
        center:
            known.reduce((sum, part) => sum + part.mid * part.prob, 0) / total,
        // 가장 좁은 구간의 절반 안이면 "예상치와 같은 쪽"이다.
        tolerance: Math.min(...widths) / 2,
        unit: known[0]?.unit ?? '',
    };
}

export interface MatchedEstimate {
    readonly estimate: number;
    readonly unit: string;
}

/**
 * 지표 항목이 기다리는 발표를 경제 캘린더에서 찾아 예상치를 돌려준다(`matchCalendarEvent`와 같은 이름·시각 맞춤).
 * 발표가 캘린더에 없거나 예상치가 비어 있으면 `null`이다. 화면의 "예상치" 줄과 도구의 컨센서스 비교가 같은 맞춤을 쓴다.
 */
export function matchedEstimate(
    item: MarketExpectation,
    calendar: readonly CalendarEstimateRow[]
): MatchedEstimate | null {
    if (item.resolvesAt === null) return null;
    const resolves = new Date(item.resolvesAt);
    if (!Number.isFinite(resolves.getTime())) return null;
    const match = matchCalendarEvent(item.subject, resolves, calendar);
    const estimate = match?.event.estimate ?? null;
    return match === null || estimate === null
        ? null
        : { estimate, unit: match.event.unit };
}

/**
 * 지표 행의 예상치 비교. 예상치와 구간 값의 단위가 같을 때만 비교한다(단위가 다르면 숫자를 억지로 맞추지 않고 `null`).
 */
export function consensusFor(
    item: MarketExpectation,
    calendar: readonly CalendarEstimateRow[]
): ToolConsensus | null {
    const matched = matchedEstimate(item, calendar);
    if (matched === null) return null;
    const market = marketCenter(item);
    if (market === null || market.unit.trim() !== matched.unit.trim())
        return null;
    return {
        estimate: matched.estimate,
        unit: matched.unit,
        marketVsConsensus: compareToConsensus({
            center: market.center,
            estimate: matched.estimate,
            tolerance: market.tolerance,
        }),
    };
}
