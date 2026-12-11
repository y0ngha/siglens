import { describe, expect, it } from 'vitest';
import {
    buildExpectationsDisplay,
    fedInputsFromLatest,
    INDEXABLE_MAX_AGE_HOURS,
    parseMeaning,
    weekAgoSubjects,
} from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import type { ExpectationRowModel } from '@/entities/market-expectations/lib/displayModel';
import {
    BREAKEVEN,
    CFTC_SP500,
    CPI_PREDICTION,
    expectation,
    FIXTURE_AS_OF,
    FIXTURE_NOW,
    FOMC_PREDICTION,
    fredScalar,
    fullInput,
} from '../fixtures/displayFixtures';

function rowsOf(
    display: ReturnType<typeof buildExpectationsDisplay>,
    section: string
): readonly ExpectationRowModel[] {
    return display.sections.find(entry => entry.id === section)?.rows ?? [];
}

describe('buildExpectationsDisplay', () => {
    describe('금리 구역', () => {
        it('결정 직후 이틀간(FRED 목표 범위가 낡음)은 선물 행을 숨기고 예측시장 행만 보인다', () => {
            const base = fullInput();
            const stale = fullInput({
                latest: {
                    ...base.latest,
                    policy_rate: {
                        asOf: FIXTURE_AS_OF,
                        items: [
                            fredScalar('DFEDTARL', 3.5),
                            fredScalar('DFEDTARU', 3.75),
                            fredScalar('EFFR', 3.64),
                            FOMC_PREDICTION,
                        ],
                    },
                },
            });

            const display = buildExpectationsDisplay(stale);
            const rows = rowsOf(display, 'rates');

            expect(rows.map(row => [row.id, row.sourceKind])).toEqual([
                ['kalshi:fomc:2027-01-27', 'prediction_market'],
            ]);
            expect(rows[0]?.reflection).toBeNull();
            expect(
                display.sections.find(entry => entry.id === 'rates')
                    ?.currentTarget
            ).toBeNull();
        });

        it('동결 결정 직후에도(목표 범위가 그대로여도) 관측일이 결정일이면 같은 이유로 숨기고 예측시장 행만 보인다', () => {
            const base = fullInput();
            const heldDecisionDay = (id: string, value: number) => ({
                ...fredScalar(id, value),
                asOf: '2026-12-09T00:00:00.000Z',
            });
            const display = buildExpectationsDisplay(
                fullInput({
                    latest: {
                        ...base.latest,
                        policy_rate: {
                            asOf: FIXTURE_AS_OF,
                            items: [
                                heldDecisionDay('DFEDTARL', 3.5),
                                heldDecisionDay('DFEDTARU', 3.75),
                                heldDecisionDay('EFFR', 3.64),
                                FOMC_PREDICTION,
                            ],
                        },
                    },
                })
            );

            expect(rowsOf(display, 'rates').map(row => row.sourceKind)).toEqual(
                ['prediction_market']
            );
        });

        it('가까운 회의부터 선물 행과 예측시장 행을 이어 붙이고 이후 회의는 누적 범위로 읽는다', () => {
            const rows = rowsOf(buildExpectationsDisplay(fullInput()), 'rates');

            expect(rows.map(row => [row.id, row.meaning.kind])).toEqual([
                ['zq:2027-01-27', 'fomc'],
                ['kalshi:fomc:2027-01-27', 'fomc'],
                ['zq:2027-03-17', 'fomcAfter'],
                ['zq:2027-04-28', 'fomcAfter'],
            ]);
            expect(rows[2]?.value).toMatchObject({
                kind: 'outcomes',
                bars: [
                    { label: { kind: 'target', lower: 3.5, upper: 3.75 } },
                    { label: { kind: 'target', lower: 3.75, upper: 4 } },
                ],
            });
        });

        it('선물 행은 5%p 구간과 "반영" 판정을 갖고 예측시장 행은 판정이 없다', () => {
            const [futures, prediction] = rowsOf(
                buildExpectationsDisplay(fullInput()),
                'rates'
            );

            expect(futures).toMatchObject({
                sourceKind: 'futures',
                reflection: 'largely',
                value: {
                    bars: [
                        { label: { kind: 'fed', steps: 0 }, pct: 25 },
                        { label: { kind: 'fed', steps: 1 }, pct: 75 },
                    ],
                },
            });
            expect(prediction).toMatchObject({
                sourceKind: 'prediction_market',
                reflection: null,
                tip: 'prediction',
            });
        });

        it('예측시장 결과는 인하에서 인상 순으로 읽고 5% 미만 결과는 그리지 않는다', () => {
            const [, prediction] = rowsOf(
                buildExpectationsDisplay(fullInput()),
                'rates'
            );

            expect(prediction?.value).toMatchObject({
                bars: [
                    { id: 'H0', label: { kind: 'fed', steps: 0 }, pct: 35 },
                    { id: 'H25', label: { kind: 'fed', steps: 1 }, pct: 65 },
                ],
            });
        });

        it('현재 목표 범위를 구역에 싣는다', () => {
            const rates = buildExpectationsDisplay(fullInput()).sections[0];

            expect(rates?.currentTarget).toEqual({ lower: 3.5, upper: 3.75 });
        });

        it('1주 전 값은 같은 결과를 맞춰 싣고 1주 전에 없던 결과는 0%다', () => {
            const display = buildExpectationsDisplay(
                fullInput({
                    weekAgo: {
                        'fomc:2027-01-27': [
                            {
                                source: 'kalshi',
                                scalar: null,
                                outcomes: [
                                    { key: 'H25', label: null, prob: 0.5 },
                                ],
                            },
                        ],
                    },
                })
            );

            const prediction = rowsOf(display, 'rates')[1];
            expect(prediction?.value).toMatchObject({
                bars: [
                    { id: 'H0', weekAgoPct: 0 },
                    { id: 'H25', weekAgoPct: 50 },
                ],
            });
        });

        it('1주 전 금리 경로는 목표 상단으로 맞춘다', () => {
            const display = buildExpectationsDisplay(
                fullInput({
                    weekAgoFedPath: {
                        currentTarget: { lower: 3.5, upper: 3.75 },
                        meetings: [
                            {
                                meeting: '2027-01-27',
                                hasProjections: false,
                                expectedRate: 3.7,
                                outcomes: [
                                    {
                                        steps: 0,
                                        lower: 3.5,
                                        upper: 3.75,
                                        prob: 0.9,
                                    },
                                    {
                                        steps: 1,
                                        lower: 3.75,
                                        upper: 4,
                                        prob: 0.1,
                                    },
                                ],
                            },
                        ],
                    },
                })
            );

            expect(rowsOf(display, 'rates')[0]?.value).toMatchObject({
                bars: [{ weekAgoPct: 90 }, { weekAgoPct: 10 }],
            });
        });

        it('선물을 못 읽으면(월물 없음) 예측시장 행만 남는다', () => {
            const display = buildExpectationsDisplay(
                fullInput({ zqRaw: null })
            );

            expect(rowsOf(display, 'rates').map(row => row.id)).toEqual([
                'kalshi:fomc:2027-01-27',
            ]);
        });

        it('이미 지난 회의의 예측시장 항목은 싣지 않는다', () => {
            const past = expectation({
                ...FOMC_PREDICTION,
                subject: 'fomc:2026-12-09',
            });
            const display = buildExpectationsDisplay(
                fullInput({
                    zqRaw: null,
                    latest: {
                        policy_rate: { asOf: FIXTURE_AS_OF, items: [past] },
                    },
                })
            );

            expect(display.sections).toEqual([]);
        });
    });

    describe('정직함의 선', () => {
        it('표시 출처가 아닌 항목은 구역에 오르지 않는다', () => {
            // 종류(`prediction_market`)와 대표 여부는 통과하고 출처만 표시 대상이 아니다.
            const hidden = expectation({
                ...CPI_PREDICTION,
                source: 'okx',
            });
            const display = buildExpectationsDisplay(
                fullInput({
                    latest: {
                        macro_print: { asOf: FIXTURE_AS_OF, items: [hidden] },
                    },
                    zqRaw: null,
                })
            );

            expect(display.sections).toEqual([]);
        });

        it('같은 대상에서 대표가 아닌 예측시장 항목은 싣지 않는다', () => {
            const secondary = expectation({
                ...CPI_PREDICTION,
                source: 'polymarket',
                primary: false,
            });
            const display = buildExpectationsDisplay(
                fullInput({
                    latest: {
                        macro_print: {
                            asOf: FIXTURE_AS_OF,
                            items: [CPI_PREDICTION, secondary],
                        },
                    },
                    zqRaw: null,
                })
            );

            expect(rowsOf(display, 'macro').map(row => row.id)).toEqual([
                'kalshi:cpi:2026-11',
            ]);
        });

        it('"반영" 판정은 선물 행에만 있다', () => {
            const display = buildExpectationsDisplay(fullInput());

            const withReflection = display.sections
                .flatMap(section => section.rows)
                .filter(row => row.reflection !== null);
            expect(withReflection.length).toBeGreaterThan(0);
            expect(
                withReflection.every(row => row.sourceKind === 'futures')
            ).toBe(true);
        });

        it('이미 결과가 정해진 발표는 싣지 않는다', () => {
            const resolved = expectation({
                ...CPI_PREDICTION,
                resolvesAt: '2026-12-09T13:30:00.000Z',
            });
            const display = buildExpectationsDisplay(
                fullInput({
                    latest: {
                        macro_print: { asOf: FIXTURE_AS_OF, items: [resolved] },
                    },
                    zqRaw: null,
                })
            );

            expect(display.sections).toEqual([]);
        });
    });

    describe('얇은 시장', () => {
        const thin = expectation({ ...CPI_PREDICTION, quality: 'thin' });
        const input = fullInput({
            zqRaw: null,
            latest: { macro_print: { asOf: FIXTURE_AS_OF, items: [thin] } },
        });

        it('행은 남기되 thin으로 표시한다', () => {
            expect(
                rowsOf(buildExpectationsDisplay(input), 'macro')[0]?.thin
            ).toBe(true);
        });

        it('머리 카드에는 쓰지 않는다', () => {
            expect(buildExpectationsDisplay(input).headline).toEqual([]);
        });
    });

    describe('머리 카드와 제목', () => {
        it('가장 강한 믿음, 한 주 변화, 가장 가까운 큰 일정 세 장이다', () => {
            const { headline } = buildExpectationsDisplay(fullInput());

            expect(headline.map(card => card.id)).toEqual([
                'strongest',
                'biggestMove',
                'nearestEvent',
            ]);
        });

        it('가장 강한 믿음은 얇지 않은 줄 중 최상위 결과 확률이 가장 큰 것이고 선물이면 반영 판정을 싣는다', () => {
            const [strongest] = buildExpectationsDisplay(fullInput()).headline;

            expect(strongest).toMatchObject({
                id: 'strongest',
                value: {
                    kind: 'outcome',
                    sourceKind: 'futures',
                    meaning: { kind: 'fomc', date: '2027-01-27' },
                    label: { kind: 'fed', steps: 1, over: false },
                    pct: 75,
                    weekAgoPct: null,
                    date: '2027-01-27',
                },
            });
            expect(
                strongest?.value.kind === 'outcome' &&
                    strongest.value.reflection
            ).not.toBeNull();
        });

        it('최상위 결과가 99% 이상인 사실상 결론 난 줄은 머리 카드 후보에서 뺀다', () => {
            const settled = expectation({
                ...CPI_PREDICTION,
                outcomes: [
                    {
                        key: 'b:0.2%-0.3%',
                        label: null,
                        bounds: { lower: 0.2, upper: 0.3, unit: '%' },
                        prob: 0.995,
                    },
                    {
                        key: 'gt:0.3%',
                        label: null,
                        bounds: { lower: 0.3, upper: 0.4, unit: '%' },
                        prob: 0.005,
                    },
                ],
            });
            const base = fullInput();
            const { headline } = buildExpectationsDisplay(
                fullInput({
                    latest: {
                        ...base.latest,
                        macro_print: { asOf: FIXTURE_AS_OF, items: [settled] },
                    },
                })
            );

            const strongest = headline.find(card => card.id === 'strongest');
            expect(strongest?.value).toMatchObject({
                meaning: { kind: 'fomc', date: '2027-01-27' },
                pct: 75,
            });
            const nearest = headline.find(card => card.id === 'nearestEvent');
            expect(nearest?.value).toMatchObject({
                meaning: { kind: 'fomc' },
            });
        });

        it('최상위 결과가 정확히 99%면 결론 난 줄로 보고, 98.99%는 후보로 둔다', () => {
            const cpiWith = (top: number) =>
                expectation({
                    ...CPI_PREDICTION,
                    outcomes: [
                        {
                            key: 'b:0.2%-0.3%',
                            label: null,
                            bounds: { lower: 0.2, upper: 0.3, unit: '%' },
                            prob: top,
                        },
                        {
                            key: 'gt:0.3%',
                            label: null,
                            bounds: { lower: 0.3, upper: 0.4, unit: '%' },
                            prob: 1 - top,
                        },
                    ],
                });
            const nearestCpi = (top: number) => {
                const base = fullInput();
                return buildExpectationsDisplay(
                    fullInput({
                        latest: {
                            ...base.latest,
                            macro_print: {
                                asOf: FIXTURE_AS_OF,
                                items: [cpiWith(top)],
                            },
                        },
                    })
                ).headline.find(card => card.id === 'nearestEvent');
            };

            expect(nearestCpi(0.99)?.value).toMatchObject({
                meaning: { kind: 'fomc' },
            });
            expect(nearestCpi(0.97)?.value).toMatchObject({
                meaning: { kind: 'macro', series: 'cpi' },
            });
        });

        it('가장 가까운 큰 일정은 결과가 가장 먼저 정해지는 물가·고용·결정 줄이다', () => {
            const nearest = buildExpectationsDisplay(fullInput()).headline.find(
                card => card.id === 'nearestEvent'
            );

            expect(nearest).toMatchObject({
                value: {
                    kind: 'outcome',
                    sourceKind: 'prediction_market',
                    meaning: { kind: 'macro', series: 'cpi' },
                    pct: 60,
                    date: '2026-12-15',
                },
            });
        });

        it('1주 전 기록이 하나도 없으면 한 주 변화 카드는 이유만 보인다', () => {
            const move = buildExpectationsDisplay(fullInput()).headline.find(
                card => card.id === 'biggestMove'
            );

            expect(move?.value).toEqual({ kind: 'none', reason: 'noWeekAgo' });
        });

        it('1주 전 기록이 모두 같으면 바뀐 것이 없다고 한다', () => {
            const weekAgo = {
                'fomc:2027-01-27': [
                    {
                        source: 'kalshi' as const,
                        outcomes: FOMC_PREDICTION.outcomes,
                        scalar: null,
                    },
                ],
                'cpi:2026-11': [
                    {
                        source: 'kalshi' as const,
                        outcomes: CPI_PREDICTION.outcomes,
                        scalar: null,
                    },
                ],
            };
            const move = buildExpectationsDisplay(
                fullInput({ weekAgo, weekAgoFedPath: null })
            ).headline.find(card => card.id === 'biggestMove');

            expect(move?.value).toEqual({ kind: 'none', reason: 'noChange' });
        });

        it('한 주 변화 카드는 한 결과의 확률이 가장 크게 바뀐 줄을 1주 전 값과 함께 보인다', () => {
            const weekAgo = {
                'cpi:2026-11': [
                    {
                        source: 'kalshi' as const,
                        outcomes: [
                            { key: 'lt:0.2%', label: null, prob: 0.15 },
                            { key: 'b:0.2%-0.3%', label: null, prob: 0.25 },
                            { key: 'gt:0.3%', label: null, prob: 0.6 },
                        ],
                        scalar: null,
                    },
                ],
            };
            const move = buildExpectationsDisplay(
                fullInput({ weekAgo })
            ).headline.find(card => card.id === 'biggestMove');

            // 0.3% 초과 60% → 25%(-35), 0.2~0.3% 25% → 60%(+35). 변화폭이 같으면 먼저 정해지는 줄이 앞서고 줄 안에서는 앞 구간이다.
            expect(move).toMatchObject({
                value: {
                    kind: 'outcome',
                    meaning: { kind: 'macro', series: 'cpi' },
                    weekAgoPct: expect.any(Number),
                },
            });
            if (move?.value.kind !== 'outcome') throw new Error('no outcome');
            expect(
                Math.abs(move.value.pct - (move.value.weekAgoPct ?? 0))
            ).toBe(35);
        });

        it('얇은 시장 줄은 어느 카드에도 쓰지 않는다', () => {
            const thinFomc = expectation({
                ...FOMC_PREDICTION,
                quality: 'thin',
                outcomes: [{ key: 'H25', label: null, prob: 0.97 }],
            });
            const { headline } = buildExpectationsDisplay(
                fullInput({
                    zqRaw: null,
                    latest: {
                        ...fullInput().latest,
                        policy_rate: { asOf: FIXTURE_AS_OF, items: [thinFomc] },
                    },
                })
            );

            const strongest = headline.find(card => card.id === 'strongest');
            expect(strongest?.value).toMatchObject({
                meaning: { kind: 'macro' },
            });
        });

        describe('결정일 당일: 성명(ET 14:00 = 19:00Z) 전후', () => {
            const decisionDayInput = (now: Date) =>
                fullInput({
                    now,
                    latest: {
                        ...fullInput().latest,
                        policy_rate: {
                            asOf: FIXTURE_AS_OF,
                            items: [
                                ...(fullInput().latest.policy_rate?.items ??
                                    []),
                                expectation({
                                    subject: 'fomc:2026-12-09',
                                    outcomes: [
                                        { key: 'H0', label: 'Hold', prob: 0.9 },
                                        {
                                            key: 'C25',
                                            label: 'Cut 25bps',
                                            prob: 0.1,
                                        },
                                    ],
                                    resolvesAt: '2026-12-09T19:00:00.000Z',
                                    sourceRef: 'KXFEDDECISION-26DEC',
                                }),
                            ],
                        },
                    },
                });

            const predictionMeetings = (now: Date) =>
                rowsOf(buildExpectationsDisplay(decisionDayInput(now)), 'rates')
                    .filter(row => row.sourceKind === 'prediction_market')
                    .map(
                        row => row.meaning.kind === 'fomc' && row.meaning.date
                    );

            it('성명 전에는 당일 회의가 다음 회의로 남는다', () => {
                expect(
                    predictionMeetings(new Date('2026-12-09T18:59:00.000Z'))
                ).toContain('2026-12-09');
            });

            it('성명 뒤에는 당일 회의를 빼고 제목 사실도 다음 회의를 가리킨다', () => {
                const now = new Date('2026-12-09T19:01:00.000Z');

                expect(predictionMeetings(now)).not.toContain('2026-12-09');
                expect(
                    buildExpectationsDisplay(decisionDayInput(now)).titleFact
                        ?.meeting
                ).toBe('2027-01-27');
            });
        });

        it('제목 사실은 가장 가까운 회의의 가장 높은 결과다', () => {
            expect(buildExpectationsDisplay(fullInput()).titleFact).toEqual({
                meeting: '2027-01-27',
                direction: 'hike',
                pct: 75,
                sourceKind: 'futures',
            });
        });

        it.each([
            [0.1, 0.8, 'hold'],
            [0.05, 0.1, 'cut'],
        ])(
            '최상위 결과가 인하·동결이면 방향을 그대로 쓴다(%s, %s)',
            (hike, hold, direction) => {
                const prediction = expectation({
                    ...FOMC_PREDICTION,
                    outcomes: [
                        { key: 'H25', label: null, prob: hike },
                        { key: 'H0', label: null, prob: hold },
                        { key: 'C25', label: null, prob: 1 - hike - hold },
                    ],
                });
                const display = buildExpectationsDisplay(
                    fullInput({
                        zqRaw: null,
                        latest: {
                            policy_rate: {
                                asOf: FIXTURE_AS_OF,
                                items: [prediction],
                            },
                        },
                    })
                );

                expect(display.titleFact?.direction).toBe(direction);
            }
        );

        it('사실을 못 정하면(값이 없음) null이다', () => {
            expect(
                buildExpectationsDisplay(fullInput({ latest: {}, zqRaw: null }))
                    .titleFact
            ).toBeNull();
        });
    });

    describe('색인 판정', () => {
        it('금리 구역이 26시간 안이고 구역이 3개 이상이면 색인한다', () => {
            expect(buildExpectationsDisplay(fullInput()).indexable).toBe(true);
        });

        it('구역이 2개뿐이면 색인하지 않는다', () => {
            const display = buildExpectationsDisplay(
                fullInput({
                    latest: {
                        ...fullInput().latest,
                        bond_implied: null,
                        positioning: null,
                    },
                })
            );

            expect(display.sections.map(section => section.id)).toEqual([
                'rates',
                'macro',
            ]);
            expect(display.indexable).toBe(false);
        });

        it('금리 구역이 26시간을 넘으면 색인하지 않는다', () => {
            const late = new Date(
                Date.parse(FIXTURE_AS_OF) + INDEXABLE_MAX_AGE_HOURS * 3_600_000
            );
            const justBefore = new Date(late.getTime() - 1);

            expect(
                buildExpectationsDisplay(fullInput({ now: justBefore }))
                    .indexable
            ).toBe(true);
            expect(
                buildExpectationsDisplay(fullInput({ now: late })).indexable
            ).toBe(false);
        });

        describe('휴장일(주말·NYSE 휴장일)은 나이에 세지 않는다', () => {
            /** 입력의 모든 수집 시각(`asOf`)을 금요일 장 마감 무렵(17:00 ET)으로 옮긴다. 시각은 문자열로만 들어 있다. */
            const FRIDAY_ASOF = '2026-12-11T22:00:00.000Z';
            const collectedOnFriday = (now: Date) => {
                const base = fullInput();
                const shifted = JSON.parse(
                    JSON.stringify(base).replaceAll(FIXTURE_AS_OF, FRIDAY_ASOF)
                ) as typeof base;
                return { ...shifted, now };
            };

            it('금요일 오후에 모은 값은 일요일 정오(43시간 뒤)에도 색인 대상이다', () => {
                const display = buildExpectationsDisplay(
                    collectedOnFriday(new Date('2026-12-13T17:00:00Z'))
                );

                expect(display.indexable).toBe(true);
            });

            it('월요일 개장 전까지도 색인 대상이다', () => {
                const display = buildExpectationsDisplay(
                    collectedOnFriday(new Date('2026-12-14T13:00:00Z'))
                );

                expect(display.indexable).toBe(true);
            });

            it('개장일이 지난 뒤에도 수집이 없으면 26시간을 넘기는 순간 색인하지 않는다', () => {
                // 금 17:00→토 00:00(7h) + 월 00:00→19:00(19h) = 26h: 월 19:00 ET = 화 00:00Z
                const justBefore = new Date('2026-12-14T23:59:59Z');
                const late = new Date('2026-12-15T00:00:00Z');

                expect(
                    buildExpectationsDisplay(collectedOnFriday(justBefore))
                        .indexable
                ).toBe(true);
                expect(
                    buildExpectationsDisplay(collectedOnFriday(late)).indexable
                ).toBe(false);
            });

            it('평일에 수집된 값이 26시간을 넘게 멈춘 것은 휴장 보정이 없어 그대로 색인하지 않는다', () => {
                const display = buildExpectationsDisplay(
                    fullInput({
                        now: new Date(
                            Date.parse(FIXTURE_AS_OF) +
                                INDEXABLE_MAX_AGE_HOURS * 3_600_000
                        ),
                    })
                );

                expect(display.indexable).toBe(false);
            });
        });

        it('금리 구역이 없으면 색인하지 않는다', () => {
            const display = buildExpectationsDisplay(
                fullInput({
                    zqRaw: null,
                    latest: {
                        ...fullInput().latest,
                        policy_rate: null,
                    },
                })
            );

            expect(display.indexable).toBe(false);
        });
    });

    describe('구역별 값', () => {
        it('채권 스칼라는 모양, 1주 전, 과거 대비 위치를 갖는다', () => {
            const display = buildExpectationsDisplay(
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
                })
            );

            expect(rowsOf(display, 'bonds').map(row => row.value)).toEqual([
                {
                    kind: 'scalar',
                    scalarKind: 'percent',
                    value: 2.31,
                    weekAgo: 2.2,
                    position: 'mid',
                },
                {
                    kind: 'scalar',
                    scalarKind: 'percentPoint',
                    value: 0.52,
                    weekAgo: null,
                    position: 'high',
                },
            ]);
            expect(rowsOf(display, 'bonds').map(row => row.tip)).toEqual([
                'breakeven',
                'curveSpread',
            ]);
        });

        it('CFTC 포지션은 순계약 수이고 낮은 위치다', () => {
            const row = rowsOf(
                buildExpectationsDisplay(fullInput()),
                'positioning'
            )[0];

            expect(row).toMatchObject({
                tip: 'cftc',
                meaning: { kind: 'cftc', code: '13874A' },
                value: {
                    scalarKind: 'netContracts',
                    value: -12_345,
                    position: 'low',
                },
            });
        });

        it('구역의 asOf는 행 중 가장 늦은 시각이고 페이지의 asOf는 구역 중 가장 늦은 시각이다', () => {
            const display = buildExpectationsDisplay(fullInput());

            expect(
                display.sections.find(section => section.id === 'positioning')
                    ?.asOf
            ).toBe(CFTC_SP500.asOf);
            expect(display.asOf).toBe(FIXTURE_AS_OF);
        });

        it('값이 하나도 없으면 구역도 asOf도 없다', () => {
            const display = buildExpectationsDisplay(
                fullInput({ latest: {}, zqRaw: null })
            );

            expect(display).toMatchObject({
                sections: [],
                headline: [],
                asOf: null,
                indexable: false,
                trackRecord: null,
            });
        });

        it('지난 발표 기록을 세어 싣는다', () => {
            const display = buildExpectationsDisplay(
                fullInput({
                    outcomes: [
                        { hitBucket: true, indexReaction: null },
                        { hitBucket: false, indexReaction: null },
                    ],
                })
            );

            expect(display.trackRecord).toMatchObject({
                total: 2,
                withinExpected: 1,
                outside: 1,
            });
        });
    });
});

