import 'server-only';
import type { MarketQuote } from '@y0ngha/siglens-core';
import { isUsablePrice } from '@/shared/api/fmp/pricedFundamentalsPolicy';
import { getOrSetCache, setCacheValue } from '@/shared/cache/getOrSetCache';
import { SECONDS_PER_QUARTER_DAY } from '@/shared/config/time';
import { buildRecentPriceKey } from './marketCacheKeys';

/** 시세에서 쓸 수 있는 주가. 시세가 없거나 0·음수·NaN이면 `null`. */
export function usablePriceOf(quote: MarketQuote | null): number | null {
    return isUsablePrice(quote?.price) ? quote.price : null;
}

/** 방금 조회한 시세의 주가를 6시간 남긴다. 쓸 수 없는 시세는 남기지 않는다. Redis 실패는 삼킨다. */
export async function rememberRecentPrice(
    symbol: string,
    quote: MarketQuote | null
): Promise<void> {
    const price = usablePriceOf(quote);
    if (price === null) return;
    await setCacheValue(
        buildRecentPriceKey(symbol),
        price,
        SECONDS_PER_QUARTER_DAY
    );
}

/**
 * 6시간 안에 누가 조회한 주가, 없으면 `fetchQuote`로 받은 주가. 받지 못하면 `null`이고 저장하지 않는다.
 */
export function readRecentPrice(
    symbol: string,
    fetchQuote: () => Promise<MarketQuote | null>
): Promise<number | null> {
    return getOrSetCache<number | null>(
        buildRecentPriceKey(symbol),
        SECONDS_PER_QUARTER_DAY,
        async () => usablePriceOf(await fetchQuote()),
        price => price !== null
    );
}
