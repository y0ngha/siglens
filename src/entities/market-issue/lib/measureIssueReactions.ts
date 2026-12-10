import type {
    MarketIssueReaction,
    MarketIssueReactionMetric,
} from '@y0ngha/siglens-core';
import { macroChangeUnit } from '@/shared/config/macroPulse';
import {
    MARKET_ISSUE_BASELINE_BEFORE_MS,
    MARKET_ISSUE_CLOSED_GAP_MS,
    MARKET_ISSUE_REACTION_AFTER_MS,
    MARKET_ISSUE_REACTION_INSTRUMENTS,
    MARKET_ISSUE_STALE_QUOTE_MS,
} from '@/shared/config/marketIssues';

/** 슬롯 한 점. `macro_snapshots` 행의 부분집합이다. */
export interface ReactionPoint {
    slotAt: Date;
    price: number;
    /** 시세 자체의 시각. 소스가 안 주면 `null`(신선하다고 본다). */
    quoteAt: Date | null;
}

export interface MeasuredReactions {
    reactions: MarketIssueReaction[];
    /** 비트코인 말고 열려 있는 시장이 없다(주말·휴장). core는 이때 `btc`만 읽고 후보로 둔다. */
    marketsClosed: boolean;
}

export interface MeasureReactionsInput {
    /** 지표 → 슬롯 점(어떤 순서든 된다). 읽지 못한 지표는 빠져 있어도 된다. */
    series: Partial<
        Record<MarketIssueReactionMetric, readonly ReactionPoint[]>
    >;
    /** 묶음의 첫 보도 시각. */
    anchor: Date;
    now: Date;
}

const isFresh = (point: ReactionPoint): boolean =>
    point.quoteAt === null ||
    point.slotAt.getTime() - point.quoteAt.getTime() <=
        MARKET_ISSUE_STALE_QUOTE_MS;

interface MetricMeasure {
    metric: MarketIssueReactionMetric;
    /** 보도 뒤(또는 다시 열린 뒤) 데이터가 있어 열려 있는 시장인가. */
    open: boolean;
    reaction: MarketIssueReaction | null;
}

/** 지표 하나의 반응. 기준 슬롯이나 보도 뒤 슬롯이 없으면 `open: false`, 반응 없음이다. */
function measureMetric(
    metric: MarketIssueReactionMetric,
    raw: readonly ReactionPoint[],
    anchor: Date,
    now: Date
): MetricMeasure {
    const anchorMs = anchor.getTime();
    const nowMs = now.getTime();
    const points = raw
        .filter(point => isFresh(point) && point.slotAt.getTime() <= nowMs)
        .toSorted((a, b) => a.slotAt.getTime() - b.slotAt.getTime());
    const baseline = points.findLast(
        point =>
            point.slotAt.getTime() < anchorMs - MARKET_ISSUE_BASELINE_BEFORE_MS
    );
    const open = points.find(point => point.slotAt.getTime() >= anchorMs);
    if (baseline === undefined || open === undefined) {
        return { metric, open: false, reaction: null };
    }
    const startMs =
        open.slotAt.getTime() - anchorMs > MARKET_ISSUE_CLOSED_GAP_MS
            ? open.slotAt.getTime()
            : anchorMs;
    const end = points.findLast(
        point =>
            point.slotAt.getTime() <=
            Math.min(startMs + MARKET_ISSUE_REACTION_AFTER_MS, nowMs)
    );
    if (end === undefined || end.slotAt.getTime() < open.slotAt.getTime()) {
        return { metric, open: true, reaction: null };
    }
    if (macroChangeUnit(MARKET_ISSUE_REACTION_INSTRUMENTS[metric]) === 'bp') {
        return {
            metric,
            open: true,
            reaction: { metric, value: (end.price - baseline.price) * 100 },
        };
    }
    return {
        metric,
        open: true,
        reaction:
            baseline.price === 0
                ? null
                : { metric, value: (end.price / baseline.price - 1) * 100 },
    };
}

/**
 * 첫 보도 전후의 시장 반응. 지표마다 **보도 60분 전** 마지막 슬롯(그 시각 이전, 같은 슬롯은 쓰지 않는다)에서 **보도 60분
 * 뒤**까지의 변화를 잰다. 60분 뒤가 아직 안 왔으면 지금까지 모인 마지막 슬롯까지다(그래서 강도가 시간에 따라 자란다).
 *
 * - 닫힌 시장: 시세가 낡은 슬롯(`quote_at`이 슬롯보다 30분 넘게 앞선 것)은 뺀다. 보도 뒤 첫 신선한 슬롯이 30분 넘게
 *   늦으면 그 지표는 보도 시각에 닫혀 있었던 것이라, 다시 열린 슬롯부터 60분을 잰다(주말 사건은 월요일 개장 반응).
 * - 단위: 금리(`us10y`)는 bp(가격 차이 × 100), 나머지는 기준 대비 %(`macroChangeUnit`이 정한다). core가 받는 단위와 같다.
 * - 열려 있는 시장이 없으면(`btc`를 뺀 모든 지표에 보도 뒤 데이터가 없으면) `marketsClosed`다.
 * - 기준이 0이라 %가 정의되지 않는 지표는 뺀다.
 *
 * 순수하다 — 슬롯은 호출자가 읽어 넘기고, 시각은 `now`로 받는다.
 */
export function measureIssueReactions({
    series,
    anchor,
    now,
}: MeasureReactionsInput): MeasuredReactions {
    const measured = (
        Object.keys(
            MARKET_ISSUE_REACTION_INSTRUMENTS
        ) as MarketIssueReactionMetric[]
    ).map(metric => measureMetric(metric, series[metric] ?? [], anchor, now));
    return {
        reactions: measured.flatMap(m =>
            m.reaction === null ? [] : [m.reaction]
        ),
        // 비트코인 말고 보도 뒤 데이터가 있는 시장이 하나도 없으면 닫힌 시장이다.
        marketsClosed: !measured.some(m => m.metric !== 'btc' && m.open),
    };
}