describe('parseMeaning', () => {
    it.each([
        ['cpi:2026-11', { kind: 'macro', series: 'cpi', period: '2026-11' }],
        [
            'cpi-yoy:2026-11',
            { kind: 'macro', series: 'cpiYoy', period: '2026-11' },
        ],
        [
            'core-cpi-yoy:2026-11',
            { kind: 'macro', series: 'coreCpiYoy', period: '2026-11' },
        ],
        [
            'payrolls:2026-11',
            { kind: 'macro', series: 'payrolls', period: '2026-11' },
        ],
        [
            'unemployment:2026-11',
            { kind: 'macro', series: 'unemployment', period: '2026-11' },
        ],
        ['gdp:2027-01-29', { kind: 'gdp', date: '2027-01-29' }],
        [
            'spx-week:2026-12-18',
            { kind: 'price', series: 'spxWeek', date: '2026-12-18' },
        ],
        [
            'btc-month-max:2026-12-31',
            { kind: 'price', series: 'btcMonthMax', date: '2026-12-31' },
        ],
        ['fred:T10Y3M', { kind: 'bond', series: 'T10Y3M' }],
        ['cftc:098662', { kind: 'cftc', code: '098662' }],
        ['fomc:2027-01-27', { kind: 'fomc', date: '2027-01-27' }],
    ])('%s의 뜻을 알아본다', (subject, meaning) => {
        expect(parseMeaning(expectation({ subject }))).toEqual(meaning);
    });

    it('모르는 대상은 출처의 질문, 없으면 대상 이름을 그대로 쓴다', () => {
        expect(
            parseMeaning(
                expectation({ subject: 'x:1', question: 'Will X happen?' })
            )
        ).toEqual({ kind: 'raw', text: 'Will X happen?' });
        expect(parseMeaning(expectation({ subject: 'x:1' }))).toEqual({
            kind: 'raw',
            text: 'x:1',
        });
        expect(parseMeaning(fredScalar('UNKNOWN', 1))).toEqual({
            kind: 'raw',
            text: 'fred:UNKNOWN',
        });
    });
});

