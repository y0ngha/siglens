import type { ExpectationLiquidity } from '@/entities/market-expectations/model';
import { THIN_MARKET_THRESHOLDS } from '@/shared/config/marketExpectations';

/**
 * 얇은 시장 판정. 24시간 거래액이 5천 달러 미만이거나, 미결제가 2만 미만이거나, 호가 차이가 0.06을 넘으면
 * `thin`이다. 값이 없는 항목은 판단하지 않는다(출처가 그 값을 주지 않는 것이지 얇다는 뜻이 아니다).
 */
export function classifyQuality(
    liquidity: ExpectationLiquidity
): 'ok' | 'thin' {
    const { volume24hUsd, openInterest, spread } = liquidity;
    const thinVolume =
        volume24hUsd !== null &&
        volume24hUsd < THIN_MARKET_THRESHOLDS.minVolume24hUsd;
    const thinInterest =
        openInterest !== null &&
        openInterest < THIN_MARKET_THRESHOLDS.minOpenInterest;
    const wideSpread =
        spread !== null && spread > THIN_MARKET_THRESHOLDS.maxSpread;
    return thinVolume || thinInterest || wideSpread ? 'thin' : 'ok';
}
