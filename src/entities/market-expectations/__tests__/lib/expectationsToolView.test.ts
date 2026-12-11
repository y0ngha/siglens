const gate = vi.hoisted(() => ({ on: true }));
vi.mock('@/shared/config/marketExpectations', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/config/marketExpectations')
    >()),
    get CRYPTO_DERIVS_ENABLED() {
        return gate.on;
    },
}));

import { describe, expect, it, vi } from 'vitest';
import {
    BREAKEVEN,
    CFTC_SP500,
    CPI_PREDICTION,
    CURVE_SPREAD,
    expectation,
    FIXTURE_AS_OF,
    fullInput,
    FOMC_PREDICTION,
} from '@/entities/market-expectations/__tests__/fixtures/displayFixtures';
import {
    consensusFor,
    type CalendarEstimateRow,
} from '@/entities/market-expectations/lib/consensus';
import type { WeekAgoInput } from '@/entities/market-expectations/lib/displayModel';
import {
    buildOutlook,
    buildToolExpectationsView,
    isExpectationTopic,
} from '@/entities/market-expectations/lib/expectationsToolView';

const CPI_CALENDAR: CalendarEstimateRow = {
    dateEt: '2026-12-15 13:30:00',
    event: 'Inflation Rate MoM (Nov)',
    estimate: 0.3,
    unit: '%',
};

const THIN_EVENT = expectation({
    family: 'event_odds',
    subject: 'shutdown:2027-01-30',
    resolvesAt: '2027-01-30T05:00:00.000Z',
    quality: 'thin',
    question: 'Shutdown on January 30?',
    outcomes: [
        { key: 'Y', label: 'Yes', prob: 0.31 },
        { key: 'N', label: 'No', prob: 0.69 },
    ],
});

const WEEK_AGO_FOMC: WeekAgoInput = {
    source: 'kalshi',
    outcomes: [
        { key: 'H25', label: 'Hike 25bps', prob: 0.5 },
        { key: 'H0', label: 'Hold', prob: 0.5 },
    ],
    scalar: null,
};

describe('isExpectationTopic', () => {
    it('일곱 주제만 통과한다', () => {
        for (const topic of [
            'rates',
            'macro',
            'prices',
            'events',
            'bonds',
            'positioning',
            'crypto',
        ])
            expect(isExpectationTopic(topic)).toBe(true);
        for (const bad of ['weather', '', undefined, 3, 'Rates'])
            expect(isExpectationTopic(bad)).toBe(false);
    });
});

