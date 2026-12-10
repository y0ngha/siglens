import type { KalshiMarket } from '@/shared/api/kalshi/kalshi.types';
import { KALSHI_MID_MAX_SPREAD } from '@/shared/config/marketExpectations';

/** 호가는 소수 넷째 자리까지다. 뺄셈의 부동소수 잡음(`0.55 - 0.5 = 0.05000000000000004`)이 경계 판정을 뒤집지 않게 맞춘다. */
const PRICE_SCALE = 10_000;

/** 예 쪽 호가 차이(0~1). 매수·매도 호가 중 하나라도 없거나 거꾸로면 `null`. */
export function kalshiSpread(market: KalshiMarket): number | null {
    const { yesBid, yesAsk } = market;
    if (yesBid === null || yesAsk === null || yesAsk < yesBid) return null;
    return Math.round((yesAsk - yesBid) * PRICE_SCALE) / PRICE_SCALE;
}

/**
 * 시장 하나의 "예" 확률. 호가 차이가 `KALSHI_MID_MAX_SPREAD` 이하면 중간값, 넘거나 호가가 없으면 마지막
 * 체결가다. 체결도 없고(`lastPrice === null`) 호가도 믿을 수 없으면 `null` — 넓은 호가의 중간값은 값이
 * 아니라 추측이라 대신 쓰지 않는다.
 */
export function kalshiYesProbability(market: KalshiMarket): number | null {
    const spread = kalshiSpread(market);
    if (
        spread !== null &&
        spread <= KALSHI_MID_MAX_SPREAD &&
        market.yesBid !== null &&
        market.yesAsk !== null
    ) {
        return (market.yesBid + market.yesAsk) / 2;
    }
    return market.lastPrice;
}
