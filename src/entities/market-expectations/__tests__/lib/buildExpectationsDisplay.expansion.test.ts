import { describe, expect, it } from 'vitest';
import {
    buildExpectationsDisplay,
    parseMeaning,
    weekAgoSubjects,
} from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import type { CalendarEstimateRow } from '@/entities/market-expectations/lib/consensus';
import type {
    ExpectationRowModel,
    ExpectationsDisplay,
} from '@/entities/market-expectations/lib/displayModel';
import {
    CPI_PREDICTION,
    expectation,
    FIXTURE_AS_OF,
    fullInput,
} from '../fixtures/displayFixtures';

function rowsOf(
    display: ExpectationsDisplay,
    section: string
): readonly ExpectationRowModel[] {
    return display.sections.find(entry => entry.id === section)?.rows ?? [];
}

const BOK = expectation({
    subject: 'bok:2027-01-13',
    market: 'kr',
    resolvesAt: '2027-01-14T00:59:00Z',
    question: 'Bank of Korea rate decision in January',
    sourceRef: 'KXCBDECISIONKOREA-27JAN13',
    outcomes: [
        { key: 'C25P', label: 'Cut more than 25bps', prob: 0.01 },
        { key: 'C25', label: 'Cut 1-25bps', prob: 0.02 },
        { key: 'HOLD', label: 'Maintain current rate', prob: 0.82 },
        { key: 'H25', label: 'Hike 1-25bps', prob: 0.14 },
        { key: 'H25P', label: 'Hike more than 25bps', prob: 0.01 },
    ],
});

const ECB = expectation({
    subject: 'ecb:2026-12-17',
    market: 'global',
    resolvesAt: '2026-12-17T13:14:00Z',
    sourceRef: 'KXCBDECISIONEU-26DEC17',
    outcomes: [
        { key: 'HOLD', label: 'Maintain current rate', prob: 0.01 },
        { key: 'H25', label: 'Hike 1-25bps', prob: 0.98 },
        { key: 'H25P', label: 'Hike more than 25bps', prob: 0.01 },
    ],
});

const FED_CUTS = expectation({
    source: 'polymarket',
    subject: 'fed-cuts:2026',
    resolvesAt: '2027-01-01T04:59:00Z',
    question: 'How many Fed rate cuts in 2026?',
    sourceRef: 'how-many-fed-rate-cuts-in-2026',
    outcomes: [
        { key: '1', label: '0 (0 bps)', prob: 0.9945 },
        { key: '2', label: '1 (25 bps)', prob: 0.0015 },
        { key: '3', label: '12+ (300+ bps)', prob: 0.0005 },
    ],
});

const SHUTDOWN = expectation({
    family: 'event_odds',
    subject: 'event-shutdown:2026-12-12',
    resolvesAt: '2026-12-12T15:00:00Z',
    question: 'Government shutdown on Dec 12, 2026?',
    sourceRef: 'KXGOVTSHUTDOWN-26DEC12',
    outcomes: [
        { key: 'yes', label: 'Yes', prob: 0.095 },
        { key: 'no', label: 'No', prob: 0.905 },
    ],
});

const GEOPOLITICS = expectation({
    family: 'event_odds',
    source: 'polymarket',
    market: 'global',
    subject: 'event:iran-ceasefire-by-march',
    resolvesAt: '2027-01-01T04:59:00Z',
    question: 'Iran ceasefire by March 31?',
    sourceRef: 'iran-ceasefire-by-march',
    outcomes: [
        { key: 'yes', label: 'Yes', prob: 0.0265 },
        { key: 'no', label: 'No', prob: 0.9735 },
    ],
});

function withExtras(items: ReturnType<typeof expectation>[]) {
    const base = fullInput();
    return fullInput({
        latest: {
            ...base.latest,
            policy_rate: {
                asOf: FIXTURE_AS_OF,
                items: [...(base.latest.policy_rate?.items ?? []), ...items],
            },
            event_odds: {
                asOf: FIXTURE_AS_OF,
                items: [SHUTDOWN, GEOPOLITICS],
            },
        },
    });
}

