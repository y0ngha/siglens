import {
    issueRecord,
    unbriefedIssueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import type { EconomicCalendarEventWithAnalysis } from '@/entities/economy/model';
import type { NextSessionCalendar } from '@/entities/market-calendar/model';
import type { MarketNewsRow } from '@/entities/market-news/model';
import {
    FUTURES_MAX_AGE_MS,
    PREMARKET_CANDIDATES,
    PREMARKET_MAX_AGE_MS,
    PREMARKET_MOVER_LIMIT,
    PREMARKET_MOVER_MIN_PCT,
    PREOPEN_FUTURES,
    collectUsPreopenSnapshot,
    type FuturesQuote,
    type PremarketQuoteRead,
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
        // 기본은 프리마켓 시세를 못 읽은 상태(빈 맵)다. 특징 종목 테스트가 값을 넣는다.
        getPremarketQuotes: vi.fn().mockResolvedValue(new Map()),
        readPreviousClose: vi.fn().mockResolvedValue(null),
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

describe('collectUsPreopenSnapshot: 프리마켓 특징 종목', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    const premarket = (
        price: number,
        changePct: number
    ): PremarketQuoteRead => ({
        price,
        changePct,
        tradedAt: '2026-12-10T13:15:00.000Z',
    });

    function quotesOf(
        entries: readonly [string, PremarketQuoteRead | null][]
    ): Map<string, PremarketQuoteRead | null> {
        return new Map(entries);
    }

    it('기준 이상 움직인 종목만 큰 순서로 싣고, 시세를 읽었으니 premarket은 missing이 아니다', async () => {
        const getPremarketQuotes = vi.fn().mockResolvedValue(
            quotesOf([
                ['NVDA', premarket(140.126, -3.4567)],
                ['AAPL', premarket(250, 0.5)],
                ['TSLA', premarket(400.5, 5.01)],
                ['MSFT', premarket(430, PREMARKET_MOVER_MIN_PCT)],
            ])
        );

        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({ getPremarketQuotes })
        );

        expect(snapshot.premarketMovers).toEqual([
            {
                symbol: 'TSLA',
                nameKo: '테슬라',
                price: 400.5,
                changePct: 5.01,
                asOf: '2026-12-10T13:15:00.000Z',
            },
            {
                symbol: 'NVDA',
                nameKo: '엔비디아',
                price: 140.13,
                changePct: -3.46,
                asOf: '2026-12-10T13:15:00.000Z',
            },
            {
                symbol: 'MSFT',
                nameKo: '마이크로소프트',
                price: 430,
                changePct: PREMARKET_MOVER_MIN_PCT,
                asOf: '2026-12-10T13:15:00.000Z',
            },
        ]);
        expect(snapshot.missing).not.toContain('premarket');
    });

    it(`최대 ${PREMARKET_MOVER_LIMIT}개까지만 싣는다`, async () => {
        const getPremarketQuotes = vi
            .fn()
            .mockResolvedValue(
                quotesOf(
                    PREMARKET_CANDIDATES.slice(0, 8).map((candidate, index) => [
                        candidate.symbol,
                        premarket(100, 3 + index),
                    ])
                )
            );

        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({ getPremarketQuotes })
        );

        expect(snapshot.premarketMovers).toHaveLength(PREMARKET_MOVER_LIMIT);
        expect(snapshot.premarketMovers?.[0]?.changePct).toBe(10);
    });

    it('체결이 90분보다 오래됐거나 시각을 못 읽으면 특징 종목에서 빼되 시세는 읽은 것이다', async () => {
        const at = (offsetMs: number): string =>
            new Date(INPUT.now.getTime() - offsetMs).toISOString();
        const getPremarketQuotes = vi.fn().mockResolvedValue(
            quotesOf([
                [
                    'TSLA',
                    {
                        ...premarket(400, 5),
                        tradedAt: at(PREMARKET_MAX_AGE_MS),
                    },
                ],
                [
                    'NVDA',
                    {
                        ...premarket(140, -4),
                        tradedAt: at(PREMARKET_MAX_AGE_MS + 1),
                    },
                ],
                ['AAPL', { ...premarket(250, 6), tradedAt: 'not-a-date' }],
                ['MSFT', { ...premarket(430, 3), tradedAt: at(-60_000) }],
            ])
        );

        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({ getPremarketQuotes })
        );

        expect(snapshot.premarketMovers?.map(row => row.symbol)).toEqual([
            'TSLA',
            'MSFT',
        ]);
        expect(snapshot.missing).not.toContain('premarket');
    });

    it('읽은 체결이 전부 낡았으면 필드는 없고 missing도 아니다', async () => {
        const getPremarketQuotes = vi.fn().mockResolvedValue(
            quotesOf([
                [
                    'TSLA',
                    {
                        ...premarket(400, 5),
                        tradedAt: '2026-12-09T21:00:00.000Z',
                    },
                ],
            ])
        );

        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({ getPremarketQuotes })
        );

        expect('premarketMovers' in snapshot).toBe(false);
        expect(snapshot.missing).not.toContain('premarket');
    });

    it('시세는 읽었지만 기준을 넘은 종목이 없으면 필드는 없고 missing도 아니다', async () => {
        const getPremarketQuotes = vi
            .fn()
            .mockResolvedValue(quotesOf([['AAPL', premarket(250, 0.4)]]));

        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({ getPremarketQuotes })
        );

        expect('premarketMovers' in snapshot).toBe(false);
        expect(snapshot.missing).not.toContain('premarket');
    });

    it('시세를 하나도 못 읽으면 premarket이 missing이고 필드가 없다', async () => {
        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({
                getPremarketQuotes: vi
                    .fn()
                    .mockResolvedValue(quotesOf([['AAPL', null]])),
            })
        );

        expect('premarketMovers' in snapshot).toBe(false);
        expect(snapshot.missing).toContain('premarket');
    });

    it('시세 조회가 던져도 글을 막지 않고 premarket을 missing에 적는다', async () => {
        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({
                getPremarketQuotes: vi.fn().mockRejectedValue(new Error('x')),
            })
        );

        expect('premarketMovers' in snapshot).toBe(false);
        expect(snapshot.missing).toContain('premarket');
    });

    it('그날 장 시작 전 실적 종목(ORCL)도 후보에 더하고, 같은 심볼을 두 번 묻지 않는다', async () => {
        const asked: string[][] = [];
        const getPremarketQuotes = vi.fn(async (symbols: readonly string[]) => {
            asked.push([...symbols]);
            return new Map<string, PremarketQuoteRead | null>();
        });

        await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({
                getPremarketQuotes,
                loadScheduleCalendar: vi.fn().mockResolvedValue({
                    date: '2026-12-10',
                    earnings: [
                        {
                            symbol: 'ADBE',
                            nameKo: '어도비',
                            timing: 'bmo',
                            epsEstimated: 4.5,
                        },
                        {
                            symbol: 'AAPL',
                            nameKo: '애플',
                            timing: 'bmo',
                            epsEstimated: 1,
                        },
                        {
                            symbol: 'ZZZ',
                            nameKo: '장후',
                            timing: 'amc',
                            epsEstimated: 1,
                        },
                    ],
                    exDividends: [],
                }),
            })
        );

        expect(asked).toHaveLength(1);
        const symbols = asked.flat();
        expect(symbols).toContain('ADBE');
        expect(symbols).not.toContain('ZZZ');
        expect(symbols.filter(symbol => symbol === 'AAPL')).toHaveLength(1);
    });

    it('실적 종목이 크게 움직이면 그 이름으로 싣는다', async () => {
        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({
                getPremarketQuotes: vi
                    .fn()
                    .mockResolvedValue(
                        quotesOf([['ADBE', premarket(500, -8.2)]])
                    ),
                loadScheduleCalendar: vi.fn().mockResolvedValue({
                    date: '2026-12-10',
                    earnings: [
                        {
                            symbol: 'ADBE',
                            nameKo: '어도비',
                            timing: 'bmo',
                            epsEstimated: 4.5,
                        },
                    ],
                    exDividends: [],
                }),
            })
        );

        expect(snapshot.premarketMovers?.[0]).toMatchObject({
            symbol: 'ADBE',
            nameKo: '어도비',
            changePct: -8.2,
        });
    });
});