describe('buildToolExpectationsView', () => {
    it('금리 선물 행이 먼저 오고 선물만 반영 판정을 갖는다', () => {
        const view = buildToolExpectationsView(fullInput(), {
            topic: 'rates',
        });

        const [futures, prediction] = view.items;
        expect(futures).toMatchObject({
            subject: 'fomc:2027-01-27',
            source: 'zq',
            sourceKind: 'futures',
            resolvesAt: '2027-01-27',
            reflection: 'largely',
        });
        expect(prediction).toMatchObject({
            source: 'kalshi',
            sourceKind: 'prediction_market',
            reflection: null,
            resolvesAt: '2027-01-27T19:00:00.000Z',
        });
        expect(view.missing).toEqual([]);
        expect(view.asOf).toBe(FIXTURE_AS_OF);
    });

    it('두 번째 이후 회의의 금리 선물 행도 회의 날짜를 대상 이름과 결정일로 쓴다', () => {
        const view = buildToolExpectationsView(fullInput(), {
            topic: 'rates',
            subject: 'fomc:2027-03-17',
        });

        const futures = view.items.find(item => item.source === 'zq');
        expect(futures).toMatchObject({
            subject: 'fomc:2027-03-17',
            resolvesAt: '2027-03-17',
        });
        expect(futures?.subject).not.toBe('fomc:');
    });

    it('결과 확률은 5%p 단위 퍼센트이고 이름은 인상·동결·인하 폭이다', () => {
        const view = buildToolExpectationsView(fullInput(), {
            topic: 'rates',
        });

        const prediction = view.items.find(item => item.source === 'kalshi');
        expect(prediction?.outcomes).toEqual([
            { label: '동결 (hold)', prob: 35 },
            { label: '25bp 인상 (hike 25bp)', prob: 65 },
        ]);
        for (const item of view.items)
            for (const outcome of item.outcomes ?? [])
                expect(outcome.prob % 5).toBe(0);
    });

    it('1주 전은 같은 이름의 결과별 확률이고 기록이 없으면 null이다', () => {
        const withWeekAgo = buildToolExpectationsView(
            fullInput({ weekAgo: { 'fomc:2027-01-27': [WEEK_AGO_FOMC] } }),
            { topic: 'rates' }
        );
        const without = buildToolExpectationsView(fullInput(), {
            topic: 'rates',
        });

        expect(
            withWeekAgo.items.find(item => item.source === 'kalshi')?.weekAgo
        ).toEqual([
            { label: '동결 (hold)', prob: 50 },
            { label: '25bp 인상 (hike 25bp)', prob: 50 },
        ]);
        expect(
            without.items.find(item => item.source === 'kalshi')?.weekAgo
        ).toBeNull();
    });

    it('값형은 value(값·단위·백분위)와 1주 전 값을 싣고 outcomes는 싣지 않는다', () => {
        const view = buildToolExpectationsView(
            fullInput({
                weekAgo: {
                    'fred:T10YIE': [
                        {
                            source: 'fred',
                            outcomes: null,
                            scalar: { value: 2.2, unit: 'percent' },
                        },
                    ],
                },
            }),
            { topic: 'bonds' }
        );

        const breakeven = view.items.find(
            item => item.subject === 'fred:T10YIE'
        );
        expect(breakeven).toMatchObject({
            sourceKind: 'bond_market',
            label: '10-year breakeven inflation',
            value: { value: 2.31, unit: 'percent', pctile1y: 55 },
            weekAgo: 2.2,
            reflection: null,
        });
        expect(breakeven).not.toHaveProperty('outcomes');
        expect(view.items.map(item => item.subject)).toEqual([
            BREAKEVEN.subject,
            CURVE_SPREAD.subject,
        ]);
    });

    it('거래가 적은 행은 빼고, 대상을 이름으로 물으면 quality thin으로 돌려준다', () => {
        const input = fullInput();
        const withThin = {
            ...input,
            latest: {
                ...input.latest,
                event_odds: { asOf: FIXTURE_AS_OF, items: [THIN_EVENT] },
            },
        };

        const hidden = buildToolExpectationsView(withThin, {
            topic: 'events',
        });
        const asked = buildToolExpectationsView(withThin, {
            topic: 'events',
            subject: 'shutdown',
        });

        expect(hidden.items).toEqual([]);
        expect(hidden.missing).toEqual(['events']);
        expect(asked.items).toHaveLength(1);
        expect(asked.items[0]).toMatchObject({
            quality: 'thin',
            question: 'Shutdown on January 30?',
        });
    });

    it('대상은 접두사·접미(FRED 시리즈)·정확히 같은 이름으로 거르고 대소문자를 가리지 않는다', () => {
        const input = fullInput();

        const fomc = buildToolExpectationsView(input, {
            topic: 'rates',
            subject: 'FOMC',
        });
        const series = buildToolExpectationsView(input, {
            topic: 'bonds',
            subject: 't10y2y',
        });

        expect(fomc.items.length).toBeGreaterThan(0);
        expect(fomc.items.every(item => item.subject.startsWith('fomc:'))).toBe(
            true
        );
        expect(series.items.map(item => item.subject)).toEqual(['fred:T10Y2Y']);
    });

    it('데이터가 없는 대상은 missing에 주제와 대상 이름으로 남는다', () => {
        const view = buildToolExpectationsView(fullInput(), {
            topic: 'rates',
            subject: 'boj',
        });

        expect(view.items).toEqual([]);
        expect(view.asOf).toBeNull();
        expect(view.missing).toEqual(['rates:boj']);
    });

    it('금리 선물 원본이 없으면 missing에 알리고 예측시장 행은 그대로 낸다', () => {
        const view = buildToolExpectationsView(fullInput({ zqRaw: null }), {
            topic: 'rates',
        });

        expect(view.missing).toEqual(['fed_funds_futures']);
        expect(view.items.map(item => item.sourceKind)).toEqual([
            'prediction_market',
        ]);
    });

    it('코인 주제는 코인 파생 항목을 읽고 알려진 이름이 없으면 접두사로 이름을 붙인다', () => {
        const input = fullInput();
        const view = buildToolExpectationsView(
            {
                ...input,
                latest: {
                    crypto_derivs: {
                        asOf: FIXTURE_AS_OF,
                        items: [
                            expectation({
                                family: 'crypto_derivs',
                                subject: 'dvol:BTC',
                                source: 'deribit',
                                sourceKind: 'derivatives',
                                scalar: {
                                    value: 46.2,
                                    unit: 'percent',
                                    pctile1y: 35,
                                },
                                primary: false,
                            }),
                            expectation({
                                family: 'crypto_derivs',
                                subject: 'funding:ETH',
                                source: 'binance',
                                sourceKind: 'derivatives',
                                scalar: {
                                    value: 0.01,
                                    unit: 'percent_per_8h',
                                },
                                primary: false,
                            }),
                        ],
                    },
                },
            },
            { topic: 'crypto' }
        );

        expect(view.items.map(item => item.label)).toEqual([
            'BTC implied volatility index (Deribit DVOL, percent)',
            'ETH perpetual futures funding rate (percent per 8 hours)',
        ]);
        expect(view.items[1]?.value).toEqual({
            value: 0.01,
            unit: 'percent_per_8h',
            pctile1y: null,
        });
    });

    it('포지션 행은 CFTC 계약 이름으로 부른다', () => {
        const view = buildToolExpectationsView(fullInput(), {
            topic: 'positioning',
        });

        expect(view.items).toHaveLength(1);
        expect(view.items[0]).toMatchObject({
            subject: CFTC_SP500.subject,
            sourceKind: 'cftc',
            value: { value: -12_345, unit: 'contracts', pctile1y: 10 },
        });
    });

    it('지표 행은 캘린더 예상치와 같은 단위일 때만 컨센서스 비교를 싣는다', () => {
        const aligned = buildToolExpectationsView(
            fullInput(),
            { topic: 'macro' },
            [CPI_CALENDAR]
        );
        const otherUnit = buildToolExpectationsView(
            fullInput(),
            { topic: 'macro' },
            [{ ...CPI_CALENDAR, unit: 'K' }]
        );
        const noCalendar = buildToolExpectationsView(fullInput(), {
            topic: 'macro',
        });

        expect(aligned.items[0]?.consensus).toEqual({
            estimate: 0.3,
            unit: '%',
            marketVsConsensus: 'in_line',
        });
        expect(otherUnit.items[0]?.consensus).toBeNull();
        expect(noCalendar.items[0]?.consensus).toBeNull();
    });
});

