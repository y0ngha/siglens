import 'server-only';
import type {
    FundamentalProfile,
    FundamentalRatiosInput,
    FundamentalValuationMetrics,
} from '@y0ngha/siglens-core';
import { getOrSetCache } from '@/shared/cache/getOrSetCache';
import { FMP_FUNDAMENTAL_CACHE_TTL_SECONDS } from '@/shared/config/time';
import { toUtcIsoDate } from '@/shared/lib/isoDate';
import type { PricedProfile, PricedTtm } from './fundamentalClient';
import {
    anchorPriceOf,
    isWithinPriceDrift,
    pricedProfileTtlSeconds,
    pricedTtmTtlSeconds,
    repriceKeyMetrics,
    repriceProfile,
} from './pricedFundamentalsPolicy';
import { sym } from './symKey';

/** 주가로 계산한 값을 그 주가와 함께 주는 FMP 클라이언트 표면. 장애는 throw한다. */
export interface PricedFundamentalSource {
    getPricedProfile(symbol: string): Promise<PricedProfile | null>;
    getPricedTtm(symbol: string): Promise<PricedTtm | null>;
}

/** {@link PricedFundamentals}가 읽는 것들. 두 조회 모두 실패를 던지지 않고 `null`로 돌려준다. */
export interface PricedFundamentalsDeps {
    priceOf(symbol: string): Promise<number | null>;
    nextEarningsDate(symbol: string): Promise<string | null>;
}

/** 캐시에 담는 모양 — FMP 값과 그 값의 기준 주가. `value`가 `null`이면 FMP에 데이터가 없는 종목이다. */
interface Anchored<T> {
    value: T | null;
    anchorPrice: number | null;
}

/**
 * 시가총액과 주가 배수를 FMP에서 가끔만 받고 **읽을 때마다 지금 주가로 맞춰** 돌려준다(규칙은
 * `pricedFundamentalsPolicy.ts`). 화면·AI 분석·에이전트가 모두 `CachedFundamentalProvider`를 거쳐 여기에
 * 닿으므로 같은 기준을 본다.
 *
 * FMP 장애는 throw라 캐싱되지 않는다. key-metrics-ttm과 ratios-ttm은 늘 한 쌍으로 오므로 한 키에 함께 둔다.
 */
export class PricedFundamentals {
    constructor(
        private readonly source: PricedFundamentalSource,
        private readonly deps: PricedFundamentalsDeps
    ) {}

    async getProfile(symbol: string): Promise<FundamentalProfile | null> {
        const price = await this.deps.priceOf(symbol);
        const { value, anchorPrice } = await this.readAnchored(
            `fundamental:priced-profile:${sym(symbol)}`,
            price,
            () => this.source.getPricedProfile(symbol),
            entry => pricedProfileTtlSeconds(entry.anchorPrice)
        );
        return value === null
            ? null
            : repriceProfile(value.profile, anchorPrice, price);
    }

    async getKeyMetricsTtm(
        symbol: string
    ): Promise<FundamentalValuationMetrics | null> {
        const price = await this.deps.priceOf(symbol);
        const { value, anchorPrice } = await this.readTtm(symbol, price);
        return value === null
            ? null
            : repriceKeyMetrics(
                  value.keyMetrics,
                  value.equityShareOfEv,
                  anchorPrice,
                  price
              );
    }

    /** 수익성·건전성 비율. 주가와 무관하지만 배수와 같은 응답이라 같은 캐시에서 꺼낸다. */
    async getRatiosTtm(symbol: string): Promise<FundamentalRatiosInput | null> {
        const price = await this.deps.priceOf(symbol);
        return (await this.readTtm(symbol, price)).value?.ratios ?? null;
    }

    private readTtm(
        symbol: string,
        price: number | null
    ): Promise<Anchored<PricedTtm>> {
        return this.readAnchored(
            // `-v2`: 기준 주가가 FMP 시세다. 버전 없는 키는 기준이 달라 읽으면 안 된다.
            `fundamental:priced-ttm-v2:${sym(symbol)}`,
            price,
            () => this.source.getPricedTtm(symbol),
            entry => this.ttmTtl(symbol, entry)
        );
    }

    private async ttmTtl(
        symbol: string,
        { value, anchorPrice }: Anchored<PricedTtm>
    ): Promise<number> {
        // 다른 주가로 맞출 수 없는 값은 하루만 둔다 — 기준 주가를 모르거나, EV를 나눌 수 없는데 EV/EBITDA가 있을 때.
        const isRepriceable =
            value !== null &&
            anchorPrice !== null &&
            (value.equityShareOfEv !== null ||
                value.keyMetrics.enterpriseValueOverEBITDATTM === null);
        return isRepriceable
            ? pricedTtmTtlSeconds(
                  await this.deps.nextEarningsDate(symbol),
                  toUtcIsoDate(new Date())
              )
            : FMP_FUNDAMENTAL_CACHE_TTL_SECONDS;
    }

    private readAnchored<T extends { providerPrice: number | null }>(
        key: string,
        price: number | null,
        fetchValue: () => Promise<T | null>,
        ttl: (entry: Anchored<T>) => number | Promise<number>
    ): Promise<Anchored<T>> {
        return getOrSetCache<Anchored<T>>(
            key,
            ttl,
            async () => {
                const value = await fetchValue();
                return {
                    value,
                    anchorPrice:
                        value === null
                            ? null
                            : anchorPriceOf(value.providerPrice, price),
                };
            },
            () => true,
            entry => isWithinPriceDrift(entry.anchorPrice, price)
        );
    }
}