const ORCL_OUTCOME = {
    symbol: 'ORCL',
    nameKo: '오라클',
    timing: 'amc' as const,
    epsActual: 1.23,
    epsEstimated: 1.1,
    revenueActual: 12_300_000_000,
    revenueEstimated: 12_000_000_000,
    reaction: { session: 'pre-market' as const, changePct: 3.2 },
};

describe('collectUsPreopenSnapshot: 밤사이 실적·발언', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('전 거래일 발표분과 오늘 이미 나온 실적을 시점 구분 없이 preopen 모드로 읽어 싣는다', async () => {
        const readEarningsOutcomes = vi.fn().mockResolvedValue([ORCL_OUTCOME]);

        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({ readEarningsOutcomes })
        );

        expect(snapshot.overnightEarnings).toEqual([ORCL_OUTCOME]);
        expect(readEarningsOutcomes).toHaveBeenCalledWith({
            slices: [{ date: '2026-12-09' }, { date: '2026-12-10' }],
            mode: 'preopen',
            now: INPUT.now,
        });
    });

    it('실적 읽기가 실패하면 필드를 빼고 missing에 적는다', async () => {
        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({
                readEarningsOutcomes: vi.fn().mockRejectedValue(new Error('x')),
            })
        );

        expect('overnightEarnings' in snapshot).toBe(false);
        expect(snapshot.missing).toContain('overnightEarnings');
    });

    it('전 거래일 마감 뒤(21:00 UTC)부터의 발언만 싣는다', async () => {
        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({
                listGeneralNews: vi.fn().mockResolvedValue([
                    newsRow(1, '2026-12-09T21:00:00Z', {
                        titleEn: 'Trump says tariffs on China will rise',
                        summaryKo: '트럼프 대통령이 관세를 말했어요.',
                        url: 'https://example.com/news/in',
                    }),
                    newsRow(2, '2026-12-09T20:59:59Z', {
                        titleEn: 'Trump says tariffs on Mexico will rise',
                        url: 'https://example.com/news/out',
                    }),
                ]),
            })
        );

        expect(
            snapshot.remarks?.map(remark => remark.items.map(i => i.sourceId))
        ).toEqual([['news-1']]);
    });
});

