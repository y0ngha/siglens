import type { FmpEtfProfile } from '@/shared/api/fmp/etfProfileClient';
import type { YahooFundHoldings } from '@/shared/api/yahoo/yahooTopHoldingsSource';

/** 주식을 담는 펀드의 온전한 프로필. */
export const EQUITY_PROFILE: FmpEtfProfile = {
    name: 'Sample 500 ETF',
    issuer: 'Sample Advisors',
    expenseRatioPct: 0.0945,
    aum: 612_345_000_000,
    nav: 601.23,
    navCurrency: 'USD',
    inceptionDate: '1993-01-22',
    assetClass: 'Equity',
    domicile: 'US',
    holdingsCount: 503,
    description: 'Tracks large US companies.',
    updatedAt: '2026-12-31T03:25:40.088Z',
    sectorWeights: [
        { name: 'Technology', weightPct: 33.456 },
        { name: 'Healthcare', weightPct: 10.2 },
    ],
    countryWeights: [{ name: 'United States', weightPct: 99.481 }],
};

/** 채권 펀드: 공급자가 보유 종목을 주지 않고 섹터를 국채로 묶는다. */
export const BOND_PROFILE: FmpEtfProfile = {
    ...EQUITY_PROFILE,
    name: 'Sample Treasury ETF',
    assetClass: 'Fixed Income',
    sectorWeights: [{ name: 'Government', weightPct: 99.5 }],
};

/** 공급자가 보통 주는 길이(10)보다 긴 보유 목록. */
export const EQUITY_HOLDINGS: YahooFundHoldings = {
    holdings: Array.from({ length: 12 }, (_, i) => ({
        symbol: `H${i}`,
        name: `Holding ${i}`,
        weightPct: 7.2 - i / 10,
    })),
    assetMix: { stockPct: 99.6, bondPct: 0, cashPct: 0.4, otherPct: 0 },
};

export const BOND_HOLDINGS: YahooFundHoldings = {
    holdings: [],
    assetMix: { stockPct: 0, bondPct: 99.56, cashPct: 0.44, otherPct: 0 },
};
