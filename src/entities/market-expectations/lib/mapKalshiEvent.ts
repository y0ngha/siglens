import { classifyQuality } from '@/entities/market-expectations/lib/classifyQuality';
import {
    kalshiSpread,
    kalshiYesProbability,
} from '@/entities/market-expectations/lib/kalshiProbability';
import {
    ladderToBuckets,
    type LadderRung,
} from '@/entities/market-expectations/lib/ladderToBuckets';
import { normalizeProbabilities } from '@/entities/market-expectations/lib/normalizeProbabilities';
import type {
    ExpectationLiquidity,
    ExpectationOutcome,
    MarketExpectation,
} from '@/entities/market-expectations/model';
import type {
    KalshiEvent,
    KalshiMarket,
} from '@/shared/api/kalshi/kalshi.types';
import type { KalshiSeriesConfig } from '@/shared/config/marketExpectations';

export interface KalshiMapping {
    readonly expectation: MarketExpectation;
    /**
     * 서로 배타적인 이벤트의 정규화 전 확률 합. 사다리는 `null`. 1에서 크게 벗어나면(호가가 넓다) 호출부가
     * 로그로 남긴다.
     */
    readonly rawSum: number | null;
    /** 가격이 없어 결과에서 뺀 시장 수. 0이 아니면 `quality`는 `thin`이다. */
    readonly dropped: number;
}

const MONTH_NUMBER: Readonly<Record<string, string>> = {
    JAN: '01',
    FEB: '02',
    MAR: '03',
    APR: '04',
    MAY: '05',
    JUN: '06',
    JUL: '07',
    AUG: '08',
    SEP: '09',
    OCT: '10',
    NOV: '11',
    DEC: '12',
};

const TICKER_MONTH_PATTERN = /-(\d{2})([A-Z]{3})/;
const TICKER_DATE_PATTERN = /-(\d{2})([A-Z]{3})(\d{2})(?:$|-)/;
const ISO_DATE_LENGTH = 10;

/** `KXCPI-26NOV` → `2026-11`. 접미사가 없거나 월 이름이 아니면 `null`. */
function tickerMonth(eventTicker: string): string | null {
    const match = TICKER_MONTH_PATTERN.exec(eventTicker);
    const month = match?.[2] === undefined ? undefined : MONTH_NUMBER[match[2]];
    return match?.[1] === undefined || month === undefined
        ? null
        : `20${match[1]}-${month}`;
}

/** `KXCBDECISIONJAPAN-26DEC17` → `2026-12-17`. 일(日) 접미사가 없거나 월 이름이 아니면 `null`. */
function tickerDate(eventTicker: string): string | null {
    const match = TICKER_DATE_PATTERN.exec(eventTicker);
    const month = match?.[2] === undefined ? undefined : MONTH_NUMBER[match[2]];
    return match?.[1] === undefined ||
        match[3] === undefined ||
        month === undefined
        ? null
        : `20${match[1]}-${month}-${match[3]}`;
}

function firstCloseTime(markets: readonly KalshiMarket[]): string | null {
    const times = markets.flatMap(market =>
        market.closeTime === null ? [] : [market.closeTime]
    );
    return times.toSorted()[0] ?? null;
}

function subjectDate(
    event: KalshiEvent,
    series: KalshiSeriesConfig
): string | null {
    const closeTime = firstCloseTime(event.markets);
    switch (series.subjectFrom) {
        case 'strike_date':
            return (
                (event.strikeDate ?? closeTime)?.slice(0, ISO_DATE_LENGTH) ??
                null
            );
        case 'ticker_month':
            return tickerMonth(event.ticker);
        case 'ticker_date':
            return tickerDate(event.ticker);
        case 'close_date':
            return closeTime?.slice(0, ISO_DATE_LENGTH) ?? null;
    }
}

interface PricedMarket {
    readonly market: KalshiMarket;
    readonly prob: number;
}

/** 결과 키는 시장 티커의 마지막 마디(`KXFEDDECISION-27JAN-H25` → `H25`). */
const outcomeKey = (market: KalshiMarket): string =>
    market.ticker.split('-').at(-1) ?? market.ticker;

