import { describe, expect, it } from 'vitest';
import {
    buildKrCloseSnapshot,
    buildKrPreopenSnapshot,
} from '@/entities/market-article/__tests__/fixtures/krSnapshots';
import {
    buildUsCloseSnapshotV3,
    FIXTURE_SECTORS,
} from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import { buildUsPreopenSnapshot } from '@/entities/market-article/__tests__/fixtures/usPreopenSnapshot';
import type { CalendarRow, QuoteRow } from '@/entities/market-article/model';
import {
    buildReportTables,
    fitTablesToBudget,
} from '@/features/agent-tools/lib/marketReportView';

const issueUrl = (slug: string) => `https://example.com/${slug}`;

const row = (symbol: string, changePct: number): QuoteRow => ({
    symbol,
    nameKo: symbol,
    price: 10,
    changePct,
    asOf: '2026-12-10T15:00:00.000Z',
});

const calendarRow = (event: string): CalendarRow => ({
    date: '2026-12-10T13:30:00.000Z',
    event,
    nameKo: event,
    impact: 'High',
    actual: null,
    estimate: 1,
    previous: 2,
    unit: '%',
    interpretationKo: null,
});

const tablesOf = (overrides: Parameters<typeof buildUsCloseSnapshotV3>[0]) =>
    buildReportTables(buildUsCloseSnapshotV3(overrides), issueUrl).tables;

describe('시세 표(indices)', () => {
    it('이름·값만 싣고 체결 시각은 싣지 않는다', () => {
        expect(tablesOf({ indices: [row('A', 1.5)] }).indices).toEqual([
            { name: 'A', price: 10, changePct: 1.5 },
        ]);
    });

    it('없는 표는 빈 배열이고, 같은 시각 대비 등락률이 있으면 그대로 싣는다', () => {
        expect(tablesOf({ indices: [] }).indices).toEqual([]);
        expect(
            tablesOf({
                indices: [{ ...row('A', 1), vsPrevSameTimePct: -0.4 }],
            }).indices
        ).toEqual([
            { name: 'A', price: 10, changePct: 1, vsPrevSameTimePct: -0.4 },
        ]);
    });

    it('선물 표는 체결 시각을 싣고, 시각이 없는 행은 asOf 키를 싣지 않는다', () => {
        const { tables } = buildReportTables(
            buildKrPreopenSnapshot({
                futures: [row('F1', 1), { ...row('F2', 2), asOf: null }],
            }),
            issueUrl
        );

        const futures = tables.futures as Record<string, unknown>[];
        expect(futures[0]).toMatchObject({
            asOf: '2026-12-10T15:00:00.000Z',
        });
        expect(futures[1]).not.toHaveProperty('asOf');
    });

    it('같은 시각 대비 등락률이 없는 행은 그 키를 싣지 않는다', () => {
        const [first] = tablesOf({ indices: [row('A', 1)] }).indices as Record<
            string,
            unknown
        >[];

        expect(first).not.toHaveProperty('vsPrevSameTimePct');
    });
});

describe('섹터 표(sectors)', () => {
    const sectorsOf = (rows: QuoteRow[]) =>
        tablesOf({ sectors: rows }).sectors as {
            leaders: { name: string; changePct: number }[];
            laggards: { name: string; changePct: number }[];
        };

    it('등락률로 줄 세워 앞 셋과 뒤 셋만 싣는다', () => {
        const edges = sectorsOf(
            [3, -1, 2, -4, 0, 5].map((pct, index) => row(`S${index}`, pct))
        );

        expect(edges.leaders.map(r => r.changePct)).toEqual([5, 3, 2]);
        expect(edges.laggards.map(r => r.changePct)).toEqual([-4, -1, 0]);
    });

    it('섹터가 여섯 곳보다 적으면 양쪽이 겹치지 않게 절반씩만 싣고, 하나뿐이면 앞쪽만 싣는다', () => {
        const three = sectorsOf([row('A', 2), row('B', 0), row('C', -1)]);
        expect(three.leaders.map(r => r.name)).toEqual(['A']);
        expect(three.laggards.map(r => r.name)).toEqual(['C']);

        const one = sectorsOf([row('A', 2)]);
        expect(one.leaders.map(r => r.name)).toEqual(['A']);
        expect(one.laggards).toEqual([]);
    });

    it('섹터가 둘이면 한 곳씩 양쪽에 싣는다', () => {
        const two = sectorsOf([row('A', 2), row('B', -1)]);

        expect(two.leaders.map(r => r.name)).toEqual(['A']);
        expect(two.laggards.map(r => r.name)).toEqual(['B']);
    });

    it('표가 없으면 키가 없고 원본 순서를 바꾸지 않는다', () => {
        expect(tablesOf({ sectors: [] })).not.toHaveProperty('sectors');
        const before = FIXTURE_SECTORS.map(r => r.symbol);
        tablesOf({ sectors: FIXTURE_SECTORS });
        expect(FIXTURE_SECTORS.map(r => r.symbol)).toEqual(before);
    });
});