describe('parseMeaning: 새 대상', () => {
    it.each([
        ['bok:2027-01-13', 'bok'],
        ['boj:2026-12-17', 'boj'],
        ['ecb:2026-12-17', 'ecb'],
    ])('중앙은행 %s를 회의 날짜와 은행으로 읽는다', (subject, bank) => {
        expect(parseMeaning(expectation({ subject }))).toEqual({
            kind: 'centralBank',
            bank,
            date: subject.split(':')[1],
        });
    });

    it('연간 인하 횟수와 셧다운·관세 사건의 이름을 안다', () => {
        expect(parseMeaning(expectation({ subject: 'fed-cuts:2026' }))).toEqual(
            { kind: 'fedCutsYear', year: '2026' }
        );
        expect(parseMeaning(SHUTDOWN)).toEqual({
            kind: 'event',
            topic: 'shutdown',
            date: '2026-12-12',
        });
        expect(
            parseMeaning(expectation({ subject: 'event-tariffs:2026-12' }))
        ).toEqual({ kind: 'event', topic: 'tariffs', date: '2026-12' });
    });

    it('이름을 모르는 사건은 출처가 준 원래 질문을 그대로 쓴다', () => {
        expect(parseMeaning(GEOPOLITICS)).toEqual({
            kind: 'raw',
            text: 'Iran ceasefire by March 31?',
        });
    });
});

describe('금리 구역: 연간 인하 횟수와 다른 중앙은행', () => {
    const display = buildExpectationsDisplay(withExtras([BOK, ECB, FED_CUTS]));
    const rates = rowsOf(display, 'rates');

    it('연준 회의 줄 뒤에 연간 인하 횟수와 중앙은행 줄이 예측시장 출처로 붙는다', () => {
        const kinds = rates.map(row => row.meaning.kind);
        const firstExtra = kinds.findIndex(
            kind => kind === 'fedCutsYear' || kind === 'centralBank'
        );

        expect(kinds.slice(firstExtra)).toEqual([
            'fedCutsYear',
            'centralBank',
            'centralBank',
        ]);
        for (const row of rates.slice(firstExtra)) {
            expect(row.sourceKind).toBe('prediction_market');
            expect(row.reflection).toBeNull();
        }
    });

    it('중앙은행 줄은 가까운 회의 순이고 동결·인상 결과 이름을 연준과 같은 모양으로 읽는다', () => {
        const banks = rates.filter(row => row.meaning.kind === 'centralBank');

        expect(banks.map(row => row.meaning)).toEqual([
            { kind: 'centralBank', bank: 'ecb', date: '2026-12-17' },
            { kind: 'centralBank', bank: 'bok', date: '2027-01-13' },
        ]);
        const bok = banks[1];
        if (bok?.value.kind !== 'outcomes') throw new Error('no outcomes');
        expect(bok.value.bars.map(bar => [bar.label, bar.pct])).toEqual([
            [{ kind: 'fed', steps: 0, over: false }, 80],
            [{ kind: 'fed', steps: 1, over: false }, 15],
        ]);
    });

    it('연간 인하 횟수는 횟수 라벨의 막대이고 5% 미만은 숨긴다', () => {
        const cuts = rates.find(row => row.meaning.kind === 'fedCutsYear');
        if (cuts?.value.kind !== 'outcomes') throw new Error('no outcomes');

        expect(cuts.meaning).toEqual({ kind: 'fedCutsYear', year: '2026' });
        expect(cuts.value.bars).toEqual([
            expect.objectContaining({
                label: { kind: 'count', count: 0, orMore: false },
                pct: 100,
            }),
        ]);
    });

    it('중앙은행은 은행마다 가장 가까운 회의 하나만 싣는다', () => {
        const bokLater = expectation({
            ...BOK,
            subject: 'bok:2027-02-25',
            resolvesAt: '2027-02-26T00:59:00Z',
        });
        const many = buildExpectationsDisplay(withExtras([BOK, bokLater]));

        expect(
            rowsOf(many, 'rates').filter(
                row => row.meaning.kind === 'centralBank'
            )
        ).toHaveLength(1);
    });

    it('이미 결과가 정해진 중앙은행 회의는 싣지 않는다', () => {
        const done = expectation({
            ...ECB,
            resolvesAt: '2026-12-09T13:14:00Z',
        });

        expect(
            rowsOf(buildExpectationsDisplay(withExtras([done])), 'rates').some(
                row => row.meaning.kind === 'centralBank'
            )
        ).toBe(false);
    });

    it('1주 전 값을 찾을 대상에 새 줄도 들어간다', () => {
        const input = withExtras([BOK, FED_CUTS]);

        expect(weekAgoSubjects(input)).toEqual(
            expect.arrayContaining(['bok:2027-01-13', 'fed-cuts:2026'])
        );
    });
});