const bucket = (lower: number | null, upper: number | null, prob: number) => ({
    key: `${lower}-${upper}`,
    label: null,
    bounds: { lower, upper, unit: '%' },
    prob,
});

/** 폭 0.1이 고른 닫힌 구간만 있는 CPI 분포(중심 0.25). */
const UNIFORM_CPI = {
    ...CPI_PREDICTION,
    outcomes: [
        bucket(0.1, 0.2, 0.2),
        bucket(0.2, 0.3, 0.6),
        bucket(0.3, 0.4, 0.2),
    ],
};

describe('consensusFor', () => {
    it('시장 중심이 예상치 허용 오차 안이면 in_line, 위·아래는 above·below', () => {
        // CPI 분포의 확률 가중 중심은 0.255, 가장 좁은 구간 폭 0.1의 절반이 허용 오차다.
        const at = (estimate: number) =>
            consensusFor(UNIFORM_CPI, [{ ...CPI_CALENDAR, estimate }])
                ?.marketVsConsensus;

        expect(at(0.25)).toBe('in_line');
        expect(at(0.1)).toBe('above');
        expect(at(0.4)).toBe('below');
    });

    it('폭이 고른 닫힌 구간 분포는 값을 돌려준다', () => {
        expect(
            consensusFor(UNIFORM_CPI, [{ ...CPI_CALENDAR, estimate: 0.25 }])
        ).toEqual({
            estimate: 0.25,
            unit: '%',
            marketVsConsensus: 'in_line',
        });
    });

    it('열린 끝 구간에 확률이 10%를 넘게 몰려 있으면 null이다', () => {
        // 닫힌 구간 폭은 고르지만 양 끝 열린 구간이 40%라 중심이 끌려간다.
        const heavyTail = {
            ...CPI_PREDICTION,
            outcomes: [
                bucket(null, 0.2, 0.15),
                bucket(0.2, 0.3, 0.6),
                bucket(0.3, null, 0.25),
            ],
        };
        expect(consensusFor(heavyTail, [CPI_CALENDAR])).toBeNull();
        const light = {
            ...CPI_PREDICTION,
            outcomes: [
                bucket(null, 0.1, 0.05),
                bucket(0.1, 0.2, 0.2),
                bucket(0.2, 0.3, 0.6),
                bucket(0.3, 0.4, 0.15),
            ],
        };
        expect(consensusFor(light, [CPI_CALENDAR])).not.toBeNull();
    });

    it('구간 폭이 1.5배를 넘게 다르면 null이다', () => {
        const uneven = {
            ...CPI_PREDICTION,
            outcomes: [
                bucket(0.1, 0.2, 0.3),
                bucket(0.2, 0.4, 0.4),
                bucket(0.4, 0.5, 0.3),
            ],
        };
        expect(consensusFor(uneven, [CPI_CALENDAR])).toBeNull();
    });

    it('해결 시각이 없거나, 경계를 모르는 결과가 있거나, 이름이 맞지 않으면 null이다', () => {
        expect(
            consensusFor({ ...CPI_PREDICTION, resolvesAt: null }, [
                CPI_CALENDAR,
            ])
        ).toBeNull();
        expect(
            consensusFor(
                {
                    ...CPI_PREDICTION,
                    outcomes: [{ key: 'a', label: 'Up', prob: 1 }],
                },
                [CPI_CALENDAR]
            )
        ).toBeNull();
        expect(
            consensusFor(CPI_PREDICTION, [
                { ...CPI_CALENDAR, event: 'Core Inflation Rate MoM (Nov)' },
            ])
        ).toBeNull();
        expect(
            consensusFor(CPI_PREDICTION, [{ ...CPI_CALENDAR, estimate: null }])
        ).toBeNull();
    });
});

