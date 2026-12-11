import type { MarketDataProvider } from '@y0ngha/siglens-core';

/**
 * core `getMarketSummary`는 시세에서 가격과 등락률만 남기고 시세 시각(`MarketQuote.timestamp`)을 버린다. 글은 시세가 그 세션의
 * 것인지 확인해야 하므로, 공급자를 감싸 `getQuote`가 돌려준 시각을 심볼별로 모은다. 다른 메서드는 원본 그대로 위임한다(`this`는
 * 원본에 묶는다 — 공급자 클래스가 내부 상태를 가질 수 있다).
 *
 * 같은 심볼을 여러 번 부르면 마지막 값이 남는다. 시각이 없는 시세는 기록하지 않는다 — 소비자는 "기록 없음"을 낡은 것으로 본다.
 */
export function recordQuoteTimes<P extends MarketDataProvider>(
    provider: P
): { provider: P; quotedAtBySymbol: ReadonlyMap<string, number> } {
    const quotedAtBySymbol = new Map<string, number>();
    const recording = new Proxy(provider, {
        get(target, property) {
            if (property === 'getQuote')
                return async (symbol: string) => {
                    const quote = await target.getQuote(symbol);
                    if (quote?.timestamp !== undefined)
                        quotedAtBySymbol.set(quote.symbol, quote.timestamp);
                    return quote;
                };
            const value: unknown = Reflect.get(target, property, target);
            return typeof value === 'function' ? value.bind(target) : value;
        },
    });
    return { provider: recording, quotedAtBySymbol };
}
