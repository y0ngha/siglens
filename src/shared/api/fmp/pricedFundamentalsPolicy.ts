import type {
    FundamentalProfile,
    FundamentalValuationMetrics,
} from '@y0ngha/siglens-core';
import {
    FMP_FUNDAMENTAL_CACHE_TTL_SECONDS,
    FMP_REPRICED_CACHE_TTL_SECONDS,
    ISO_DATE_LENGTH,
    MS_PER_DAY,
    SECONDS_PER_DAY,
} from '@/shared/config/time';

/*
 * 주가로 계산한 FMP 값(시가총액, PER·PSR·PBR·PEG·EV/EBITDA)을 지금 주가로 다시 맞추는 규칙 — 이 파일
 * 전체의 정책.
 *
 * 이 값들은 `주가 × 회사가 결산 때만 바꾸는 값`이다. 그래서 FMP 값을 그 값을 계산한 주가(**기준
 * 주가**)와 함께 저장하고, 읽을 때 `지금 주가 ÷ 기준 주가`를 곱한다. EPS나 주식 수로 처음부터 계산하지
 * 않는 이유: ADR은 재무제표 통화와 주식 비율이 주가와 달라 직접 나누면 틀린다. 비율을 곱하면 FMP가 이미
 * 맞춰 둔 환산이 그대로 남고, 적자 회사의 음수 PER도 부호가 유지된다.
 *
 * - 기준 주가: FMP가 값과 함께 준 주가가 지금 주가와 {@link MAX_PRICE_DRIFT} 안이면 그것, 아니면(분할 직후의
 *   옛 주가, 값 없음) 받은 순간의 주가다. PER × EPS로 되짚지 않는다 — FMP의 EPS와 배수는 주식 수 기준이 달라
 *   주식 수가 변한 회사에서 어긋난다.
 * - 지금 주가가 기준 주가에서 {@link MAX_PRICE_DRIFT}보다 멀어지면 다시 받는다. 주식 분할은 EPS와 주식 수도
 *   함께 바꾸므로 비율로 맞출 수 없는데, 5:4 분할(−20%)부터 이 조건에 걸린다.
 * - 주가를 모르면(조회 실패) 맞추지 않고 FMP 값을 그대로 쓴다. 기준 주가 없이 저장한 값은 하루만 둔다.
 *
 * **감수하는 것:** 10% 주식배당처럼 작은 분할과 자사주 매입은 최대 7일 늦게 반영된다.
 */

/** 저장한 값을 비율로 맞춰 쓰는 주가 차이의 한계(±15%). */
const MAX_PRICE_DRIFT = 0.15;

/** 실적 발표 예정일 이만큼 전부터는 하루 TTL로 돌아간다(예정일이 앞당겨지는 경우의 여유). */
const EARNINGS_GUARD_DAYS = 7;

/**
 * 다음 실적일이 이보다 멀면 방금 분기 실적을 낸 회사로 보고 하루 TTL을 쓴다. 분기 간격 약 91일에서
 * FMP가 새 분기를 TTM 값에 넣을 때까지의 여유 14일을 뺀 값이다.
 */
const JUST_REPORTED_DAYS = 77;

/** 가격이 있는 양수인지 — 0·음수·NaN은 조회 실패로 본다. */
export function isUsablePrice(
    price: number | null | undefined
): price is number {
    return typeof price === 'number' && Number.isFinite(price) && price > 0;
}

/** 기준 주가로 저장한 값을 지금 주가에 맞춰 써도 되는가. 둘 중 하나라도 모르면 판정하지 않고 `true`다. */
export function isWithinPriceDrift(
    anchorPrice: number | null,
    price: number | null
): boolean {
    if (anchorPrice === null || price === null) return true;
    return Math.abs(price / anchorPrice - 1) <= MAX_PRICE_DRIFT;
}