describe('일정(schedule)', () => {
    it('지표는 여섯 건까지만, 실적은 있을 때만 싣는다', () => {
        const economic = Array.from({ length: 9 }, (_, i) =>
            calendarRow(`E${i}`)
        );

        const schedule = tablesOf({
            nextSession: {
                date: '2026-12-11',
                economic,
                earnings: [],
                exDividends: [],
            },
        }).schedule as { economic: unknown[] };

        expect(schedule.economic).toHaveLength(6);
        expect(schedule).not.toHaveProperty('earnings');
    });

    it('실적은 여덟 건까지만 싣는다', () => {
        const earnings = Array.from({ length: 12 }, (_, i) => ({
            symbol: `S${i}`,
            nameKo: `종목${i}`,
            timing: 'amc' as const,
            epsEstimated: 1,
        }));

        const schedule = tablesOf({
            nextSession: {
                date: '2026-12-11',
                economic: [],
                earnings,
                exDividends: [],
            },
        }).schedule as { earnings: { symbol: string }[] };

        expect(schedule.earnings.map(r => r.symbol)).toEqual(
            earnings.slice(0, 8).map(r => r.symbol)
        );
    });
});

describe('buildReportTables', () => {
    it('금리 변화는 저장된 두 값의 차이를 bp로 싣고, 전일 값이 없으면 null이다', () => {
        const { tables } = buildReportTables(
            buildUsCloseSnapshotV3({
                treasury: {
                    asOf: '2026-12-09',
                    year2: 4.12,
                    year10: 4.38,
                    prevYear2: null,
                    prevYear10: 4.4,
                    source: 'treasury.gov',
                },
            }),
            issueUrl
        );

        expect(tables.rates).toEqual({
            asOf: '2026-12-09',
            year2: 4.12,
            year2ChangeBp: null,
            year10: 4.38,
            year10ChangeBp: -2,
        });
    });

    it('지금 값이 없으면 전일 값이 있어도 변화는 null이다', () => {
        const { tables } = buildReportTables(
            buildUsCloseSnapshotV3({
                treasury: {
                    asOf: '2026-12-09',
                    year2: null,
                    year10: null,
                    prevYear2: 4.15,
                    prevYear10: 4.4,
                    source: 'treasury.gov',
                },
            }),
            issueUrl
        );

        expect(tables.rates).toMatchObject({
            year2ChangeBp: null,
            year10ChangeBp: null,
        });
    });

    it('못 모은 항목 이름을 그대로 돌려주고 원본 배열을 공유하지 않는다', () => {
        const snapshot = buildKrPreopenSnapshot({ missing: ['investorFlows'] });

        const { missing } = buildReportTables(snapshot, issueUrl);

        expect(missing).toEqual(['investorFlows']);
        expect(missing).not.toBe(snapshot.missing);
    });

    it('한국 마감 글의 일정에는 실적이 없고 간밤 미국이 없으면 그 키가 없다', () => {
        const { tables } = buildReportTables(
            buildKrCloseSnapshot({ usOvernight: null }),
            issueUrl
        );

        expect(tables).not.toHaveProperty('usOvernight');
        expect(tables.schedule).not.toHaveProperty('earnings');
        expect(tables).not.toHaveProperty('investorFlows');
        expect(tables).not.toHaveProperty('futures');
    });

    it('뉴스 요약 문장이 정확히 160자이면 줄이지 않고, 161자이면 159자와 말줄임표로 줄인다', () => {
        const digestOf = (length: number) =>
            buildReportTables(
                buildUsCloseSnapshotV3({
                    newsDigest: {
                        currentDriverKo: '가'.repeat(length),
                        keyEventsKo: ['나'.repeat(length)],
                    },
                }),
                issueUrl
            ).tables.newsDigest as {
                currentDriver: string;
                keyEvents: string[];
            };

        expect(digestOf(160).currentDriver).toBe('가'.repeat(160));
        expect(digestOf(160).keyEvents).toEqual(['나'.repeat(160)]);
        expect(digestOf(161).currentDriver).toBe(`${'가'.repeat(159)}…`);
        expect(digestOf(161).keyEvents).toEqual([`${'나'.repeat(159)}…`]);
    });

    it('옛 한국 글처럼 뉴스 요약 필드가 아예 없어도 그 키를 싣지 않는다', () => {
        const { tables } = buildReportTables(
            buildKrCloseSnapshot({ newsDigest: undefined as never }),
            issueUrl
        );

        expect(tables).not.toHaveProperty('newsDigest');
    });

    it('빈 목록은 "0건"으로 읽히지 않게 그 키를 싣지 않는다', () => {
        const us = buildReportTables(
            buildUsCloseSnapshotV3({ activeIssues: [] }),
            issueUrl
        ).tables;
        const kr = buildReportTables(
            buildKrCloseSnapshot({
                investorFlows: [],
                activeIssues: [],
                releasedToday: [],
                usOvernight: undefined as never,
            }),
            issueUrl
        ).tables;

        expect(us).not.toHaveProperty('activeIssues');
        for (const absent of [
            'investorFlows',
            'activeIssues',
            'released',
            'usOvernight',
        ])
            expect(kr).not.toHaveProperty(absent);
    });

    it('미국 장 시작 전 글의 프리마켓 상승·하락 종목은 다섯 건까지 체결 시각과 함께 싣고, 없거나 비면 키가 없다', () => {
        const movers = Array.from({ length: 7 }, (_, i) => row(`M${i}`, i));
        const tablesWith = (premarketMovers?: QuoteRow[]) =>
            buildReportTables(
                buildUsPreopenSnapshot({ premarketMovers }),
                issueUrl
            ).tables;

        const shown = tablesWith(movers).premarketMovers as {
            name: string;
            asOf: string;
        }[];
        expect(shown.map(r => r.name)).toEqual(['M0', 'M1', 'M2', 'M3', 'M4']);
        expect(shown[0]?.asOf).toBe('2026-12-10T15:00:00.000Z');
        expect(tablesWith([])).not.toHaveProperty('premarketMovers');
        expect(tablesWith(undefined)).not.toHaveProperty('premarketMovers');
        expect(tablesWith(movers.slice(0, 1)).premarketMovers).toHaveLength(1);
    });

    it('뉴스 요약은 글자 수와 줄 수를 줄여 싣는다', () => {
        const long = '가'.repeat(400);
        const { tables } = buildReportTables(
            buildUsCloseSnapshotV3({
                newsDigest: {
                    currentDriverKo: long,
                    keyEventsKo: ['a', 'b', 'c', 'd', 'e', 'f'],
                },
            }),
            issueUrl
        );

        const digest = tables.newsDigest as {
            currentDriver: string;
            keyEvents: string[];
        };
        expect([...digest.currentDriver]).toHaveLength(160);
        expect(digest.currentDriver.endsWith('…')).toBe(true);
        expect(digest.keyEvents).toEqual(['a', 'b', 'c', 'd']);
    });
});

