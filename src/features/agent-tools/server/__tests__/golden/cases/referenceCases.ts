import {
    fakes,
    world,
} from '@/features/agent-tools/server/__tests__/golden/boundary';
import {
    CLOCKS,
    listCrypto,
    listKrStock,
    listUsStock,
    SYMBOLS,
    type GoldenCase,
} from '@/features/agent-tools/server/__tests__/golden/goldenCase';

const FUND = 'GLDL';
const FUND_NAME = 'Direxion Daily Goldenrod Bull 3X Shares';

function listFund(symbol: string, name: string, koreanName?: string): void {
    world.assets[symbol] = {
        symbol,
        name,
        ...(koreanName === undefined ? {} : { koreanName }),
    };
}

/** `get_etf_profile`: 배수 상품의 온전한 프로필, 한국 상장, ETF가 아닌 회사, 공급자 장애. */
export const etfProfileCases: GoldenCase[] = [
    {
        tool: 'get_etf_profile',
        name: 'us-leveraged-full-profile',
        now: CLOCKS.usOpen,
        args: { symbol: FUND },
        arrange: () => {
            listFund(FUND, FUND_NAME);
            fakes.getFmpEtfProfile.mockResolvedValue({
                name: FUND_NAME,
                issuer: 'Direxion',
                expenseRatioPct: 0.7512,
                aum: 12_841_663_210,
                nav: 41.27816,
                navCurrency: 'USD',
                inceptionDate: '2010-03-11',
                assetClass: 'Equity',
                domicile: 'US',
                holdingsCount: 42,
                description:
                    'The fund seeks daily investment results, before fees and expenses, of 300% of the performance of the Goldenrod Index.',
                updatedAt: '2026-11-18T03:12:48.873Z',
                sectorWeights: [
                    { name: 'Technology', weightPct: 99.1188 },
                    { name: 'Cash & Others', weightPct: 0.8812 },
                ],
                countryWeights: [
                    { name: 'United States', weightPct: 88.41 },
                    { name: 'Taiwan', weightPct: 11.59 },
                ],
            });
            fakes.getYahooTopHoldings.mockResolvedValue({
                assetMix: {
                    stockPct: 54.09,
                    bondPct: 3.44,
                    cashPct: 42.47,
                    otherPct: 0,
                },
                holdings: [
                    {
                        symbol: null,
                        name: 'Government Cash Fund',
                        weightPct: 11.02,
                    },
                    {
                        symbol: SYMBOLS.us,
                        name: 'Goldenrod Systems Inc.',
                        weightPct: 7.21,
                    },
                ],
            });
        },
    },
    {
        tool: 'get_etf_profile',
        name: 'kr-listed-fund-without-provider-profile',
        now: CLOCKS.krSession,
        args: { symbol: '900330.KS' },
        arrange: () => {
            listFund('900330.KS', 'GOLDEN Leverage', '골든 레버리지');
            fakes.resolveKrxTickTable.mockResolvedValue('etp');
        },
    },
    {
        tool: 'get_etf_profile',
        name: 'us-gold-fund-holds-no-stocks',
        now: CLOCKS.usOpen,
        args: { symbol: 'GLDB' },
        arrange: () => {
            listFund('GLDB', 'SPDR Golden Bullion Shares');
            fakes.getFmpEtfProfile.mockResolvedValue({
                name: 'SPDR Golden Bullion Shares',
                issuer: 'SPDR',
                expenseRatioPct: 0.4,
                aum: 118_122_650_000,
                nav: 325.41,
                navCurrency: 'USD',
                inceptionDate: '2004-11-18',
                assetClass: 'Commodities',
                domicile: 'US',
                holdingsCount: 0,
                description:
                    'The trust aims to mirror the price of physical gold bullion, less expenses.',
                updatedAt: '2026-11-18T08:25:30.346Z',
                sectorWeights: [{ name: 'Cash & Others', weightPct: 100 }],
                countryWeights: Array.from({ length: 14 }, (_, i) => ({
                    name: `Vault country ${i + 1}`,
                    weightPct: 14 - i,
                })),
            });
            fakes.getYahooTopHoldings.mockResolvedValue({
                holdings: [],
                assetMix: {
                    stockPct: 0,
                    bondPct: 0,
                    cashPct: 0,
                    otherPct: 100,
                },
            });
        },
    },
    {
        // 이름을 읽지 못한 ETF 목록의 티커: 펀드인 것은 알아도 배수와 방향은 모른다고 말해야 한다.
        tool: 'get_etf_profile',
        name: 'us-fund-name-unavailable',
        now: CLOCKS.usOpen,
        args: { symbol: 'SQQQ' },
        arrange: () => {
            listFund('SQQQ', 'SQQQ');
            fakes.getFmpEtfProfile.mockResolvedValue({
                name: null,
                issuer: 'Goldenrod Advisors',
                expenseRatioPct: 0.95,
                aum: 2_400_000_000,
                nav: 31.2,
                navCurrency: 'USD',
                inceptionDate: '2010-02-09',
                assetClass: 'Equity',
                domicile: 'US',
                holdingsCount: 101,
                description: null,
                updatedAt: null,
                sectorWeights: [{ name: 'Technology', weightPct: 51.2 }],
                countryWeights: [{ name: 'United States', weightPct: 97.1 }],
            });
        },
    },
    {
        tool: 'get_etf_profile',
        name: 'company-not-etf',
        now: CLOCKS.usOpen,
        args: { symbol: SYMBOLS.us },
        arrange: listUsStock,
    },
    {
        tool: 'get_etf_profile',
        name: 'provider-failed',
        now: CLOCKS.usOpen,
        args: { symbol: FUND },
        arrange: () => {
            listFund(FUND, FUND_NAME);
            fakes.getFmpEtfProfile.mockRejectedValue(new Error('FMP 429'));
        },
    },
];

