import {
    BREAKEVEN,
    CFTC_SP500,
    CPI_PREDICTION,
    CURVE_SPREAD,
    expectation,
    FIXTURE_AS_OF,
    FIXTURE_ZQ,
    FOMC_PREDICTION,
    FRED_AFTER_DECISION,
    fredScalar,
} from '@/entities/market-expectations/__tests__/fixtures/displayFixtures';
import type {
    LatestInput,
    WeekAgoInput,
} from '@/entities/market-expectations/lib/displayModel';
import type { MarketExpectation } from '@/entities/market-expectations/model';
import {
    fakes,
    world,
} from '@/features/agent-tools/server/__tests__/golden/boundary';
import {
    CLOCKS,
    type GoldenCase,
} from '@/features/agent-tools/server/__tests__/golden/goldenCase';

/**
 * `get_market_expectations`와 시장·경제 도구의 `outlook` — 저장소 포트(`liveExpectationsSource`)만 가짜이고 행 조립·확률 묶기·
 * 반영 판정·예상치 비교는 실제 코드가 돈다. 값은 E3 화면 테스트와 같은 픽스처라 화면이 보이는 숫자와 도구가 돌려주는 숫자가
 * 같은 입력에서 나온다.
 */
const latest = (items: MarketExpectation[]): LatestInput => ({
    asOf: FIXTURE_AS_OF,
    items,
});

const POLICY_ITEMS = [
    fredScalar('DFEDTARL', 3.5, 'policy_rate', undefined, FRED_AFTER_DECISION),
    fredScalar('DFEDTARU', 3.75, 'policy_rate', undefined, FRED_AFTER_DECISION),
    fredScalar('EFFR', 3.64, 'policy_rate', undefined, FRED_AFTER_DECISION),
    FOMC_PREDICTION,
];

/** 금리·지표·채권·포지션이 모두 있는 저장소. */
function fillStore(): void {
    world.expectations.latest = {
        policy_rate: latest(POLICY_ITEMS),
        macro_print: latest([CPI_PREDICTION]),
        bond_implied: latest([BREAKEVEN, CURVE_SPREAD]),
        positioning: latest([CFTC_SP500]),
    };
    world.expectations.zqRaw = FIXTURE_ZQ;
}

const weekAgoScalar = (
    source: WeekAgoInput['source'],
    value: number
): readonly WeekAgoInput[] => [
    { source, outcomes: null, scalar: { value, unit: 'percent' } },
];

/**
 * 1주 전 값: 같은 확률 분포가 5%p쯤 달랐고, 손익분기 물가는 2.25였다. 금리 선물 경로의 1주 전은 1주 전 월물 가격과 FRED 값에서
 * 다시 계산되므로 월물 가격(지금보다 0.05 높음 = 인상 기대가 더 약했다)과 목표 범위도 둔다.
 */
const WEEK_AGO: Record<string, readonly WeekAgoInput[]> = {
    ...Object.fromEntries(
        FIXTURE_ZQ.contracts.map(contract => [
            `zq:${contract.month}`,
            weekAgoScalar('zq', contract.price + 0.05),
        ])
    ),
    'fred:DFEDTARL': weekAgoScalar('fred', 3.5),
    'fred:DFEDTARU': weekAgoScalar('fred', 3.75),
    'fred:EFFR': weekAgoScalar('fred', 3.64),
    'fomc:2027-01-27': [
        {
            source: 'kalshi',
            outcomes: [
                { key: 'H25', label: 'Hike 25bps', prob: 0.58 },
                { key: 'H0', label: 'Hold', prob: 0.4 },
                { key: 'C25', label: 'Cut 25bps', prob: 0.02 },
            ],
            scalar: null,
        },
    ],
    'fred:T10YIE': [
        {
            source: 'fred',
            outcomes: null,
            scalar: { value: 2.25, unit: 'percent' },
        },
    ],
};

const LIGHT_EVENT = expectation({
    family: 'event_odds',
    subject: 'shutdown:2027-01-30',
    resolvesAt: '2027-01-30T05:00:00.000Z',
    quality: 'thin',
    question: 'Will the federal government shut down on January 30?',
    outcomes: [
        { key: 'Y', label: 'Yes', prob: 0.31 },
        { key: 'N', label: 'No', prob: 0.69 },
    ],
    sourceRef: 'KXSHUTDOWN-27JAN30',
});

const DEEP_EVENT = expectation({
    family: 'event_odds',
    subject: 'tariff:2027-03-01',
    source: 'polymarket',
    resolvesAt: '2027-03-01T05:00:00.000Z',
    question: 'Will new tariffs take effect by March 1?',
    outcomes: [
        { key: 'Y', label: 'Yes', prob: 0.42 },
        { key: 'N', label: 'No', prob: 0.58 },
    ],
    sourceRef: 'tariffs-march',
});