/** 방금 받은 FMP 값의 기준 주가(파일 상단 규칙). 지금 주가를 모르면 `null`. */
export function anchorPriceOf(
    providerPrice: number | null,
    price: number | null
): number | null {
    if (price === null) return null;
    return isUsablePrice(providerPrice) &&
        isWithinPriceDrift(providerPrice, price)
        ? providerPrice
        : price;
}

/** 곱할 비율. 맞출 수 없으면 1(FMP 값 그대로). */
function priceRatio(anchorPrice: number | null, price: number | null): number {
    return anchorPrice === null || price === null ? 1 : price / anchorPrice;
}

const scaled = (value: number | null, factor: number): number | null =>
    value === null ? null : value * factor;

/** 시가총액을 지금 주가로 맞춘 프로필. */
export function repriceProfile(
    profile: FundamentalProfile,
    anchorPrice: number | null,
    price: number | null
): FundamentalProfile {
    return {
        ...profile,
        marketCap: Math.round(
            profile.marketCap * priceRatio(anchorPrice, price)
        ),
    };
}

/**
 * 주가 배수를 지금 주가로 맞춘 지표. EV/EBITDA는 순부채가 주가와 무관하므로 기업가치 중 시가총액
 * 몫(`equityShareOfEv`)에만 비율을 적용한다. EPS는 주가와 무관해 그대로다.
 */
export function repriceKeyMetrics(
    metrics: FundamentalValuationMetrics,
    equityShareOfEv: number | null,
    anchorPrice: number | null,
    price: number | null
): FundamentalValuationMetrics {
    const ratio = priceRatio(anchorPrice, price);
    return {
        peRatioTTM: scaled(metrics.peRatioTTM, ratio),
        priceToSalesRatioTTM: scaled(metrics.priceToSalesRatioTTM, ratio),
        pbRatioTTM: scaled(metrics.pbRatioTTM, ratio),
        pegRatioTTM: scaled(metrics.pegRatioTTM, ratio),
        enterpriseValueOverEBITDATTM: scaled(
            metrics.enterpriseValueOverEBITDATTM,
            1 + (equityShareOfEv ?? 0) * (ratio - 1)
        ),
        epsTTM: metrics.epsTTM,
    };
}

/** 프로필(시가총액)의 TTL(초). 기준 주가가 있으면 7일, 없으면 하루. */
export function pricedProfileTtlSeconds(anchorPrice: number | null): number {
    return anchorPrice === null
        ? FMP_FUNDAMENTAL_CACHE_TTL_SECONDS
        : FMP_REPRICED_CACHE_TTL_SECONDS;
}

/**
 * TTM 지표의 TTL(초). 분기 실적이 나오면 EPS·매출이 바뀌므로 다음 실적일을 본다: 발표 7일 전까지 최대
 * 7일, 발표 직전·직후와 일정을 모르는 동안은 하루.
 *
 * @param nextEarningsDate 다음 실적 예정일(`YYYY-MM-DD…`), 모르면 `null`
 * @param today 오늘(UTC, `YYYY-MM-DD`)
 */
export function pricedTtmTtlSeconds(
    nextEarningsDate: string | null,
    today: string
): number {
    if (nextEarningsDate === null) return FMP_FUNDAMENTAL_CACHE_TTL_SECONDS;
    const daysToEarnings =
        (Date.parse(nextEarningsDate.slice(0, ISO_DATE_LENGTH)) -
            Date.parse(today)) /
        MS_PER_DAY;
    // 날짜를 못 읽으면 NaN이고, 아래 비교가 false가 되어 하루다.
    if (!(daysToEarnings <= JUST_REPORTED_DAYS))
        return FMP_FUNDAMENTAL_CACHE_TTL_SECONDS;
    return Math.min(
        FMP_REPRICED_CACHE_TTL_SECONDS,
        Math.max(
            FMP_FUNDAMENTAL_CACHE_TTL_SECONDS,
            (daysToEarnings - EARNINGS_GUARD_DAYS) * SECONDS_PER_DAY
        )
    );
}