const movers = (fetchedAt: string) => ({
    fetchedAt,
    rows: [
        {
            symbol: 'QRTZ',
            name: 'Quartzline Holdings',
            price: 48.217,
            changePct: 31.45678,
            exchange: 'NASDAQ',
        },
        {
            symbol: 'DIMEX',
            name: 'Dime Exploration',
            price: 0.4231,
            changePct: 88.3,
            exchange: 'AMEX',
        },
        {
            symbol: 'OVRC',
            name: 'Over Counter Corp',
            price: 7.1,
            changePct: 25.01,
            exchange: 'OTC',
        },
        {
            symbol: 'VLMR',
            name: 'Velmora Therapeutics',
            price: 18.4,
            changePct: 22.2222,
            exchange: 'NYSE',
        },
    ],
});

/** `get_market_movers`: 장중 상승 순위, 주말의 거래량 순위, 공급자 장애, 인자 오류. */
export const marketMoversCases: GoldenCase[] = [
    {
        tool: 'get_market_movers',
        name: 'gainers-open-session',
        now: CLOCKS.usOpen,
        args: { kind: 'gainers', limit: 2 },
        arrange: () =>
            void fakes.getFmpMarketMovers.mockResolvedValue(
                movers('2026-11-18T15:27:00.000Z')
            ),
    },
    {
        tool: 'get_market_movers',
        name: 'actives-weekend-with-penny',
        now: CLOCKS.weekend,
        args: { kind: 'actives', includePenny: true },
        arrange: () =>
            void fakes.getFmpMarketMovers.mockResolvedValue(
                movers('2026-11-21T15:41:00.000Z')
            ),
    },
    {
        tool: 'get_market_movers',
        name: 'provider-failed',
        now: CLOCKS.usOpen,
        args: { kind: 'losers' },
    },
    {
        tool: 'get_market_movers',
        name: 'invalid-args',
        now: CLOCKS.usOpen,
        args: { kind: 'hot' },
    },
];

