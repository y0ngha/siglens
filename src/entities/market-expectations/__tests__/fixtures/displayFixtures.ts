import type {
    ExpectationsDisplayInput,
    LatestInput,
    ZqRawInput,
} from '@/entities/market-expectations/lib/displayModel';
import type { MarketExpectation } from '@/entities/market-expectations/model';

/** ET 2026-12-10 07:00. 다음 FOMC는 2027-01-27(12월 회의는 어제 끝났다). */
export const FIXTURE_NOW = new Date('2026-12-10T12:00:00.000Z');
export const FIXTURE_AS_OF = '2026-12-10T11:00:00.000Z';

export function expectation(
    overrides: Partial<MarketExpectation>
): MarketExpectation {
    return {
        family: 'policy_rate',
        subject: 'fomc:2027-01-27',
        market: 'us',
        source: 'kalshi',
        sourceKind: 'prediction_market',
        outcomes: null,
        scalar: null,
        resolvesAt: null,
        liquidity: {
            volume24hUsd: 300_000,
            openInterest: 900_000,
            spread: 0.02,
        },
        quality: 'ok',
        question: null,
        sourceRef: 'ref',
        asOf: FIXTURE_AS_OF,
        primary: true,
        ...overrides,
    };
}

/** 12/9 결정(ET 14:00) 다음 날 관측까지 들어온 FRED 값. 이 관측이면 목표 범위가 결정을 반영한 것이다. */
export const FRED_AFTER_DECISION = '2026-12-10T00:00:00.000Z';

export function fredScalar(
    id: string,
    value: number,
    family: MarketExpectation['family'] = 'policy_rate',
    pctile1y?: number,
    asOf = '2026-12-09T00:00:00.000Z'
): MarketExpectation {
    return expectation({
        family,
        subject: `fred:${id}`,
        source: 'fred',
        sourceKind: 'bond_market',
        scalar: {
            value,
            unit: 'percent',
            ...(pctile1y === undefined ? {} : { pctile1y }),
        },
        primary: false,
        sourceRef: id,
        asOf,
    });
}

/** 12월부터 이듬해 6월까지 한 달씩. 2월부터는 3.83%(= 3.64%에서 0.76칸 인상 반영)로 평평하다. */
export const FIXTURE_ZQ: ZqRawInput = {
    asOf: FIXTURE_AS_OF,
    contracts: [
        { month: '2026-12', price: 96.36 },
        { month: '2027-01', price: 96.3353 },
        { month: '2027-02', price: 96.17 },
        { month: '2027-03', price: 96.17 },
        { month: '2027-04', price: 96.17 },
        { month: '2027-05', price: 96.17 },
        { month: '2027-06', price: 96.17 },
    ],
};

export const FOMC_PREDICTION = expectation({
    outcomes: [
        { key: 'H26', label: 'Hike >25bps', prob: 0.01 },
        { key: 'H25', label: 'Hike 25bps', prob: 0.64 },
        { key: 'H0', label: 'Hold', prob: 0.33 },
        { key: 'C25', label: 'Cut 25bps', prob: 0.02 },
    ],
    resolvesAt: '2027-01-27T19:00:00.000Z',
    sourceRef: 'KXFEDDECISION-27JAN',
});

export const CPI_PREDICTION = expectation({
    family: 'macro_print',
    subject: 'cpi:2026-11',
    resolvesAt: '2026-12-15T13:30:00.000Z',
    outcomes: [
        {
            key: 'lt:0.2%',
            label: null,
            bounds: { lower: 0.1, upper: 0.2, unit: '%' },
            prob: 0.15,
        },
        {
            key: 'b:0.2%-0.3%',
            label: null,
            bounds: { lower: 0.2, upper: 0.3, unit: '%' },
            prob: 0.6,
        },
        {
            key: 'gt:0.3%',
            label: null,
            bounds: { lower: 0.3, upper: 0.4, unit: '%' },
            prob: 0.25,
        },
    ],
    sourceRef: 'KXCPI-26NOV',
});

export const BREAKEVEN = fredScalar('T10YIE', 2.31, 'bond_implied', 55);
export const CURVE_SPREAD = fredScalar('T10Y2Y', 0.52, 'bond_implied', 90);

export const CFTC_SP500 = expectation({
    family: 'positioning',
    subject: 'cftc:13874A',
    source: 'cftc',
    sourceKind: 'cftc',
    scalar: { value: -12_345, unit: 'contracts', pctile1y: 10 },
    primary: false,
    asOf: '2026-12-08T00:00:00.000Z',
    sourceRef: '13874A',
});

const latest = (items: MarketExpectation[]): LatestInput => ({
    asOf: FIXTURE_AS_OF,
    items,
});

/** 금리·물가 발표·채권·포지션이 모두 있는 입력. */
export function fullInput(
    overrides: Partial<ExpectationsDisplayInput> = {}
): ExpectationsDisplayInput {
    return {
        now: FIXTURE_NOW,
        latest: {
            policy_rate: latest([
                fredScalar(
                    'DFEDTARL',
                    3.5,
                    'policy_rate',
                    undefined,
                    FRED_AFTER_DECISION
                ),
                fredScalar(
                    'DFEDTARU',
                    3.75,
                    'policy_rate',
                    undefined,
                    FRED_AFTER_DECISION
                ),
                fredScalar(
                    'EFFR',
                    3.64,
                    'policy_rate',
                    undefined,
                    FRED_AFTER_DECISION
                ),
                FOMC_PREDICTION,
            ]),
            macro_print: latest([CPI_PREDICTION]),
            bond_implied: latest([BREAKEVEN, CURVE_SPREAD]),
            positioning: latest([CFTC_SP500]),
        },
        zqRaw: FIXTURE_ZQ,
        weekAgo: {},
        weekAgoFedPath: null,
        outcomes: [],
        ...overrides,
    };
}