const BTC_VOL = expectation({
    family: 'crypto_derivs',
    subject: 'dvol:BTC',
    market: 'crypto',
    source: 'deribit',
    sourceKind: 'derivatives',
    scalar: { value: 46.2, unit: 'percent', pctile1y: 35 },
    primary: false,
    sourceRef: 'BTC',
});

const BTC_FUNDING = expectation({
    family: 'crypto_derivs',
    subject: 'funding:BTC',
    market: 'crypto',
    source: 'binance',
    sourceKind: 'derivatives',
    scalar: { value: 0.012, unit: 'percent_per_8h', pctile1y: 70 },
    primary: false,
    sourceRef: 'BTCUSDT',
});

export const marketExpectationsCases: GoldenCase[] = [
    {
        tool: 'get_market_expectations',
        name: 'rates-futures-and-prediction-with-week-ago',
        now: CLOCKS.expectations,
        args: { topic: 'rates' },
        arrange: () => {
            fillStore();
            world.expectations.weekAgo = WEEK_AGO;
        },
    },
    {
        tool: 'get_market_expectations',
        name: 'macro-cpi-against-calendar-consensus',
        now: CLOCKS.expectations,
        args: { topic: 'macro', subject: 'cpi' },
        arrange: () => {
            fillStore();
            fakes.getEconomicCalendarRange.mockResolvedValue([
                {
                    date: '2026-12-15 13:30:00',
                    event: 'Inflation Rate MoM (Nov)',
                    impact: 'High',
                    actual: null,
                    estimate: 0.1,
                    previous: 0.2,
                    unit: '%',
                },
            ]);
        },
    },
    {
        tool: 'get_market_expectations',
        name: 'events-thin-left-out-unless-asked',
        now: CLOCKS.expectations,
        args: { topic: 'events' },
        arrange: () => {
            fillStore();
            world.expectations.latest.event_odds = latest([
                LIGHT_EVENT,
                DEEP_EVENT,
            ]);
        },
    },
    {
        tool: 'get_market_expectations',
        name: 'events-thin-returned-when-subject-asks',
        now: CLOCKS.expectations,
        args: { topic: 'events', subject: 'shutdown' },
        arrange: () => {
            fillStore();
            world.expectations.latest.event_odds = latest([
                LIGHT_EVENT,
                DEEP_EVENT,
            ]);
        },
    },
    {
        tool: 'get_market_expectations',
        name: 'bonds-breakeven-and-curve-with-week-ago',
        now: CLOCKS.expectations,
        args: { topic: 'bonds' },
        arrange: () => {
            fillStore();
            world.expectations.weekAgo = WEEK_AGO;
        },
    },
    {
        tool: 'get_market_expectations',
        name: 'crypto-implied-volatility-and-funding',
        now: CLOCKS.crypto,
        args: { topic: 'crypto' },
        arrange: () => {
            world.expectations.latest.crypto_derivs = latest([
                BTC_VOL,
                BTC_FUNDING,
            ]);
        },
    },
    {
        tool: 'get_market_expectations',
        name: 'rates-futures-missing-prediction-only',
        now: CLOCKS.expectations,
        args: { topic: 'rates' },
        arrange: () => {
            fillStore();
            world.expectations.zqRaw = null;
        },
    },
    {
        tool: 'get_market_expectations',
        name: 'subject-without-data-lands-in-missing',
        now: CLOCKS.expectations,
        args: { topic: 'rates', subject: 'boj' },
        arrange: fillStore,
    },
    {
        tool: 'get_market_expectations',
        name: 'empty-store-says-unavailable',
        now: CLOCKS.expectations,
        args: { topic: 'macro' },
    },
    {
        tool: 'get_market_expectations',
        name: 'every-family-read-failed',
        now: CLOCKS.expectations,
        args: { topic: 'rates' },
        arrange: () => {
            fillStore();
            for (const family of [
                'policy_rate',
                'macro_print',
                'price_range',
                'event_odds',
                'bond_implied',
                'positioning',
                'crypto_derivs',
            ] as const)
                world.expectations.failingFamilies.add(family);
        },
    },
    {
        tool: 'get_market_expectations',
        name: 'invalid-args-unknown-topic',
        now: CLOCKS.expectations,
        args: { topic: 'weather' },
    },
];

/** 시장 요약·경제 도구 결과의 `outlook`을 채우는 저장소(다음 큰 일정 = 2027-01-27 FOMC). */
export const outlookArrange = fillStore;