/** `get_market_calendar`: 인기 종목 실적, 배당락, 상장 예정, 게스트의 관심종목, 인자 오류. */
export const marketCalendarCases: GoldenCase[] = [
    {
        tool: 'get_market_calendar',
        name: 'earnings-popular-default-week',
        now: CLOCKS.usOpen,
        args: { kind: 'earnings' },
        arrange: () => {
            const row = {
                epsActual: null,
                epsEstimated: 1.2345,
                revenueActual: null,
                revenueEstimated: 54_897_050_000,
            };
            fakes.fetchEarningsCalendar.mockImplementation(async from =>
                from === '2026-11-16'
                    ? [
                          { ...row, symbol: 'NVDA', date: '2026-11-18' },
                          { ...row, symbol: 'QRTZ', date: '2026-11-18' },
                          {
                              symbol: 'WMT',
                              date: '2026-11-19',
                              epsActual: 0.61,
                              epsEstimated: 0.6,
                              revenueActual: 178_100_000_000,
                              revenueEstimated: 177_430_000_000,
                          },
                      ]
                    : []
            );
            fakes.getTickerDisplayNames.mockResolvedValue({
                NVDA: { koreanName: '엔비디아', name: 'NVIDIA Corporation' },
            });
            fakes.loadEarningsHintBounded.mockResolvedValue({
                date: '2026-11-18',
                isEstimate: false,
                session: 'after_market',
                callAt: null,
            });
        },
    },
    {
        tool: 'get_market_calendar',
        name: 'dividends-explicit-range',
        now: CLOCKS.usOpen,
        args: { kind: 'dividends', from: '2026-11-23', to: '2026-11-27' },
        locale: 'en',
        arrange: () =>
            void fakes.fetchDividendsCalendar.mockResolvedValue([
                {
                    symbol: 'KO',
                    exDate: '2026-11-27',
                    recordDate: '2026-11-27',
                    paymentDate: '2026-12-15',
                    declarationDate: '2026-10-16',
                    amount: 0.51,
                    adjAmount: 0.51,
                    yieldPct: 2.9,
                    frequency: 'Quarterly',
                },
            ]),
    },
    {
        tool: 'get_market_calendar',
        name: 'ipos-partly-filled-rows',
        now: CLOCKS.usOpen,
        args: { kind: 'ipos', to: '2026-11-22' },
        caller: 'guest',
        arrange: () =>
            void fakes.fetchIposCalendar.mockResolvedValue([
                {
                    symbol: 'NWCO',
                    date: '2026-11-20',
                    company: 'Newco Robotics, Inc.',
                    exchange: 'NASDAQ',
                    status: 'Expected',
                    priceRange: '14.00 - 16.00',
                    shares: 12_500_000,
                },
                {
                    symbol: 'BARE',
                    date: '2026-11-19',
                    company: null,
                    exchange: null,
                    status: null,
                    priceRange: null,
                    shares: null,
                },
            ]),
    },
    {
        tool: 'get_market_calendar',
        name: 'watchlist-guest-login-required',
        now: CLOCKS.usOpen,
        args: { kind: 'earnings', scope: 'watchlist' },
        caller: 'guest',
    },
    {
        tool: 'get_market_calendar',
        name: 'invalid-args-range-too-long',
        now: CLOCKS.usOpen,
        args: { kind: 'earnings', from: '2026-11-18', to: '2026-12-18' },
    },
];

/** `get_intraday_window_stats`: 장중의 진행 중 구간, 고른 날짜 비교, 지연되는 한국 종목, 코인, 없는 심볼. */
export const intradayWindowCases: GoldenCase[] = [
    {
        tool: 'get_intraday_window_stats',
        name: 'us-open-window-in-progress',
        now: CLOCKS.usOpen,
        args: {
            symbol: SYMBOLS.us,
            from: '10:00',
            to: '11:00',
            timeZone: 'exchange',
            sessions: 3,
        },
        arrange: listUsStock,
    },
    {
        tool: 'get_intraday_window_stats',
        name: 'us-chosen-dates-in-user-zone',
        now: CLOCKS.usClosed,
        args: {
            symbol: SYMBOLS.us,
            from: '23:32',
            to: '00:30',
            dates: ['2026-11-11', '2026-11-18'],
        },
        arrange: listUsStock,
    },
    {
        tool: 'get_intraday_window_stats',
        name: 'kr-session-delayed',
        now: CLOCKS.krSession,
        args: { symbol: SYMBOLS.kr, from: '10:00', to: '10:30', sessions: 3 },
        arrange: listKrStock,
    },
    {
        tool: 'get_intraday_window_stats',
        name: 'crypto-always-open',
        now: CLOCKS.crypto,
        args: {
            symbol: SYMBOLS.crypto,
            from: '00:00',
            to: '02:00',
            timeZone: 'exchange',
            sessions: 2,
        },
        arrange: listCrypto,
    },
    {
        tool: 'get_intraday_window_stats',
        name: 'unknown-symbol-not-found',
        now: CLOCKS.usOpen,
        args: { symbol: 'NOPEQ', from: '22:30', to: '23:00' },
    },
];

/** `calculate`: 대표 산식 셋과 인자 오류. */
export const calculateCases: GoldenCase[] = [
    {
        tool: 'calculate',
        name: 'average-cost-with-current-price',
        now: CLOCKS.usOpen,
        args: {
            kind: 'average_cost',
            quantity: 10,
            averagePrice: 187.35,
            addQuantity: 5,
            addPrice: 160.1,
            currentPrice: 165.5,
        },
    },
    {
        tool: 'calculate',
        name: 'split-plan-won-into-dollar-prices',
        now: CLOCKS.usOpen,
        args: {
            kind: 'split_plan',
            amount: 10_000_000,
            prices: [180, 172.5, 165],
            fxRate: 1_432.5,
        },
        caller: 'guest',
    },
    {
        tool: 'calculate',
        name: 'leverage-short-past-liquidation',
        now: CLOCKS.usOpen,
        args: {
            kind: 'leverage',
            entryPrice: 50_000,
            leverage: 20,
            direction: 'short',
            currentPrice: 53_000,
        },
    },
    {
        tool: 'calculate',
        name: 'invalid-args-missing-field',
        now: CLOCKS.usOpen,
        args: { kind: 'dividend_income', quantity: 100, payments: 4 },
    },
];
