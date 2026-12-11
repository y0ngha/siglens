import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    BREAKEVEN,
    CPI_PREDICTION,
    FIXTURE_AS_OF,
    FIXTURE_NOW,
    FIXTURE_ZQ,
    FOMC_PREDICTION,
    FRED_AFTER_DECISION,
    fredScalar,
} from '@/entities/market-expectations/__tests__/fixtures/displayFixtures';
import {
    assembleExpectationsDisplay,
    readExpectationsInput,
} from '@/entities/market-expectations/lib/assembleExpectationsDisplay';
import type { ExpectationsSource } from '@/entities/market-expectations/lib/expectationsSource';
import type { ExpectationFamily } from '@/entities/market-expectations/model';

function source(
    overrides: Partial<ExpectationsSource> = {}
): ExpectationsSource {
    const latest: Partial<Record<ExpectationFamily, unknown[]>> = {
        policy_rate: [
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
        ],
        macro_print: [CPI_PREDICTION],
        bond_implied: [BREAKEVEN],
    };
    return {
        readLatest: vi.fn(async (family: ExpectationFamily) => ({
            asOf: FIXTURE_AS_OF,
            items: (latest[family] ?? []) as never,
        })),
        readZqRaw: vi.fn(async () => FIXTURE_ZQ),
        weekAgoMany: vi.fn(async () => ({})),
        listRecentOutcomes: vi.fn(async () => []),
        ...overrides,
    };
}

beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('assembleExpectationsDisplay', () => {
    it('공개 표시가 꺼져 있으면(기본) 코인 파생은 읽지 않는다', async () => {
        const stub = source();

        await assembleExpectationsDisplay(stub, FIXTURE_NOW);

        expect(
            vi.mocked(stub.readLatest).mock.calls.map(([family]) => family)
        ).toEqual([
            'policy_rate',
            'macro_print',
            'price_range',
            'event_odds',
            'bond_implied',
            'positioning',
        ]);
    });

    it('공개 표시를 켜면 코인 파생 가족도 읽는다', async () => {
        const stub = source();

        await readExpectationsInput(stub, FIXTURE_NOW, {
            showCryptoDerivs: true,
        });

        expect(
            vi.mocked(stub.readLatest).mock.calls.map(([family]) => family)
        ).toEqual([
            'policy_rate',
            'macro_print',
            'price_range',
            'event_odds',
            'bond_implied',
            'positioning',
            'crypto_derivs',
        ]);
    });

    it('화면에 오를 대상의 1주 전만 묻는다', async () => {
        const stub = source();

        await assembleExpectationsDisplay(stub, FIXTURE_NOW);

        expect(stub.weekAgoMany).toHaveBeenCalledTimes(1);
        const asked = vi
            .mocked(stub.weekAgoMany)
            .mock.calls.flatMap(([subjects]) => [...subjects]);
        expect(asked).toContain('fomc:2027-01-27');
        expect(asked).toContain('zq:2027-03');
        expect(asked).toContain('fred:EFFR');
        expect(asked).not.toContain('cftc:13874A');
        expect(new Set(asked).size).toBe(asked.length);
    });

    it('1주 전 월물과 FRED 값으로 그때의 금리 경로를 다시 계산해 막대에 싣는다', async () => {
        const flat = 96.36;
        const prior: Record<string, number> = {
            'fred:DFEDTARL': 3.5,
            'fred:DFEDTARU': 3.75,
            'fred:EFFR': 3.64,
            ...Object.fromEntries(
                FIXTURE_ZQ.contracts.map(contract => [
                    `zq:${contract.month}`,
                    flat,
                ])
            ),
        };
        const stub = source({
            weekAgoMany: vi.fn(async (subjects: readonly string[]) =>
                Object.fromEntries(
                    subjects.flatMap(subject =>
                        prior[subject] === undefined
                            ? []
                            : [
                                  [
                                      subject,
                                      [
                                          {
                                              source: subject.startsWith('zq')
                                                  ? 'zq'
                                                  : 'fred',
                                              outcomes: null,
                                              scalar: {
                                                  value: prior[subject],
                                                  unit: 'x',
                                              },
                                          },
                                      ],
                                  ],
                              ]
                    )
                )
            ) as ExpectationsSource['weekAgoMany'],
        });

        const display = await assembleExpectationsDisplay(stub, FIXTURE_NOW);

        // 1주 전에는 인상 가능성이 없었다: 동결 100%, 인상 0%.
        const futures = display.sections[0]?.rows[0];
        expect(futures?.value).toMatchObject({
            bars: [
                { label: { steps: 0 }, pct: 25, weekAgoPct: 100 },
                { label: { steps: 1 }, pct: 75, weekAgoPct: 0 },
            ],
        });
    });

    it('1주 전 읽기가 던지면 그 값만 비우고 화면은 만든다', async () => {
        const stub = source({
            weekAgoMany: vi.fn(async () => {
                throw new Error('db down');
            }),
        });

        const display = await assembleExpectationsDisplay(stub, FIXTURE_NOW);

        expect(display.sections.length).toBeGreaterThan(0);
        expect(console.error).toHaveBeenCalledWith(
            '[market-expectations] week ago failed:',
            expect.anything()
        );
    });

    it('한 가족의 읽기가 던져도 나머지로 화면을 만들고 로그를 남긴다', async () => {
        const stub = source({
            readLatest: vi.fn(async family => {
                if (family === 'macro_print') throw new Error('redis timeout');
                return { asOf: FIXTURE_AS_OF, items: [BREAKEVEN] };
            }),
        });

        const display = await assembleExpectationsDisplay(stub, FIXTURE_NOW);

        expect(display.sections.some(section => section.id === 'macro')).toBe(
            false
        );
        expect(display.sections.some(section => section.id === 'bonds')).toBe(
            true
        );
        expect(console.error).toHaveBeenCalledWith(
            '[market-expectations] latest macro_print failed:',
            expect.anything()
        );
    });

    it('모든 읽기가 비면 구역 없는 화면이다', async () => {
        const stub = source({
            readLatest: vi.fn(async () => null),
            readZqRaw: vi.fn(async () => null),
        });

        const display = await assembleExpectationsDisplay(stub, FIXTURE_NOW);

        expect(display.sections).toEqual([]);
    });

    it('결과 기록을 읽어 접힌 칸의 입력으로 쓴다', async () => {
        const stub = source({
            listRecentOutcomes: vi.fn(async () => [
                { hitBucket: true, indexReaction: null },
            ]),
        });

        const display = await assembleExpectationsDisplay(stub, FIXTURE_NOW);

        expect(stub.listRecentOutcomes).toHaveBeenCalledWith(24);
        expect(display.trackRecord).toMatchObject({
            total: 1,
            withinExpected: 1,
        });
    });
});

