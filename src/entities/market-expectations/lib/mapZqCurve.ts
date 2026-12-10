import type {
    MarketExpectation,
    ZqRaw,
} from '@/entities/market-expectations/model';

/** 월물 가격의 단위 표식. 내재 금리는 `100 − 가격`이라 가격 그대로 보관한다. */
export const ZQ_PRICE_UNIT = 'price';

/**
 * ZQ 월물 원본 → 월물마다 스칼라 하나(`zq:YYYY-MM`). 확률은 만들지 않는다 — 회의 일정과 현재 금리가 필요한
 * 내재 금리 경로 계산(`impliedFedPath`)은 core 몫이고, 여기서는 일별 시리즈로 남길 가격만 정규화한다.
 *
 * 거래량은 계약 수라 `volume24hUsd`(달러)에 넣지 않는다 — 얇은 시장 판정에서 선물은 제외한다(`quality: 'ok'`).
 */
export function mapZqCurve(raw: ZqRaw): MarketExpectation[] {
    return raw.contracts.map(contract => ({
        family: 'policy_rate',
        subject: `zq:${contract.month}`,
        market: 'us',
        source: 'zq',
        sourceKind: 'futures',
        outcomes: null,
        scalar: { value: contract.price, unit: ZQ_PRICE_UNIT },
        resolvesAt: null,
        liquidity: { volume24hUsd: null, openInterest: null, spread: null },
        quality: 'ok',
        question: null,
        sourceRef: contract.symbol,
        asOf: raw.asOf,
        primary: false,
    }));
}