describe('사건 구역', () => {
    const display = buildExpectationsDisplay(withExtras([]));
    const events = rowsOf(display, 'events');

    it('예/아니오 사건을 이름·원래 질문·예/아니오 결과로 보인다', () => {
        const shutdown = events.find(row => row.meaning.kind === 'event');
        if (shutdown?.value.kind !== 'outcomes') throw new Error('no outcomes');

        expect(shutdown).toMatchObject({
            id: 'kalshi:event-shutdown:2026-12-12',
            meaning: { kind: 'event', topic: 'shutdown', date: '2026-12-12' },
            question: 'Government shutdown on Dec 12, 2026?',
            sourceKind: 'prediction_market',
            thin: false,
        });
        expect(shutdown.value.bars.map(bar => [bar.label, bar.pct])).toEqual([
            [{ kind: 'yesNo', yes: true }, 10],
            [{ kind: 'yesNo', yes: false }, 90],
        ]);
    });

    it('이름을 모르는 사건은 원래 질문이 곧 이름이다', () => {
        const geopolitics = events.find(
            row => row.id === 'polymarket:event:iran-ceasefire-by-march'
        );

        expect(geopolitics?.meaning).toEqual({
            kind: 'raw',
            text: 'Iran ceasefire by March 31?',
        });
    });

    it('줄은 결과가 먼저 정해지는 순이다', () => {
        expect(events.map(row => row.id)).toEqual([
            'kalshi:event-shutdown:2026-12-12',
            'polymarket:event:iran-ceasefire-by-march',
        ]);
    });
});

describe('사건 구역: 폭력·인명 질문과 첫 화면 카드', () => {
    const INVASION = expectation({
        family: 'event_odds',
        source: 'polymarket',
        market: 'global',
        subject: 'event:will-the-us-invade-iran-before-2027',
        resolvesAt: '2027-01-01T04:59:00Z',
        question: 'Will the U.S. invade Iran before 2027?',
        outcomes: [
            { key: 'yes', label: 'Yes', prob: 0.0265 },
            { key: 'no', label: 'No', prob: 0.9735 },
        ],
    });
    const SURE_NO = expectation({
        family: 'event_odds',
        subject: 'event-tariffs:2026-12',
        resolvesAt: '2026-12-30T00:00:00Z',
        question: 'Will Trump order more tariffs in Dec 2026?',
        outcomes: [
            { key: 'yes', label: 'Yes', prob: 0.02 },
            { key: 'no', label: 'No', prob: 0.98 },
        ],
    });
    const withEvents = (items: ReturnType<typeof expectation>[]) =>
        fullInput({
            latest: {
                ...fullInput().latest,
                event_odds: { asOf: FIXTURE_AS_OF, items },
            },
        });

    it('침공·암살 같은 폭력 질문은 사건 구역에 오르지 않고 1주 전 값도 찾지 않는다', () => {
        const input = withEvents([SHUTDOWN, INVASION]);

        expect(
            rowsOf(buildExpectationsDisplay(input), 'events').map(row => row.id)
        ).toEqual(['kalshi:event-shutdown:2026-12-12']);
        expect(weekAgoSubjects(input)).not.toContain(INVASION.subject);
    });

    it('폭력 질문뿐이면 사건 구역 자체가 없다', () => {
        expect(
            rowsOf(buildExpectationsDisplay(withEvents([INVASION])), 'events')
        ).toEqual([]);
    });

    it('"아니오 98%" 같은 사건(예/아니오) 줄은 첫 화면 카드를 차지하지 않는다', () => {
        const without = buildExpectationsDisplay(fullInput()).headline;
        const withSureNo = buildExpectationsDisplay(
            withEvents([SURE_NO, SHUTDOWN])
        );

        expect(
            rowsOf(withSureNo, 'events').some(row => row.id.includes('tariffs'))
        ).toBe(true);
        expect(withSureNo.headline).toEqual(without);
    });
});