describe('buildOutlook', () => {
    it('가장 가까운 큰 일정의 가장 높은 결과를 돌려준다', () => {
        const outlook = buildOutlook(fullInput());

        // CPI(2026-12-15)가 FOMC(2027-01-27)보다 가깝다.
        expect(outlook).toMatchObject({
            event: 'US CPI month-over-month for 2026-11',
            topOutcome: '0.2-0.3%',
            prob: 60,
            sourceKind: 'prediction_market',
            asOf: FIXTURE_AS_OF,
        });
    });

    it('지표가 없으면 금리 결정이 되고 같은 날짜에서는 선물이 예측시장보다 앞선다', () => {
        const input = fullInput();
        const outlook = buildOutlook({
            ...input,
            latest: { policy_rate: input.latest.policy_rate },
        });

        expect(outlook).toMatchObject({
            event: 'FOMC rate decision on 2027-01-27',
            topOutcome: '25bp 인상 (hike 25bp)',
            prob: 75,
            sourceKind: 'futures',
        });
    });

    it('결정일 14:00 ET 직전에는 그 회의가 다음 일정이고 직후에는 다음 회의가 된다', () => {
        const input = fullInput();
        const nextMeeting = expectation({
            outcomes: [
                { key: 'H0', label: 'Hold', prob: 0.9 },
                { key: 'C25', label: 'Cut 25bps', prob: 0.1 },
            ],
            subject: 'fomc:2027-03-17',
            resolvesAt: '2027-03-17T18:00:00.000Z',
        });
        const base = {
            ...input,
            zqRaw: null,
            latest: {
                policy_rate: {
                    asOf: FIXTURE_AS_OF,
                    items: [FOMC_PREDICTION, nextMeeting],
                },
            },
        };
        // 2027-01-27 14:00 EST = 19:00Z.
        const before = buildOutlook({
            ...base,
            now: new Date('2027-01-27T18:59:00.000Z'),
        });
        const after = buildOutlook({
            ...base,
            now: new Date('2027-01-27T19:01:00.000Z'),
        });

        expect(before?.event).toBe('FOMC rate decision on 2027-01-27');
        expect(after?.event).toBe('FOMC rate decision on 2027-03-17');
        expect(after?.topOutcome).toBe('동결 (hold)');
    });

    it('거래가 적은 행만 있거나 비어 있으면 null이다', () => {
        const input = fullInput();
        const thin = {
            ...input,
            latest: {
                policy_rate: {
                    asOf: FIXTURE_AS_OF,
                    items: [{ ...FOMC_PREDICTION, quality: 'thin' as const }],
                },
            },
            zqRaw: null,
        };

        expect(buildOutlook(thin)).toBeNull();
        expect(buildOutlook({ ...input, latest: {}, zqRaw: null })).toBeNull();
    });
});

