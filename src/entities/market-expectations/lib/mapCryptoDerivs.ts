import type { MarketExpectation } from '@/entities/market-expectations/model';
import type { DvolSeries } from '@/shared/api/deribit/dvol';
import type { FundingRate } from '@/shared/api/perpFunding/fundingRates';

const PERCENT = 100;
const NO_LIQUIDITY = {
    volume24hUsd: null,
    openInterest: null,
    spread: null,
} as const;

/** Deribit 내재 변동성 지수(DVOL) → 스칼라 기대(`dvol:BTC`, 연율 %). */
export function dvolExpectation(series: DvolSeries): MarketExpectation {
    return {
        family: 'crypto_derivs',
        subject: `dvol:${series.currency}`,
        market: 'crypto',
        source: 'deribit',
        sourceKind: 'derivatives',
        outcomes: null,
        scalar: { value: series.latest.close, unit: 'percent' },
        resolvesAt: null,
        liquidity: NO_LIQUIDITY,
        quality: 'ok',
        question: null,
        sourceRef: `${series.currency}-DVOL`,
        asOf: new Date(series.latest.timestamp).toISOString(),
        primary: false,
    };
}

/** 무기한 선물 펀딩비 → 스칼라 기대(`funding:BTC`, 8시간 정산 주기당 %). 출처는 응답한 거래소다. */
export function fundingExpectation(rate: FundingRate): MarketExpectation {
    return {
        family: 'crypto_derivs',
        subject: `funding:${rate.asset}`,
        market: 'crypto',
        source: rate.source,
        sourceKind: 'derivatives',
        outcomes: null,
        scalar: { value: rate.rate * PERCENT, unit: 'percent_per_8h' },
        resolvesAt: null,
        liquidity: NO_LIQUIDITY,
        quality: 'ok',
        question: null,
        sourceRef: rate.symbol,
        asOf: new Date(rate.asOf).toISOString(),
        primary: false,
    };
}
