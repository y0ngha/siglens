/** 실제 FMP 응답에서 옮긴 ETF 프로필 픽스처. 긴 설명만 앞 문장으로 줄였고 키와 숫자 모양은 와이어 그대로다. */
export const ETF_INFO_TQQQ = [
    {
        symbol: 'TQQQ',
        name: 'ProShares UltraPro QQQ',
        description:
            'TQQQ is a levered fund that delivers 3x exposure only over a one-day holding period of NASDAQ-100 stocks.',
        isin: 'US74347X8314',
        assetClass: 'Equity',
        securityCusip: '74347X831',
        domicile: 'US',
        website:
            'https://www.proshares.com/our-etfs/leveraged-and-inverse/tqqq',
        etfCompany: 'ProShares',
        expenseRatio: 0.94,
        assetsUnderManagement: 32951380654,
        avgVolume: 75024671,
        inceptionDate: '2010-02-09',
        nav: 51.86,
        navCurrency: 'USD',
        holdingsCount: 123,
        isActivelyTrading: true,
        updatedAt: '2026-12-31T03:25:40.088Z',
        sectorsList: [
            { industry: 'Cash & Others', exposure: 35.5475605765804 },
            { industry: 'Technology', exposure: 31.765166473789634 },
            { industry: 'Government', exposure: 7.511781825942097 },
            { industry: 'Consumer Cyclical', exposure: 6.61722831976698 },
            { industry: 'Communication Services', exposure: 6.480224688926809 },
            { industry: 'Consumer Defensive', exposure: 4.167764432165574 },
            { industry: 'Industrials', exposure: 3.6408645097742784 },
            { industry: 'Healthcare', exposure: 2.680769847897175 },
            { industry: 'Utilities', exposure: 0.6537126622730787 },
            { industry: 'Basic Materials', exposure: 0.5768980227481337 },
            { industry: 'Energy', exposure: 0.24061811655873264 },
            { industry: 'Financial Services', exposure: 0.11741052357709782 },
        ],
    },
];

/** 금을 직접 담는 펀드. 보유 종목 수가 0이고 섹터는 현금 100%로 온다. */
export const ETF_INFO_GLD = [
    {
        symbol: 'GLD',
        name: 'SPDR Gold Shares',
        description:
            'The SPDR Gold Trust aims to mirror the market price movements of physical gold bullion, after deducting its operational expenses.',
        isin: 'US78463V1070',
        assetClass: 'Commodities',
        securityCusip: '78463V107',
        domicile: 'US',
        website:
            'https://www.ssga.com/us/en/institutional/etfs/spdr-gold-shares-gld',
        etfCompany: 'SPDR',
        expenseRatio: 0.4,
        assetsUnderManagement: 118122650000,
        avgVolume: 9556117,
        inceptionDate: '2004-11-18',
        nav: 325.41,
        navCurrency: 'USD',
        holdingsCount: 0,
        isActivelyTrading: true,
        updatedAt: '2026-12-31T08:25:30.346Z',
        sectorsList: [{ industry: 'Cash & Others', exposure: 100 }],
    },
];

export const ETF_SECTORS_TQQQ = ETF_INFO_TQQQ.flatMap(({ sectorsList }) =>
    sectorsList.map(({ industry, exposure }) => ({
        symbol: 'TQQQ',
        sector: industry,
        weightPercentage: exposure,
    }))
);

/** SPY의 국가 비중에서 고른 세 행. */
export const ETF_COUNTRIES_SPY = [
    { country: 'Ireland', weightPercentage: '0.03%' },
    { country: 'United States', weightPercentage: '99.48%' },
    { country: 'Switzerland', weightPercentage: '0.27%' },
];