describe('weekAgoSubjects', () => {
    it('화면에 오를 대상과 금리 경로를 다시 계산할 월물·FRED 대상을 모은다', () => {
        const input = fullInput();

        expect(weekAgoSubjects(input)).toEqual([
            'fomc:2027-01-27',
            'cpi:2026-11',
            'fred:T10YIE',
            'fred:T10Y2Y',
            'cftc:13874A',
            'fred:DFEDTARL',
            'fred:DFEDTARU',
            'fred:EFFR',
            'zq:2026-12',
            'zq:2027-01',
            'zq:2027-02',
            'zq:2027-03',
            'zq:2027-04',
            'zq:2027-05',
            'zq:2027-06',
        ]);
    });

    it('월물이 없으면 금리 경로용 대상은 FRED 세 개뿐이다', () => {
        expect(
            weekAgoSubjects({ ...fullInput(), zqRaw: null, latest: {} })
        ).toEqual(['fred:DFEDTARL', 'fred:DFEDTARU', 'fred:EFFR']);
    });

    it('표시하지 않는 항목(얇지 않아도 대표가 아님, 표시 출처 밖)은 묻지 않는다', () => {
        const subjects = weekAgoSubjects({
            now: FIXTURE_NOW,
            zqRaw: null,
            latest: {
                macro_print: {
                    asOf: FIXTURE_AS_OF,
                    items: [
                        expectation({ ...CPI_PREDICTION, primary: false }),
                        expectation({ ...CPI_PREDICTION, source: 'okx' }),
                    ],
                },
                bond_implied: { asOf: FIXTURE_AS_OF, items: [BREAKEVEN] },
            },
        });

        expect(subjects).toEqual([
            'fred:T10YIE',
            'fred:DFEDTARL',
            'fred:DFEDTARU',
            'fred:EFFR',
        ]);
    });
});

describe('fedInputsFromLatest', () => {
    it('목표 상단(DFEDTARU)의 관측 시각만 targetAsOf로 읽는다', () => {
        const inputs = fedInputsFromLatest({
            policy_rate: {
                asOf: FIXTURE_AS_OF,
                items: [
                    // 먼저 오는 다른 항목의 시각을 집으면 안 된다.
                    {
                        ...expectation({ ...FOMC_PREDICTION }),
                        asOf: '2026-12-01T00:00:00.000Z',
                    },
                    {
                        ...fredScalar('DFEDTARL', 3.5),
                        asOf: '2026-12-02T00:00:00.000Z',
                    },
                    {
                        ...fredScalar('DFEDTARU', 3.75),
                        asOf: '2026-12-10T00:00:00.000Z',
                    },
                ],
            },
        });

        expect(inputs.targetAsOf).toBe('2026-12-10T00:00:00.000Z');
    });

    it('목표 상단이 없으면 targetAsOf는 null이다', () => {
        const inputs = fedInputsFromLatest({
            policy_rate: {
                asOf: FIXTURE_AS_OF,
                items: [fredScalar('DFEDTARL', 3.5)],
            },
        });

        expect(inputs.targetAsOf).toBeNull();
    });
});