describe('fitTablesToBudget', () => {
    const fullTables = () => ({
        indices: [{ name: 'I' }],
        assets: [{ name: 'A' }],
        fx: [{ name: 'F' }],
        sectors: { leaders: [], laggards: [] },
        usOvernight: { rows: [] },
        premarketMovers: [{ name: 'P' }],
        previousClose: { title: 'T' },
        released: [1, 2, 3, 4, 5],
        schedule: {
            date: 'd',
            economic: [1, 2, 3, 4, 5],
            earnings: [1, 2, 3, 4, 5, 6],
        },
        newsDigest: { currentDriver: 'x', keyEvents: ['a', 'b', 'c', 'd'] },
        activeIssues: [{ slug: 's' }],
    });

    /** 몇 번째 `fits` 호출에서 참이 되는지로 단계를 고른다(0 = 처음부터 맞음). */
    const passingAtCall = (n: number) => {
        let calls = 0;
        return (): boolean => {
            calls += 1;
            return calls > n;
        };
    };

    it('이미 맞으면 아무것도 줄이거나 빼지 않는다', () => {
        const tables = fullTables();
        const result = fitTablesToBudget(tables, passingAtCall(0));
        expect(result).toEqual({
            tables: fullTables(),
            omitted: [],
            shortened: [],
        });
    });

    it.each([
        {
            step: 1,
            shortened: ['newsDigest.keyEvents'],
            keyEvents: 2,
            earnings: 6,
            economic: 5,
            released: 5,
        },
        {
            step: 2,
            shortened: ['newsDigest.keyEvents', 'schedule.earnings'],
            keyEvents: 2,
            earnings: 4,
            economic: 5,
            released: 5,
        },
        {
            step: 3,
            shortened: [
                'newsDigest.keyEvents',
                'schedule.earnings',
                'schedule.economic',
                'released',
            ],
            keyEvents: 2,
            earnings: 4,
            economic: 3,
            released: 3,
        },
        {
            step: 4,
            shortened: [
                'newsDigest.keyEvents',
                'schedule.earnings',
                'schedule.economic',
                'released',
            ],
            keyEvents: 0,
            earnings: 4,
            economic: 3,
            released: 3,
        },
    ])(
        '줄이기 $step단계에서 맞으면 거기서 멈추고 줄인 목록 이름을 알린다',
        ({ step, shortened, keyEvents, earnings, economic, released }) => {
            const result = fitTablesToBudget(fullTables(), passingAtCall(step));
            expect(result.omitted).toEqual([]);
            expect(result.shortened).toEqual(shortened);
            const t = result.tables as ReturnType<typeof fullTables>;
            expect(t.newsDigest.keyEvents).toHaveLength(keyEvents);
            expect(t.schedule.earnings).toHaveLength(earnings);
            expect(t.schedule.economic).toHaveLength(economic);
            expect(t.released).toHaveLength(released);
        }
    );

    const DROP_SEQUENCE = [
        'newsDigest',
        'released',
        'schedule',
        'usOvernight',
        'premarketMovers',
        'previousClose',
        'assets',
        'fx',
        'sectors',
    ];

    it.each(DROP_SEQUENCE.map((_, i) => i + 1))(
        '표를 %i개 빼고 맞으면 정해진 순서대로만 빼고 거기서 멈춘다',
        count => {
            // 처음 한 번 + 줄이기 4단계 = 5번은 못 맞고, 그 뒤 빼기마다 한 번씩 확인한다.
            const result = fitTablesToBudget(
                fullTables(),
                passingAtCall(5 + count - 1)
            );
            expect(result.omitted).toEqual(DROP_SEQUENCE.slice(0, count));
            for (const key of DROP_SEQUENCE.slice(0, count))
                expect(result.tables).not.toHaveProperty(key);
            for (const key of DROP_SEQUENCE.slice(count))
                expect(result.tables).toHaveProperty(key);
        }
    );

    it('줄일 목록이 없거나 이미 한도 이하이면 같은 표 객체를 그대로 돌려준다', () => {
        const tables = {
            newsDigest: { currentDriver: 'x', keyEvents: ['a', 'b'] },
            schedule: {
                date: 'd',
                earnings: [1, 2, 3, 4],
                economic: [1, 2, 3],
            },
            released: [1, 2, 3],
        };

        const result = fitTablesToBudget(tables, passingAtCall(3));

        expect(result.tables).toBe(tables);
        expect(result.shortened).toEqual([]);
    });

    it('줄이는 대상 표가 없거나 표가 아니어도 던지지 않고 그대로 둔다', () => {
        for (const odd of [
            { indices: [{ name: 'I' }] },
            { newsDigest: null, schedule: null, released: 'none' },
            { newsDigest: [], schedule: 'none' },
        ]) {
            const result = fitTablesToBudget(odd, passingAtCall(4));
            expect(result.tables).toEqual(odd);
            expect(result.omitted).toEqual([]);
            expect(result.shortened).toEqual([]);
        }
    });

    it('빼는 순서에 없는 표만 있으면 아무것도 빼지 않는다', () => {
        const tables = { indices: [{ name: 'I' }], rates: { year2: 4 } };

        expect(fitTablesToBudget(tables, () => false)).toEqual({
            tables,
            omitted: [],
            shortened: [],
        });
    });

    it('끝내 안 맞아도 빼지 않는 표는 남기고, 표째 빠진 목록은 shortened에 넣지 않는다', () => {
        const result = fitTablesToBudget(fullTables(), () => false);
        expect(result.omitted).toEqual(DROP_SEQUENCE);
        expect(Object.keys(result.tables).toSorted()).toEqual([
            'activeIssues',
            'indices',
        ]);
        expect(result.shortened).toEqual([]);
    });

    it('fits는 지금까지 뺀 표와 줄인 목록을 받고, 입력 표는 바뀌지 않는다', () => {
        const input = fullTables();
        const seen: { omitted: string[]; shortened: string[] }[] = [];
        fitTablesToBudget(input, (_candidate, omitted, shortened) => {
            seen.push({ omitted: [...omitted], shortened: [...shortened] });
            return omitted.length >= 2;
        });
        expect(seen[0]).toEqual({ omitted: [], shortened: [] });
        expect(seen.at(-1)?.omitted).toEqual(['newsDigest', 'released']);
        expect(input).toEqual(fullTables());
    });
});