describe('새 대상의 도구 값', () => {
    const BOK = expectation({
        subject: 'bok:2027-01-13',
        market: 'kr',
        resolvesAt: '2027-01-14T00:59:00Z',
        question: 'Bank of Korea rate decision in January',
        outcomes: [
            { key: 'HOLD', label: 'Maintain current rate', prob: 0.82 },
            { key: 'H25', label: 'Hike 1-25bps', prob: 0.14 },
            { key: 'C25', label: 'Cut 1-25bps', prob: 0.04 },
        ],
    });
    const ECB_SOON = expectation({
        subject: 'ecb:2026-12-11',
        market: 'global',
        resolvesAt: '2026-12-11T13:14:00Z',
        outcomes: [
            { key: 'HOLD', label: 'Maintain current rate', prob: 0.1 },
            { key: 'H25', label: 'Hike 1-25bps', prob: 0.9 },
        ],
    });
    const FED_CUTS = expectation({
        source: 'polymarket',
        subject: 'fed-cuts:2026',
        resolvesAt: '2026-12-31T23:59:00Z',
        question: 'How many Fed rate cuts in 2026?',
        outcomes: [
            { key: '1', label: '0 (0 bps)', prob: 0.99 },
            { key: '2', label: '12+ (300+ bps)', prob: 0.01 },
        ],
    });
    const SHUTDOWN = expectation({
        family: 'event_odds',
        subject: 'event-shutdown:2026-12-12',
        resolvesAt: '2026-12-12T15:00:00.000Z',
        question: 'Government shutdown on Dec 12, 2026?',
        outcomes: [
            { key: 'yes', label: 'Yes', prob: 0.1 },
            { key: 'no', label: 'No', prob: 0.9 },
        ],
    });

    function inputWith(rate: ReturnType<typeof expectation>[]) {
        const base = fullInput();
        return {
            ...base,
            latest: {
                ...base.latest,
                policy_rate: {
                    asOf: FIXTURE_AS_OF,
                    items: [...(base.latest.policy_rate?.items ?? []), ...rate],
                },
                event_odds: { asOf: FIXTURE_AS_OF, items: [SHUTDOWN] },
            },
        };
    }

    it('중앙은행과 연간 인하 횟수 줄에 영어 이름과 한국어 뜻을 붙이고 예측시장 전망이라고 밝힌다', () => {
        const view = buildToolExpectationsView(inputWith([BOK, FED_CUTS]), {
            topic: 'rates',
        });

        const bok = view.items.find(item => item.subject === 'bok:2027-01-13');
        expect(bok).toMatchObject({
            label: 'Bank of Korea rate decision on 2027-01-13',
            sourceKind: 'prediction_market',
            reflection: null,
        });
        expect(bok?.meaning).toContain('한국은행');
        expect(bok?.meaning).toContain('가격에 반영된 값이 아님');
        // 인하에서 인상 순이다(연준 줄과 같은 읽기).
        expect(bok?.outcomes?.map(outcome => outcome.label)).toEqual([
            '25bp 인하 (cut 25bp)',
            '동결 (hold)',
            '25bp 인상 (hike 25bp)',
        ]);
        const cuts = view.items.find(item => item.subject === 'fed-cuts:2026');
        expect(cuts?.label).toBe('Number of Fed rate cuts in 2026');
        expect(cuts?.outcomes?.map(outcome => outcome.label)).toEqual([
            '0번 (0 cuts)',
        ]);
    });

    it('사건 주제는 예/아니요 결과와 원래 질문을 싣는다', () => {
        const view = buildToolExpectationsView(inputWith([]), {
            topic: 'events',
        });

        expect(view.items).toHaveLength(1);
        expect(view.items[0]).toMatchObject({
            subject: 'event-shutdown:2026-12-12',
            label: 'US federal government shutdown (2026-12-12)',
            question: 'Government shutdown on Dec 12, 2026?',
            resolvesAt: '2026-12-12T15:00:00.000Z',
        });
        expect(view.items[0]?.meaning).toContain('셧다운');
        expect(view.items[0]?.outcomes).toEqual([
            { label: '예 (yes)', prob: 10 },
            { label: '아니요 (no)', prob: 90 },
        ]);
    });

    it('금리 요약("다음 FOMC")은 다른 나라 중앙은행 회의를 세지 않는다', () => {
        const view = buildToolExpectationsView(inputWith([ECB_SOON]), {
            topic: 'rates',
        });

        expect(view.summary).toMatch(/^다음 FOMC\(1월 27일\)/);
    });

    it('다음 큰 일정(outlook)은 더 가까운 다른 나라 중앙은행이나 연간 인하 횟수가 아니라 연준 결정과 지표만 센다', () => {
        const input = inputWith([ECB_SOON, FED_CUTS]);

        const outlook = buildOutlook({
            ...input,
            latest: { policy_rate: input.latest.policy_rate },
        });

        expect(outlook).toMatchObject({
            event: 'FOMC rate decision on 2027-01-27',
        });
    });
});