describe('readExpectationsInput', () => {
    it('families를 주면 그 가족만 읽고, 추가 대상의 1주 전 값도 한 번에 묻는다', async () => {
        const stub = source();

        const input = await readExpectationsInput(stub, FIXTURE_NOW, {
            families: ['policy_rate', 'crypto_derivs'],
            extraWeekAgoSubjects: () => ['dvol:BTC'],
        });

        expect(
            vi
                .mocked(stub.readLatest)
                .mock.calls.map(call => call[0])
                .toSorted()
        ).toEqual(['crypto_derivs', 'policy_rate']);
        expect(Object.keys(input.latest).toSorted()).toEqual([
            'crypto_derivs',
            'policy_rate',
        ]);
        expect(vi.mocked(stub.weekAgoMany)).toHaveBeenCalledTimes(1);
        expect(stub.weekAgoMany).toHaveBeenCalledWith(
            expect.arrayContaining(['dvol:BTC']),
            FIXTURE_NOW
        );
        expect(input.zqRaw).toEqual(FIXTURE_ZQ);
    });

    it('옵션이 없으면 화면과 같은 가족을 읽는다', async () => {
        const stub = source();

        await readExpectationsInput(stub, FIXTURE_NOW);

        expect(vi.mocked(stub.readLatest)).toHaveBeenCalledTimes(6);
    });
});

describe('캘린더 예상치 읽기', () => {
    const CALENDAR = [
        {
            dateEt: '2026-12-15 13:30:00',
            event: 'Inflation Rate MoM (Nov)',
            estimate: 0.3,
            unit: '%',
        },
    ];

    it('화면은 캘린더를 읽어 물가 행에 예상치를 싣는다', async () => {
        const readCalendarEstimates = vi.fn(async () => CALENDAR);

        const display = await assembleExpectationsDisplay(
            source({ readCalendarEstimates }),
            FIXTURE_NOW
        );

        expect(readCalendarEstimates).toHaveBeenCalledWith(FIXTURE_NOW);
        const macro = display.sections.find(section => section.id === 'macro');
        expect(macro?.rows[0]?.estimate).toMatchObject({
            value: 0.3,
            unit: '%',
        });
    });

    it('캘린더 읽기가 던져도 예상치 줄만 빠지고 화면은 만든다', async () => {
        const display = await assembleExpectationsDisplay(
            source({
                readCalendarEstimates: vi.fn(async () => {
                    throw new Error('db down');
                }),
            }),
            FIXTURE_NOW
        );

        expect(display.sections.map(section => section.id)).toContain('macro');
        expect(
            display.sections.find(section => section.id === 'macro')?.rows[0]
                ?.estimate
        ).toBeUndefined();
        expect(console.error).toHaveBeenCalledWith(
            expect.stringContaining('calendar failed'),
            expect.anything()
        );
    });

    it('캘린더 읽기를 구현하지 않은 저장소는 예상치 없이 만든다', async () => {
        const display = await assembleExpectationsDisplay(
            source(),
            FIXTURE_NOW
        );

        expect(
            display.sections.find(section => section.id === 'macro')?.rows[0]
                ?.estimate
        ).toBeUndefined();
    });

    it('시그렌즈 AI 도구가 쓰는 읽기는 캘린더를 따로 읽으므로 여기서 읽지 않는다', async () => {
        const readCalendarEstimates = vi.fn(async () => CALENDAR);

        const input = await readExpectationsInput(
            source({ readCalendarEstimates }),
            FIXTURE_NOW
        );

        expect(readCalendarEstimates).not.toHaveBeenCalled();
        expect(input.calendar).toEqual([]);
    });
});
