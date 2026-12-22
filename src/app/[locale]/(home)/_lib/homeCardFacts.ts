import {
    calculateMA,
    classifyTrend,
    detectSignals,
    GOLDEN_CROSS_FAST_PERIOD,
    GOLDEN_CROSS_SLOW_PERIOD,
    type BarsData,
    type FearGreedLabel,
    type SignalType,
    type Trend,
    type TrendState,
} from '@y0ngha/siglens-core';
import { symbolFearGreedSnapshot } from '@/entities/bars/lib/symbolFearGreed';
import { buildTechnicalFacts } from '@/entities/bars/lib/technicalFacts';

/** 카드 차트가 그리는 봉 수(약 3개월). */
const HOME_CARD_CHART_BARS = 63;
/** "최근 5일" 등락을 재는 봉 간격. */
export const RECENT_DAYS = 5;
/** "한 달 동안" 등락을 재는 봉 간격. */
export const MONTH_BARS = 21;

/** 분석 없이 일봉만으로 계산한 카드 값. 데이터 캐시에 그대로 들어가므로 JSON 안전한 작은 값만 둔다. */
export interface HomeCardFacts {
    readonly lastClose: number;
    readonly changePercent: number;
    /** 5거래일 전 종가 대비 등락률(%). 봉이 모자라면 `null`. */
    readonly recentPercent: number | null;
    /** 21거래일 전 종가 대비 등락률(%). 봉이 모자라면 `null`. */
    readonly monthPercent: number | null;
    /** 1년 최고가 대비(0 이하). */
    readonly pctFromYearHigh: number;
    /** 1년 최저가 대비(0 이상). */
    readonly pctAboveYearLow: number;
    /** core `classifyTrend`의 판정. 저장된 분석이 없는 카드의 추세다. */
    readonly trend: Trend;
    /** 확정된 신호 가운데 가장 최근 것. 없으면 `null`. */
    readonly signal: SignalType | null;
    readonly fearGreed: {
        readonly score: number;
        readonly label: FearGreedLabel;
    } | null;
    /** 최근 3개월 종가(오래된 것부터). */
    readonly closes: readonly number[];
    /** 같은 구간의 50일·200일 평균. 골든·데드크로스 카드만 싣는다. */
    readonly averages: {
        readonly fast: readonly (number | null)[];
        readonly slow: readonly (number | null)[];
    } | null;
}

const TREND_OF: Record<TrendState, Trend> = {
    uptrend: 'bullish',
    downtrend: 'bearish',
    sideways: 'neutral',
};

/** 전송 크기를 줄이는 유효 숫자. 60px 높이 선에서는 차이가 보이지 않는다. */
const SERIES_PRECISION = 5;

function compact(value: number): number {
    return Number(value.toPrecision(SERIES_PRECISION));
}

function percentOver(
    closes: readonly number[],
    barsBack: number
): number | null {
    const last = closes.at(-1);
    const base = closes.at(-1 - barsBack);
    if (last === undefined || base === undefined || base === 0) return null;
    return ((last - base) / base) * 100;
}

function tail(
    series: readonly (number | null)[] | undefined
): readonly (number | null)[] {
    return (series ?? [])
        .slice(-HOME_CARD_CHART_BARS)
        .map(value => (value === null ? null : compact(value)));
}

/** 골든·데드크로스를 먼저, 그다음 가장 최근에 확정된 신호를 고른다. */
function pickSignal(data: BarsData): SignalType | null {
    const confirmed = detectSignals(data.bars, data.indicators).filter(
        signal => signal.phase === 'confirmed'
    );
    const cross = confirmed.find(signal => isAverageCross(signal.type));
    const latest = confirmed.toSorted((a, b) => b.detectedAt - a.detectedAt)[0];
    return (cross ?? latest)?.type ?? null;
}

/** 50일 평균과 200일 평균이 만난 신호인가. 카드가 두 평균선을 함께 그린다. */
function isAverageCross(type: SignalType | null): boolean {
    return type === 'golden_cross' || type === 'death_cross';
}

/** 일봉에서 홈 카드 값을 계산한다. 봉이 모자라면 `null`. 지표와 판정은 모두 core의 값이다. */
export function buildHomeCardFacts(data: BarsData): HomeCardFacts | null {
    const facts = buildTechnicalFacts(data.bars, data.indicators);
    if (facts === null) return null;
    const closes = data.bars.map(bar => bar.close);
    const signal = pickSignal(data);
    const fearGreed = symbolFearGreedSnapshot(data);
    return {
        lastClose: facts.lastClose,
        changePercent: facts.changePercent,
        recentPercent: percentOver(closes, RECENT_DAYS),
        monthPercent: percentOver(closes, MONTH_BARS),
        pctFromYearHigh: facts.pctFrom52wHigh,
        pctAboveYearLow: facts.pctAbove52wLow,
        trend: TREND_OF[classifyTrend(data.bars, data.indicators)],
        signal,
        fearGreed:
            fearGreed === null
                ? null
                : {
                      score: Math.round(fearGreed.score),
                      label: fearGreed.label,
                  },
        closes: closes.slice(-HOME_CARD_CHART_BARS).map(compact),
        averages: isAverageCross(signal)
            ? {
                  fast: tail(calculateMA(data.bars, GOLDEN_CROSS_FAST_PERIOD)),
                  slow: tail(calculateMA(data.bars, GOLDEN_CROSS_SLOW_PERIOD)),
              }
            : null,
    };
}
