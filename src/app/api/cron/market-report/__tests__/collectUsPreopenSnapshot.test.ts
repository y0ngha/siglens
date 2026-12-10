import {
    issueRecord,
    unbriefedIssueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import type { EconomicCalendarEventWithAnalysis } from '@/entities/economy/model';
import type { NextSessionCalendar } from '@/entities/market-calendar/model';
import type { MarketNewsRow } from '@/entities/market-news/model';
import {
    FUTURES_MAX_AGE_MS,
    PREOPEN_FUTURES,
    collectUsPreopenSnapshot,
    type FuturesQuote,
    type PreopenCollectDeps,
    type PreopenCollectInput,
} from '../collectUsPreopenSnapshot';
import { buildExpectationsDisplayFixture } from './fixtures/expectationsDisplay';

/** 2026-12-10 수요일 8:20 ET(EST) — 개장 90분 전 창 안이다. 개장은 14:30 UTC. */
const INPUT: PreopenCollectInput = {
    sessionDate: '2026-12-10',
    earlyClose: false,
    now: new Date('2026-12-10T13:20:11.482Z'),
};

const quote = (price: number, changePct: number | null): FuturesQuote => ({
    price,
    changePct,
    timeIso: '2026-12-10T13:12:00.000Z',
});

const FUTURES = new Map<string, FuturesQuote | null>([
    ['ES=F', quote(6080.2500000001, 0.3012345)],
    ['NQ=F', quote(21650.75, 0.4511111111)],
    ['YM=F', quote(44200, -0.0312)],
    ['RTY=F', quote(2351.9, 0.1999999)],
]);

function event(
    overrides: Partial<EconomicCalendarEventWithAnalysis>
): EconomicCalendarEventWithAnalysis {
    return {
        date: '2026-12-10 13:30:00',
        event: 'Initial Jobless Claims',
        impact: 'High',
        actual: null,
        estimate: 225,
        previous: 224,
        unit: 'K',
        sentiment: null,
        summaryKo: null,
        interpretationKo: null,
        analyzedAt: null,
        ...overrides,
    };
}

const CALENDAR: EconomicCalendarEventWithAnalysis[] = [
    event({}),
    event({ event: 'Low Impact Thing', impact: 'Low' }),
    // 어제 발표(ET 12월 9일)와 내일 발표는 오늘 일정이 아니다.
    event({ event: 'Core CPI MoM', date: '2026-12-09 13:30:00' }),
    event({ event: 'Retail Sales', date: '2026-12-11 13:30:00' }),
    // ET 12월 9일 20:00 = UTC 다음 날 01:00. 오늘(ET 12월 10일) 일정이 아니다.
    event({
        event: 'Fed Speech',
        date: '2026-12-10 01:00:00',
        impact: 'Medium',
    }),
    // ET 12월 10일 19:00은 UTC 12월 11일 00:00 — 오늘 일정이다.
    event({
        event: 'Fed Chair Speech',
        date: '2026-12-11 00:00:00',
        impact: 'Medium',
    }),
];

const SCHEDULE: NextSessionCalendar = {
    date: '2026-12-10',
    earnings: [
        {
            symbol: 'ORCL',
            nameKo: '오라클',
            timing: 'bmo',
            epsEstimated: 1.47,
        },
    ],
    exDividends: [{ symbol: 'XOM', nameKo: '엑슨모빌', amount: 0.99 }],
};

function newsRow(
    index: number,
    publishedAt: string,
    overrides: Partial<MarketNewsRow> = {}
): MarketNewsRow {
    return {
        id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        publishedAt,
        titleEn: `Headline ${index}`,
        titleKo: `헤드라인 ${index}`,
        sentiment: 'neutral',
        category: 'macro',
        bodyKo: null,
        summaryKo: `요약 ${index}`,
        priceImpact: 'low',
        url: `https://example.com/news/${index}`,
        source: 'Reuters',
        bodyEn: null,
        symbol: '__NEWS_GENERAL__',
        tickers: [],
        analyzedAt: new Date('2026-12-10T12:40:00Z'),
        ...overrides,
    };
}

const PREVIOUS_CLOSE = {
    sessionDate: '2026-12-09',
    title: '12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승',
    path: '/market/daily/us/2026-12-09',
};

function makeDeps(
    overrides: Partial<PreopenCollectDeps> = {}
): PreopenCollectDeps {
    return {
        ingestGeneralNews: vi.fn().mockResolvedValue({ status: 'done' }),
        getFuturesQuotes: vi.fn().mockResolvedValue(FUTURES),
        getCalendar: vi.fn().mockResolvedValue(CALENDAR),
        resolveEventLabels: vi.fn().mockResolvedValue({
            'Initial Jobless Claims': '신규 실업수당 청구 건수',
        }),
        loadScheduleCalendar: vi.fn().mockResolvedValue(SCHEDULE),
        listGeneralNews: vi
            .fn()
            .mockResolvedValue([
                newsRow(1, '2026-12-10T12:30:00Z'),
                newsRow(2, '2026-12-10T11:30:00Z'),
            ]),
        readExpectations: vi
            .fn()
            .mockResolvedValue(buildExpectationsDisplayFixture()),
        findPreviousClose: vi.fn().mockResolvedValue(PREVIOUS_CLOSE),
        readActiveIssues: vi.fn().mockResolvedValue([]),
        ...overrides,
    };
}

beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe('collectUsPreopenSnapshot', () => {
    it('모든 소스가 오면 계약대로 모으고 프리마켓만 못 모은 항목으로 남는다', async () => {
        const snapshot = await collectUsPreopenSnapshot(INPUT, makeDeps());

        expect(snapshot).toMatchObject({
            schemaVersion: 1,
            market: 'us',
            kind: 'preopen',
            sessionDate: '2026-12-10',
            earlyClose: false,
            collectedAt: '2026-12-10T13:20:11.482Z',
            missing: ['premarket'],
        });
        expect(snapshot.today.date).toBe('2026-12-10');
    });

    it('선물 네 개를 같은 순서로 읽고 소수 둘째 자리로 반올림한다', async () => {
        const getFuturesQuotes = vi.fn().mockResolvedValue(FUTURES);

        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({ getFuturesQuotes })
        );

        expect(getFuturesQuotes).toHaveBeenCalledWith(
            ['ES=F', 'NQ=F', 'YM=F', 'RTY=F'],
            INPUT.now
        );
        expect(snapshot.futures).toEqual([
            {
                symbol: 'ES=F',
                nameKo: 'S&P 500 선물',
                price: 6080.25,
                changePct: 0.3,
                asOf: '2026-12-10T13:12:00.000Z',
            },
            {
                symbol: 'NQ=F',
                nameKo: '나스닥 100 선물',
                price: 21650.75,
                changePct: 0.45,
                asOf: '2026-12-10T13:12:00.000Z',
            },
            {
                symbol: 'YM=F',
                nameKo: '다우 선물',
                price: 44200,
                changePct: -0.03,
                asOf: '2026-12-10T13:12:00.000Z',
            },
            {
                symbol: 'RTY=F',
                nameKo: '러셀 2000 선물',
                price: 2351.9,
                changePct: 0.2,
                asOf: '2026-12-10T13:12:00.000Z',
            },
        ]);
        expect(PREOPEN_FUTURES.map(future => future.symbol)).toEqual(
            snapshot.futures.map(row => row.symbol)
        );
    });

    describe('선물 시세 걸러내기', () => {
        const collectWith = (overrides: Record<string, FuturesQuote | null>) =>
            collectUsPreopenSnapshot(
                INPUT,
                makeDeps({
                    getFuturesQuotes: vi
                        .fn()
                        .mockResolvedValue(
                            new Map([...FUTURES, ...Object.entries(overrides)])
                        ),
                })
            );

        it('시세가 없거나(null) 가격이 0이거나 전일 대비를 모르는 선물은 행을 빼고 이름을 missing에 적는다', async () => {
            const snapshot = await collectWith({
                'YM=F': null,
                'RTY=F': quote(0, 1),
                'NQ=F': quote(21650.75, null),
            });

            expect(snapshot.futures.map(row => row.symbol)).toEqual(['ES=F']);
            expect(snapshot.missing).toEqual([
                'futuresDow',
                'futuresNdx',
                'futuresRut',
                'premarket',
            ]);
        });

        it('NaN 등락률은 모르는 값으로 본다(0%로 채우지 않는다)', async () => {
            const snapshot = await collectWith({
                'ES=F': quote(6080, Number.NaN),
            });

            expect(snapshot.futures.map(row => row.symbol)).not.toContain(
                'ES=F'
            );
            expect(snapshot.missing).toContain('futuresSpx');
        });

        it('시각이 3시간보다 낡은 시세는 뺀다(경계 3시간은 통과)', async () => {
            const at = (ms: number) => ({
                ...quote(6080, 0.3),
                timeIso: new Date(INPUT.now.getTime() - ms).toISOString(),
            });

            const stale = await collectWith({
                'ES=F': at(FUTURES_MAX_AGE_MS + 1),
            });
            const edge = await collectWith({ 'ES=F': at(FUTURES_MAX_AGE_MS) });

            expect(stale.futures.map(row => row.symbol)).not.toContain('ES=F');
            expect(edge.futures.map(row => row.symbol)).toContain('ES=F');
        });

        it('시각을 모르는(null) 시세는 거르지 않고 읽을 수 없는 시각은 뺀다', async () => {
            const unknown = await collectWith({
                'ES=F': { ...quote(6080, 0.3), timeIso: null },
            });
            const broken = await collectWith({
                'ES=F': { ...quote(6080, 0.3), timeIso: 'not-a-date' },
            });

            expect(unknown.futures[0]).toMatchObject({
                symbol: 'ES=F',
                asOf: null,
            });
            expect(broken.futures.map(row => row.symbol)).not.toContain('ES=F');
        });

        it('선물이 하나도 없으면 던진다(빈 글을 만들지 않는다)', async () => {
            await expect(
                collectUsPreopenSnapshot(
                    INPUT,
                    makeDeps({
                        getFuturesQuotes: vi.fn().mockResolvedValue(new Map()),
                    })
                )
            ).rejects.toThrow('index futures quotes unavailable');
        });
    });

    describe('오늘 일정', () => {
        it('경제지표는 중요도 Medium·High이고 ET 날짜가 오늘인 것만, 발표 전이라도 싣는다', async () => {
            const snapshot = await collectUsPreopenSnapshot(INPUT, makeDeps());

            expect(
                snapshot.today.economic.map(row => [row.event, row.nameKo])
            ).toEqual([
                ['Initial Jobless Claims', '신규 실업수당 청구 건수'],
                // 이름 변환이 없으면 원 이름을 쓴다.
                ['Fed Chair Speech', 'Fed Chair Speech'],
            ]);
            expect(snapshot.today.economic[0]).toMatchObject({
                date: '2026-12-10T13:30:00.000Z',
                actual: null,
                estimate: 225,
                previous: 224,
                unit: 'K',
            });
        });

        it('이름 변환을 못 읽어도 원 이름으로 일정을 싣는다', async () => {
            const snapshot = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({
                    resolveEventLabels: vi
                        .fn()
                        .mockRejectedValue(new Error('labels down')),
                })
            );

            expect(snapshot.today.economic[0]?.nameKo).toBe(
                'Initial Jobless Claims'
            );
        });

        it('실적·배당락은 오늘(세션 날짜)의 일정을 읽는다', async () => {
            const loadScheduleCalendar = vi.fn().mockResolvedValue(SCHEDULE);

            const snapshot = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({ loadScheduleCalendar })
            );

            expect(loadScheduleCalendar).toHaveBeenCalledWith('2026-12-10');
            expect(snapshot.today.earnings).toEqual(SCHEDULE.earnings);
            expect(snapshot.today.exDividends).toEqual(SCHEDULE.exDividends);
            expect(snapshot.missing).not.toContain('earnings');
        });

        it('bmo가 하나도 확정되지 않았고 조회한 행에 시점을 모르는 종목이 있으면 earnings를 못 모은 항목으로 남긴다', async () => {
            const snapshot = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({
                    loadScheduleCalendar: vi.fn().mockResolvedValue({
                        ...SCHEDULE,
                        earnings: [
                            {
                                symbol: 'AMC1',
                                nameKo: '장후',
                                timing: 'amc',
                                epsEstimated: 1,
                            },
                            {
                                symbol: 'LULU',
                                nameKo: '룰루레몬',
                                timing: null,
                                epsEstimated: 5.1,
                            },
                        ],
                    }),
                })
            );

            expect(snapshot.missing).toContain('earnings');
            // 화면 표는 시점 미정으로 보여 줄 수 있어 스냅샷에는 남긴다.
            expect(snapshot.today.earnings).toHaveLength(2);
        });

        it('bmo가 하나라도 확정됐으면 시점을 모르는 행이 있어도 earnings는 빠지지 않은 것이다', async () => {
            const snapshot = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({
                    loadScheduleCalendar: vi.fn().mockResolvedValue({
                        ...SCHEDULE,
                        earnings: [
                            ...(SCHEDULE.earnings ?? []),
                            {
                                symbol: 'LULU',
                                nameKo: '룰루레몬',
                                timing: null,
                                epsEstimated: 5.1,
                            },
                        ],
                    }),
                })
            );

            expect(snapshot.missing).not.toContain('earnings');
        });

        it('운영 모양: 주요 15건 중 10건만 조회하고 한도 밖 5건이 null이면 earnings는 빠지지 않은 것이다', async () => {
            const looked = Array.from({ length: 10 }, (_, index) => ({
                symbol: `L${index}`,
                nameKo: `조회${index}`,
                timing: index === 0 ? ('bmo' as const) : ('amc' as const),
                epsEstimated: 1,
            }));
            const beyond = Array.from({ length: 5 }, (_, index) => ({
                symbol: `B${index}`,
                nameKo: `한도밖${index}`,
                timing: null,
                epsEstimated: 1,
            }));
            const beyondOnly = looked.map(row => ({
                ...row,
                timing: 'amc' as const,
            }));

            const withBmo = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({
                    loadScheduleCalendar: vi.fn().mockResolvedValue({
                        ...SCHEDULE,
                        earnings: [...looked, ...beyond],
                    }),
                })
            );
            const noBmo = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({
                    loadScheduleCalendar: vi.fn().mockResolvedValue({
                        ...SCHEDULE,
                        earnings: [...beyondOnly, ...beyond],
                    }),
                })
            );

            expect(withBmo.missing).not.toContain('earnings');
            expect(noBmo.missing).not.toContain('earnings');
        });

        it('일정 조회가 던지면 빈 목록으로 싣고 earnings·exDividends를 못 모은 항목으로 적는다', async () => {
            const snapshot = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({
                    loadScheduleCalendar: vi
                        .fn()
                        .mockRejectedValue(new Error('fmp down')),
                })
            );

            expect(snapshot.today.earnings).toEqual([]);
            expect(snapshot.today.exDividends).toEqual([]);
            expect(snapshot.missing).toEqual([
                'earnings',
                'exDividends',
                'premarket',
            ]);
        });

        it('경제 캘린더를 못 읽으면 economic을 못 모은 항목으로 적고, 비어 있어도 같다', async () => {
            const thrown = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({
                    getCalendar: vi.fn().mockRejectedValue(new Error('db')),
                })
            );
            const empty = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({ getCalendar: vi.fn().mockResolvedValue([]) })
            );

            expect(thrown.missing).toContain('economic');
            expect(empty.missing).toContain('economic');
            expect(thrown.today.economic).toEqual([]);
        });
    });

    describe('뉴스', () => {
        it('전 거래일 마감(16:00 ET) 뒤부터 지금까지의 분석된 기사만 최신순으로 싣는다', async () => {
            const snapshot = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({
                    listGeneralNews: vi.fn().mockResolvedValue([
                        newsRow(1, '2026-12-10T12:30:00Z'),
                        newsRow(2, '2026-12-10T05:00:00Z'),
                        // 마감(21:00 UTC) 바로 뒤.
                        newsRow(3, '2026-12-09T21:00:01Z'),
                        // 마감 전 기사는 간밤의 재료가 아니다.
                        newsRow(4, '2026-12-09T20:59:59Z'),
                        // 아직 오지 않은 시각.
                        newsRow(5, '2026-12-10T13:30:00Z'),
                        // 분석 전.
                        newsRow(6, '2026-12-10T10:00:00Z', {
                            analyzedAt: null,
                        }),
                    ]),
                })
            );

            expect(snapshot.news.map(item => item.titleKo)).toEqual([
                '헤드라인 1',
                '헤드라인 2',
                '헤드라인 3',
            ]);
            expect(snapshot.news.map(item => item.id)).toEqual([
                'news-1',
                'news-2',
                'news-3',
            ]);
        });

        it('기사가 없으면 news를 못 모은 항목으로 적고, 읽기가 던져도 글은 나간다', async () => {
            const empty = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({ listGeneralNews: vi.fn().mockResolvedValue([]) })
            );
            const thrown = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({
                    listGeneralNews: vi.fn().mockRejectedValue(new Error('db')),
                })
            );

            expect(empty.missing).toContain('news');
            expect(thrown.missing).toContain('news');
            expect(thrown.news).toEqual([]);
        });

        it('적재가 실패해도 DB에 있는 기사로 계속한다', async () => {
            const snapshot = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({
                    ingestGeneralNews: vi
                        .fn()
                        .mockRejectedValue(new Error('ingest down')),
                })
            );

            expect(snapshot.news).toHaveLength(2);
        });
    });

    describe('시장 기대', () => {
        it('시장 기대 화면과 같은 모델에서 다음 FOMC와 CPI·고용 줄을 뽑아 싣는다', async () => {
            const readExpectations = vi
                .fn()
                .mockResolvedValue(buildExpectationsDisplayFixture());

            const snapshot = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({ readExpectations })
            );

            expect(readExpectations).toHaveBeenCalledWith(INPUT.now);
            expect(snapshot.expectations?.rows.length).toBeGreaterThan(0);
        });

        it('못 읽으면 null이고 expectations를 못 모은 항목으로 적는다', async () => {
            const snapshot = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({
                    readExpectations: vi
                        .fn()
                        .mockRejectedValue(new Error('redis down')),
                })
            );

            expect(snapshot.expectations).toBeNull();
            expect(snapshot.missing).toContain('expectations');
        });
    });

    describe('전 거래일 마감 글', () => {
        it('바로 앞 거래일의 글이면 제목과 경로를 싣는다', async () => {
            const snapshot = await collectUsPreopenSnapshot(INPUT, makeDeps());

            expect(snapshot.previousClose).toEqual(PREVIOUS_CLOSE);
        });

        it('며칠 전 글을 전 거래일이라고 부르지 않는다(그날 마감 글이 실패했다)', async () => {
            const snapshot = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({
                    findPreviousClose: vi.fn().mockResolvedValue({
                        ...PREVIOUS_CLOSE,
                        sessionDate: '2026-12-08',
                        path: '/market/daily/us/2026-12-08',
                    }),
                })
            );

            expect(snapshot.previousClose).toBeNull();
        });

        it('월요일의 전 거래일은 금요일이다(주말을 건너뛴다)', async () => {
            const snapshot = await collectUsPreopenSnapshot(
                {
                    sessionDate: '2026-12-14',
                    earlyClose: false,
                    now: new Date('2026-12-14T13:20:00.000Z'),
                },
                makeDeps({
                    findPreviousClose: vi.fn().mockResolvedValue({
                        ...PREVIOUS_CLOSE,
                        sessionDate: '2026-12-11',
                        path: '/market/daily/us/2026-12-11',
                    }),
                    getFuturesQuotes: vi.fn().mockResolvedValue(
                        new Map(
                            [...FUTURES].map(([symbol, value]) => [
                                symbol,
                                value === null
                                    ? null
                                    : {
                                          ...value,
                                          timeIso: '2026-12-14T13:12:00.000Z',
                                      },
                            ])
                        )
                    ),
                })
            );

            expect(snapshot.previousClose?.sessionDate).toBe('2026-12-11');
        });

        it('없거나 읽다 던지면 null이고 못 모은 항목으로 적지 않는다(선택 재료다)', async () => {
            const none = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({ findPreviousClose: vi.fn().mockResolvedValue(null) })
            );
            const thrown = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({
                    findPreviousClose: vi
                        .fn()
                        .mockRejectedValue(new Error('db')),
                })
            );

            expect(none.previousClose).toBeNull();
            expect(thrown.previousClose).toBeNull();
            expect(thrown.missing).toEqual(['premarket']);
        });
    });

    describe('주요 이슈(선택 필드)', () => {
        it('활성 공개 이슈를 제목, 한 줄 요약, 주제, 첫 보도 시각으로 박제한다', async () => {
            const readActiveIssues = vi.fn().mockResolvedValue([
                issueRecord({
                    slug: 'fomc-20261209',
                    titleKo: '연준 결정을 앞두고 있어요',
                    summaryKo: '시장이 동결을 점쳐요. 두 번째 문장이에요.',
                    topic: 'monetary_policy',
                    firstSeen: new Date('2026-12-08T13:00:00.000Z'),
                }),
            ]);

            const snapshot = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({ readActiveIssues })
            );

            expect(readActiveIssues).toHaveBeenCalledWith(INPUT.now);
            expect(snapshot.activeIssues).toEqual([
                {
                    slug: 'fomc-20261209',
                    title: '연준 결정을 앞두고 있어요',
                    summary: '시장이 동결을 점쳐요.',
                    topic: 'monetary_policy',
                    firstSeenAt: '2026-12-08T13:00:00.000Z',
                },
            ]);
        });

        it('이슈가 없으면 필드가 없다(빈 배열을 저장하지 않는다)', async () => {
            const snapshot = await collectUsPreopenSnapshot(INPUT, makeDeps());

            expect('activeIssues' in snapshot).toBe(false);
            expect(snapshot.missing).toEqual(['premarket']);
        });

        it('읽기에 실패해도 글을 막지 않고 필드 없이, missing에도 적지 않고 나간다', async () => {
            const snapshot = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({
                    readActiveIssues: vi
                        .fn()
                        .mockRejectedValue(new Error('db down')),
                })
            );

            expect('activeIssues' in snapshot).toBe(false);
            expect(snapshot.missing).toEqual(['premarket']);
        });

        it('저장소가 미검증 이슈를 섞어 줘도 싣지 않는다', async () => {
            const snapshot = await collectUsPreopenSnapshot(
                INPUT,
                makeDeps({
                    readActiveIssues: vi
                        .fn()
                        .mockResolvedValue([unbriefedIssueRecord()]),
                })
            );

            expect('activeIssues' in snapshot).toBe(false);
        });
    });
});