describe('첫 화면 카드는 가격 구간 줄을 뽑지 않는다', () => {
    const BTC_MONTH_MAX = expectation({
        family: 'price_range',
        subject: 'btc-month-max:2026-12-31',
        resolvesAt: '2026-12-31T00:00:00Z',
        question: 'Bitcoin monthly high in Dec 2026?',
        outcomes: [
            { key: 'le:65000', label: '65,000 이하', prob: 0.97 },
            { key: 'gt:65000', label: '65,000 초과', prob: 0.03 },
        ],
    });

    it('비트코인 월간 최고가처럼 확률이 높게 나오는 가격 구간 줄은 가장 강한 기대로 오르지 않고 표에는 남는다', () => {
        const base = fullInput();
        const withBtc = buildExpectationsDisplay(
            fullInput({
                latest: {
                    ...base.latest,
                    price_range: {
                        asOf: FIXTURE_AS_OF,
                        items: [BTC_MONTH_MAX],
                    },
                },
            })
        );
        const strongest = withBtc.headline.find(
            card => card.id === 'strongest'
        );

        expect(strongest?.value).not.toMatchObject({
            meaning: { kind: 'price' },
        });
        expect(withBtc.sections.some(section => section.id === 'prices')).toBe(
            true
        );
        expect(withBtc.headline).toEqual(
            buildExpectationsDisplay(fullInput()).headline
        );
    });
});

describe('물가·고용 행의 캘린더 예상치', () => {
    const CALENDAR: CalendarEstimateRow[] = [
        {
            dateEt: '2026-12-15 13:30:00',
            event: 'Inflation Rate MoM (Nov)',
            estimate: 0.3,
            unit: '%',
        },
    ];
    const cpiRow = (calendar?: readonly CalendarEstimateRow[]) =>
        rowsOf(
            buildExpectationsDisplay(
                fullInput(calendar === undefined ? {} : { calendar })
            ),
            'macro'
        )[0];

    it('맞는 발표가 캘린더에 있으면 예상치와 예측시장의 비교를 싣는다', () => {
        expect(cpiRow(CALENDAR)?.estimate).toEqual({
            value: 0.3,
            unit: '%',
            comparison: 'in_line',
        });
    });

    it('캘린더를 못 읽었거나 비어 있으면 예상치 줄이 없다', () => {
        expect(cpiRow()?.estimate).toBeUndefined();
        expect(cpiRow([])?.estimate).toBeUndefined();
    });

    it('예상치가 비어 있는 발표는 예상치 줄이 없다', () => {
        expect(
            cpiRow([{ ...CALENDAR[0], estimate: null } as CalendarEstimateRow])
                ?.estimate
        ).toBeUndefined();
    });

    it('구간 모양이 비교에 어울리지 않으면 예상치 숫자만 싣고 비교는 null이다', () => {
        const openEnded = expectation({
            ...CPI_PREDICTION,
            outcomes: [
                {
                    key: 'gt',
                    label: null,
                    bounds: { lower: 0.3, upper: null, unit: '%' },
                    prob: 0.9,
                },
                {
                    key: 'lt',
                    label: null,
                    bounds: { lower: 0.1, upper: 0.3, unit: '%' },
                    prob: 0.1,
                },
            ],
        });
        const display = buildExpectationsDisplay(
            fullInput({
                calendar: CALENDAR,
                latest: {
                    ...fullInput().latest,
                    macro_print: { asOf: FIXTURE_AS_OF, items: [openEnded] },
                },
            })
        );

        expect(rowsOf(display, 'macro')[0]?.estimate).toEqual({
            value: 0.3,
            unit: '%',
            comparison: null,
        });
    });

    it('발표 시각이 정산 시각과 이틀 넘게 어긋나면 맞추지 않는다', () => {
        expect(
            cpiRow([
                { ...CALENDAR[0], dateEt: '2026-12-25 13:30:00' },
            ] as CalendarEstimateRow[])?.estimate
        ).toBeUndefined();
    });
});