describe('collectUsPreopenSnapshot: 밤사이 실적·발언', () => {
    const WALLER_ROW = newsRow(9, '2026-12-10T10:00:00Z', {
        titleEn: 'Fed Waller says rates can fall',
        summaryKo: '월러 이사가 금리를 말했어요.',
    });

    it('밤사이 실적은 전 거래일과 오늘 일정으로 장 시작 전 모드로 읽어 싣는다', async () => {
        const outcomes = [
            {
                symbol: 'ORCL',
                nameKo: '오라클',
                timing: 'amc' as const,
                epsActual: 1.2,
                epsEstimated: 1.1,
                revenueActual: null,
                revenueEstimated: null,
                reaction: null,
            },
        ];
        const readEarningsOutcomes = vi.fn().mockResolvedValue(outcomes);

        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({ readEarningsOutcomes })
        );

        expect(readEarningsOutcomes).toHaveBeenCalledWith({
            slices: [{ date: '2026-12-09' }, { date: '2026-12-10' }],
            mode: 'preopen',
            now: INPUT.now,
        });
        expect(snapshot.overnightEarnings).toEqual(outcomes);
    });

    it('실적 결과가 비면 필드를 싣지 않는다', async () => {
        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({ readEarningsOutcomes: vi.fn().mockResolvedValue([]) })
        );

        expect('overnightEarnings' in snapshot).toBe(false);
    });

    it('전 거래일 일정의 연설 인물도 발언 대상이다', async () => {
        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({
                getCalendar: vi.fn().mockResolvedValue([
                    event({
                        event: 'Fed Waller Speech',
                        date: '2026-12-09 15:00:00',
                    }),
                ]),
                listGeneralNews: vi.fn().mockResolvedValue([WALLER_ROW]),
            })
        );

        expect(snapshot.remarks?.map(remark => remark.speaker)).toEqual([
            '월러',
        ]);
    });

    it('한국어 네이버 뉴스의 연준 의장 발언도 발언 요지에 싣고 missing에는 영향이 없다', async () => {
        const naver = newsRow(9, '2026-12-10T10:00:00Z', {
            source: 'Naver News',
            titleEn:
                '워시 연준 의장 "주가 등락에 집중하지 않아"…월가 기대 약화',
            titleKo:
                '워시 연준 의장 "주가 등락에 집중하지 않아"…월가 기대 약화',
            summaryKo: null,
            url: 'https://www.polinews.co.kr/news/articleView.html?idxno=1',
            symbol: '__NEWS_KR__',
        });
        const base = await collectUsPreopenSnapshot(INPUT, makeDeps());
        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({ listKrNews: vi.fn().mockResolvedValue([naver]) })
        );

        expect(snapshot.remarks?.map(remark => remark.speaker)).toEqual([
            '워시',
        ]);
        expect(snapshot.missing).toEqual(base.missing);
    });

    it('한국어 뉴스 읽기가 주입되지 않았으면 읽지 않고 오류도 남기지 않는다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});

        await collectUsPreopenSnapshot(INPUT, makeDeps());

        expect(error).not.toHaveBeenCalled();
        error.mockRestore();
    });

    it('한국어 뉴스를 못 읽어도 글은 계속되고 missing에 적지 않는다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const base = await collectUsPreopenSnapshot(INPUT, makeDeps());
        error.mockClear();
        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({ listKrNews: vi.fn().mockRejectedValue(new Error('db')) })
        );

        expect(snapshot.missing).toEqual(base.missing);
        expect(error).toHaveBeenCalledTimes(1);
        error.mockRestore();
    });

    it('연준 공식 발언(RSS) 행도 발언 요지에 싣고 missing에는 영향이 없다', async () => {
        const official = newsRow(10, '2026-12-10T10:00:00Z', {
            source: 'Federal Reserve',
            titleEn:
                "Fed's Warsh: Economic Outlook (speech at the Economic Club of New York)",
            titleKo: null,
            summaryKo: null,
            url: 'https://www.federalreserve.gov/newsevents/speech/warsh20261209a.htm',
            symbol: '__FED_REMARKS__',
        });
        const base = await collectUsPreopenSnapshot(INPUT, makeDeps());
        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({ listFedRemarks: vi.fn().mockResolvedValue([official]) })
        );

        expect(snapshot.remarks?.map(remark => remark.speaker)).toEqual([
            '워시',
        ]);
        expect(snapshot.missing).toEqual(base.missing);
    });

    it('연준 공식 발언 읽기가 주입되지 않았으면 읽지 않고, 못 읽어도 missing에 적지 않는다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const base = await collectUsPreopenSnapshot(INPUT, makeDeps());
        expect(error).not.toHaveBeenCalled();

        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({
                listFedRemarks: vi.fn().mockRejectedValue(new Error('rss')),
            })
        );
        expect(snapshot.missing).toEqual(base.missing);
        expect(error).toHaveBeenCalledTimes(1);
        error.mockRestore();
    });

    it('이틀 전 일정의 연설 인물은 발언 대상이 아니고, 발언 기사가 없으면 필드가 없다', async () => {
        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({
                getCalendar: vi.fn().mockResolvedValue([
                    event({
                        event: 'Fed Waller Speech',
                        date: '2026-12-08 15:00:00',
                    }),
                ]),
                listGeneralNews: vi.fn().mockResolvedValue([WALLER_ROW]),
            })
        );

        expect('remarks' in snapshot).toBe(false);
    });
});

describe('collectUsPreopenSnapshot: 선물 등락률 검산', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('직전 일봉과 어긋난 선물은 빼고 missing에 적는다', async () => {
        const quotes = await makeDeps().getFuturesQuotes([], new Date());
        const readPreviousClose = vi.fn(async (symbol: string) => {
            const quote = quotes.get(symbol);
            const implied =
                (quote?.price ?? 0) / (1 + (quote?.changePct ?? 0) / 100);
            return {
                date: '2026-12-09',
                close: symbol === 'NQ=F' ? implied * 1.01 : implied,
            };
        });

        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({ readPreviousClose })
        );

        expect(snapshot.futures.map(row => row.symbol)).toEqual([
            'ES=F',
            'YM=F',
            'RTY=F',
        ]);
        expect(snapshot.missing).toContain('futuresNdx');
        expect(readPreviousClose).toHaveBeenCalledWith('ES=F', '2026-12-10');
    });
});
