/** 실제 yahoo-finance2 `quoteSummary`(`topHoldings` 모듈) 응답. 읽지 않는 `equityHoldings` 등의 하위 값은 뺐다. */
const positions = (over: Record<string, number>) => ({
    maxAge: 1,
    cashPosition: 0,
    stockPosition: 0,
    bondPosition: 0,
    otherPosition: 0,
    preferredPosition: 0,
    convertiblePosition: 0,
    ...over,
});

export const TOP_HOLDINGS_TQQQ = {
    topHoldings: {
        ...positions({
            cashPosition: 0.42470002,
            stockPosition: 0.5409,
            bondPosition: 0.0344,
        }),
        holdings: [
            {
                symbol: 'IQMM',
                holdingName: 'ProShares GENIUS Money Market ETF',
                holdingPercent: 0.18030149,
            },
            {
                symbol: 'AAPL',
                holdingName: 'Apple Inc',
                holdingPercent: 0.0517516,
            },
            {
                symbol: 'NVDA',
                holdingName: 'NVIDIA Corp',
                holdingPercent: 0.0368274,
            },
        ],
    },
};
export const TOP_HOLDINGS_GLD = {
    topHoldings: { ...positions({ otherPosition: 1 }), holdings: [] },
};
export const TOP_HOLDINGS_TLT = {
    topHoldings: {
        ...positions({ cashPosition: 0.0044, bondPosition: 0.9956 }),
        holdings: [],
    },
};
export const TOP_HOLDINGS_SQQQ = {
    topHoldings: {
        ...positions({ cashPosition: 1.3641, stockPosition: -0.3641 }),
        holdings: [
            {
                symbol: 'IQMM',
                holdingName: 'ProShares GENIUS Money Market ETF',
                holdingPercent: 0.53027177,
            },
        ],
    },
};
/** 한국 상장 펀드(069500.KS)는 이 모듈이 아예 오지 않는다. */
export const TOP_HOLDINGS_KOREAN = {};