function sumOrNull(values: readonly (number | null)[]): number | null {
    const present = values.flatMap(value => (value === null ? [] : [value]));
    return present.length === 0
        ? null
        : present.reduce((sum, value) => sum + value, 0);
}

/** 0.5에 가장 가까운 확률의 시장 호가 차이 — 결과가 갈리는 곳의 유동성이 시장의 질을 말한다. */
function representativeSpread(priced: readonly PricedMarket[]): number | null {
    const closest = priced.toSorted(
        (a, b) => Math.abs(a.prob - 0.5) - Math.abs(b.prob - 0.5)
    )[0];
    return closest === undefined ? null : kalshiSpread(closest.market);
}

function buildOutcomes(
    event: KalshiEvent,
    series: KalshiSeriesConfig,
    priced: readonly PricedMarket[]
): { outcomes: ExpectationOutcome[]; rawSum: number | null } | null {
    if (event.mutuallyExclusive) {
        const normalized = normalizeProbabilities(
            priced.map(({ market, prob }) => ({
                key: outcomeKey(market),
                label: market.yesSubTitle,
                prob,
            }))
        );
        return {
            outcomes: [...normalized.outcomes],
            rawSum: normalized.rawSum,
        };
    }
    // 시장 하나짜리 예/아니오 이벤트(셧다운, 새 관세)는 사다리가 아니라 두 결과다.
    const [only] = priced;
    if (
        priced.length === 1 &&
        only !== undefined &&
        only.market.strikeType === null
    ) {
        return {
            outcomes: [
                { key: 'yes', label: 'Yes', prob: only.prob },
                { key: 'no', label: 'No', prob: 1 - only.prob },
            ],
            rawSum: null,
        };
    }
    const rungs = priced.flatMap(({ market, prob }): LadderRung[] =>
        market.strikeType === 'greater' && market.floorStrike !== null
            ? [{ threshold: market.floorStrike, probAbove: prob }]
            : []
    );
    // 사다리가 아닌 시장이 섞였거나 단이 하나뿐이면 구간으로 바꿀 수 없다.
    if (rungs.length !== priced.length || rungs.length < 2) return null;
    return {
        outcomes: ladderToBuckets(rungs, { unit: series.valueSuffix }),
        rawSum: null,
    };
}

/**
 * Kalshi 이벤트 하나 → 시장 기대. 배타적 이벤트(연준 결정, 지수 범위)는 결과별 확률을 합 1로 맞추고,
 * 시장 하나짜리 예/아니오 이벤트는 `yes`·`no` 두 결과로, 그 밖의 이벤트는 "X 초과" 사다리를 구간 확률로 바꾼다.
 * 어느 쪽도 아니거나 가격이 있는 시장이 없으면 `null`.
 *
 * 결과 이름은 Kalshi가 준 `yes_sub_title` 그대로다(번역은 표시 계층 몫).
 */
export function mapKalshiEvent(
    event: KalshiEvent,
    series: KalshiSeriesConfig,
    asOf: string
): KalshiMapping | null {
    const active = event.markets.filter(
        market => market.status === null || market.status === 'active'
    );
    const priced = active.flatMap((market): PricedMarket[] => {
        const prob = kalshiYesProbability(market);
        return prob === null ? [] : [{ market, prob }];
    });
    const built = buildOutcomes(event, series, priced);
    const date = subjectDate(event, series);
    if (built === null || date === null || priced.length === 0) return null;
    const liquidity: ExpectationLiquidity = {
        volume24hUsd: sumOrNull(active.map(market => market.volume24h)),
        openInterest: sumOrNull(active.map(market => market.openInterest)),
        spread: representativeSpread(priced),
    };
    const dropped = active.length - priced.length;
    return {
        expectation: {
            family: series.family,
            subject: `${series.subjectPrefix}:${date}`,
            market: series.market,
            source: 'kalshi',
            sourceKind: 'prediction_market',
            outcomes: built.outcomes,
            scalar: null,
            resolvesAt: event.strikeDate ?? firstCloseTime(event.markets),
            liquidity,
            quality: dropped > 0 ? 'thin' : classifyQuality(liquidity),
            question: event.title === '' ? null : event.title,
            sourceRef: event.ticker,
            asOf,
            primary: false,
        },
        rawSum: built.rawSum,
        dropped,
    };
}
