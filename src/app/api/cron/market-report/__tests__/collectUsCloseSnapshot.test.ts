import type {
    MarketQuote,
    MarketSummaryData,
    NewsAnalysisResponse,
} from '@y0ngha/siglens-core';
import type { FreshTreasuryRates } from '@/entities/economy/api/treasuryRatesCache';
import type { EconomicCalendarEventWithAnalysis } from '@/entities/economy/model';
import type { SnapshotTreasury } from '@/entities/market-article/model';
import type { NextSessionCalendar } from '@/entities/market-calendar/model';
import type { MarketNewsRow } from '@/entities/market-news/model';
import {
    SNAPSHOT_NEWS_LIMIT,
    collectUsCloseSnapshot,
    type CollectDeps,
    type CollectInput,
} from '../collectUsCloseSnapshot';

// 2026-12-09 (수) 장 마감은 21:00 UTC(EST). 글은 21:24 UTC에 쓴다. 다음 거래일은 12월 10일.
const CLOSE_MS = Date.parse('2026-12-09T21:00:00Z');
const INPUT: CollectInput = {
    sessionDate: '2026-12-09',
    earlyClose: false,
    closeAtMs: CLOSE_MS,
    now: new Date('2026-12-09T21:24:11.482Z'),
};

const SUMMARY: MarketSummaryData = {
    indices: [
        {
            symbol: 'GSPC',
            fmpSymbol: '^GSPC',
            displayName: 'S&P 500',
            koreanName: '미국 대형주 500',
            price: 6071.1700000000001,
            changesPercentage: 0.0312000000000001,
        },
        {
            symbol: 'RUT',
            fmpSymbol: '^RUT',
            displayName: 'Russell 2000',
            koreanName: '러셀 2000',
            price: 2343.5699999999997,
            changesPercentage: 0.7821428571428571,
        },
    ],
    sectors: [
        {
            symbol: 'XLK',
            sectorName: 'Technology',
            koreanName: '기술',
            price: 241.8,
            changesPercentage: 0.4511111111111111,
        },
        {
            symbol: 'XLE',
            sectorName: 'Energy',
            koreanName: '에너지',
            price: 94.12,
            changesPercentage: -0.9127450980392157,
        },
    ],
};

const GOLD: MarketQuote = {
    symbol: 'GCUSD',
    price: 4021.3,
    changesPercentage: 0.6199999,
    name: 'Gold',
    timestamp: Date.parse('2026-12-09T21:10:00Z') / 1000,
};

const FRESH_TREASURY: FreshTreasuryRates = {
    treasury: { date: '2026-12-09', year2: 4.12, year10: 4.38 },
    fetchedAt: '2026-12-09T21:20:00.000Z',
    source: 'us-treasury',
    officialAvailable: true,
};

const PREVIOUS_TREASURY: SnapshotTreasury = {
    asOf: '2026-12-08',
    year2: 4.15,
    year10: 4.4,
    prevYear2: null,
    prevYear10: null,
    source: 'us-treasury',
};

function event(
    overrides: Partial<EconomicCalendarEventWithAnalysis>
): EconomicCalendarEventWithAnalysis {
    return {
        date: '2026-12-09 13:30:00',
        event: 'Core CPI MoM',
        impact: 'High',
        actual: 0.3,
        estimate: 0.28,
        previous: 0.26,
        unit: '%',
        sentiment: null,
        summaryKo: null,
        interpretationKo: '예상보다 조금 높게 나왔어요.',
        analyzedAt: null,
        ...overrides,
    };
}

const CALENDAR: EconomicCalendarEventWithAnalysis[] = [
    event({}),
    event({ event: 'Low Impact Thing', impact: 'Low' }),
    event({ event: 'Not Released Yet', actual: null }),
    // ET 12월 9일 20:00 — UTC로는 다음 날이지만 같은 세션이다.
    event({
        event: 'Fed Speech',
        date: '2026-12-10 01:00:00',
        impact: 'Medium',
    }),
    // 다음 세션(ET 12월 10일 08:30).
    event({
        event: 'Initial Jobless Claims',
        date: '2026-12-10 13:30:00',
        impact: 'Medium',
        actual: null,
        estimate: 215,
        previous: 210,
        unit: 'K',
    }),
    // 그 다음 날은 다음 세션이 아니다.
    event({ event: 'Retail Sales', date: '2026-12-11 13:30:00', actual: null }),
];

const NEXT: NextSessionCalendar = {
    date: '2026-12-10',
    earnings: [
        {
            symbol: 'COST',
            nameKo: '코스트코',
            timing: 'amc',
            epsEstimated: 4.95,
        },
    ],
    exDividends: [{ symbol: 'OXY', nameKo: '옥시덴탈', amount: 0.24 }],
};

function newsRow(
    index: number,
    overrides: Partial<MarketNewsRow> = {}
): MarketNewsRow {
    return {
        id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        publishedAt: new Date(
            Date.parse('2026-12-09T20:30:00Z') - index * 60_000
        ).toISOString(),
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
        analyzedAt: new Date('2026-12-09T20:40:00Z'),
        ...overrides,
    };
}

const BRIEFING = {
    briefing: { summary: '대형주는 보합, 소형주는 강세예요.' },
    generatedAt: '2026-12-09T21:05:00.000Z',
} as unknown as Awaited<ReturnType<CollectDeps['readBriefing']>>;

const DIGEST: NewsAnalysisResponse = {
    currentDriverKo: '물가 지표와 금리 기대',
    keyEventsKo: ['근원 CPI 발표'],
    upcomingEventsKo: [],
    overallSentiment: 'neutral',
};

function makeDeps(overrides: Partial<CollectDeps> = {}): CollectDeps {
    return {
        ingestGeneralNews: vi.fn().mockResolvedValue({ status: 'done' }),
        getMarketSummary: vi.fn().mockResolvedValue(SUMMARY),
        getQuote: vi.fn().mockResolvedValue(GOLD),
        getTreasury: vi.fn().mockResolvedValue(FRESH_TREASURY),
        loadPreviousTreasury: vi.fn().mockResolvedValue(PREVIOUS_TREASURY),
        getCalendar: vi.fn().mockResolvedValue(CALENDAR),
        resolveEventLabels: vi.fn().mockResolvedValue({
            'Core CPI MoM': '근원 소비자물가지수(전월 대비)',
        }),
        loadNextSessionCalendar: vi.fn().mockResolvedValue(NEXT),
        readBriefing: vi.fn().mockResolvedValue(BRIEFING),
        readDigest: vi.fn().mockResolvedValue(DIGEST),
        listGeneralNews: vi
            .fn()
            .mockResolvedValue([newsRow(1), newsRow(2), newsRow(3)]),
        ...overrides,
    };
}

describe('collectUsCloseSnapshot', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('모든 소스가 오면 스냅샷 계약대로 모은다', async () => {
        const snapshot = await collectUsCloseSnapshot(INPUT, makeDeps());

        expect(snapshot).toMatchObject({
            schemaVersion: 1,
            market: 'us',
            kind: 'close',
            sessionDate: '2026-12-09',
            earlyClose: false,
            collectedAt: '2026-12-09T21:24:11.482Z',
            missing: [],
        });
    });

    it('지수와 섹터는 소수 둘째 자리로 반올림하고 한글명을 쓴다', async () => {
        const snapshot = await collectUsCloseSnapshot(INPUT, makeDeps());

        expect({
            indices: snapshot.indices,
            sector: snapshot.sectors[1],
        }).toEqual({
            indices: [
                {
                    symbol: 'GSPC',
                    nameKo: '미국 대형주 500',
                    price: 6071.17,
                    changePct: 0.03,
                    asOf: null,
                },
                {
                    symbol: 'RUT',
                    nameKo: '러셀 2000',
                    price: 2343.57,
                    changePct: 0.78,
                    asOf: null,
                },
            ],
            sector: {
                symbol: 'XLE',
                nameKo: '에너지',
                price: 94.12,
                changePct: -0.91,
                asOf: null,
            },
        });
    });

    it('금 시세는 공급자 시각을 asOf로 싣는다', async () => {
        const deps = makeDeps();
        const snapshot = await collectUsCloseSnapshot(INPUT, deps);

        expect({
            assets: snapshot.assets,
            symbolAsked: vi.mocked(deps.getQuote).mock.calls.map(([s]) => s),
        }).toEqual({
            assets: [
                {
                    symbol: 'GCUSD',
                    nameKo: '금',
                    price: 4021.3,
                    changePct: 0.62,
                    asOf: '2026-12-09T21:10:00.000Z',
                },
            ],
            symbolAsked: ['GCUSD'],
        });
    });

    it('마감보다 앞선 금 시세는 싣지 않고 missing에 적는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                getQuote: vi.fn().mockResolvedValue({
                    ...GOLD,
                    timestamp: Date.parse('2026-12-09T20:59:00Z') / 1000,
                }),
            })
        );

        expect({ assets: snapshot.assets, missing: snapshot.missing }).toEqual({
            assets: [],
            missing: ['gold'],
        });
    });

    it('금 시세를 못 받으면(null) missing에 적는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ getQuote: vi.fn().mockResolvedValue(null) })
        );

        expect(snapshot.missing).toEqual(['gold']);
    });

    it('시세를 못 읽은 지수(0)는 표에서 빼고 missing에 적는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                getMarketSummary: vi.fn().mockResolvedValue({
                    ...SUMMARY,
                    indices: [
                        SUMMARY.indices[0],
                        {
                            ...SUMMARY.indices[1],
                            price: 0,
                            changesPercentage: 0,
                        },
                    ],
                }),
            })
        );

        expect({
            symbols: snapshot.indices.map(row => row.symbol),
            missing: snapshot.missing,
        }).toEqual({ symbols: ['GSPC'], missing: ['indices'] });
    });

    it('지수 시세가 하나도 없으면 던진다', async () => {
        const deps = makeDeps({
            getMarketSummary: vi
                .fn()
                .mockResolvedValue({ ...SUMMARY, indices: [] }),
        });

        await expect(collectUsCloseSnapshot(INPUT, deps)).rejects.toThrow(
            'quotes unavailable'
        );
    });

    it('섹터 시세가 하나도 없으면 던진다', async () => {
        const deps = makeDeps({
            getMarketSummary: vi
                .fn()
                .mockResolvedValue({ ...SUMMARY, sectors: [] }),
        });

        await expect(collectUsCloseSnapshot(INPUT, deps)).rejects.toThrow(
            'quotes unavailable'
        );
    });
});

describe('collectUsCloseSnapshot: 국채', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('기준일과 직전 발행 글의 값을 전일 값으로 싣는다', async () => {
        const snapshot = await collectUsCloseSnapshot(INPUT, makeDeps());

        expect(snapshot.treasury).toEqual({
            asOf: '2026-12-09',
            year2: 4.12,
            year10: 4.38,
            prevYear2: 4.15,
            prevYear10: 4.4,
            source: 'us-treasury',
        });
    });

    it('직전 값의 기준일이 같으면 전일 값으로 쓰지 않는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                loadPreviousTreasury: vi.fn().mockResolvedValue({
                    ...PREVIOUS_TREASURY,
                    asOf: '2026-12-09',
                }),
            })
        );

        expect(snapshot.treasury).toMatchObject({
            prevYear2: null,
            prevYear10: null,
        });
    });

    it('직전 글을 못 읽어도 국채는 싣는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                loadPreviousTreasury: vi
                    .fn()
                    .mockRejectedValue(new Error('db')),
            })
        );

        expect(snapshot.treasury).toMatchObject({
            year2: 4.12,
            prevYear2: null,
        });
    });

    it('국채가 없으면 null이고 missing에 적는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ getTreasury: vi.fn().mockResolvedValue(null) })
        );

        expect({
            treasury: snapshot.treasury,
            missing: snapshot.missing,
        }).toEqual({
            treasury: null,
            missing: ['treasury'],
        });
    });

    it('국채를 읽다 던져도 글을 막지 않고 missing에 적는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ getTreasury: vi.fn().mockRejectedValue(new Error('x')) })
        );

        expect(snapshot.missing).toEqual(['treasury']);
    });
});

describe('collectUsCloseSnapshot: 캘린더', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('그 세션의 ET 날짜에 발표된 중요도 중간 이상 지표만 싣는다', async () => {
        const snapshot = await collectUsCloseSnapshot(INPUT, makeDeps());

        expect(snapshot.releasedToday.map(row => row.event)).toEqual([
            'Core CPI MoM',
            'Fed Speech',
        ]);
    });

    it('지표 행은 UTC ISO 시각과 한글 이름을 싣는다', async () => {
        const snapshot = await collectUsCloseSnapshot(INPUT, makeDeps());

        expect(snapshot.releasedToday[0]).toEqual({
            date: '2026-12-09T13:30:00.000Z',
            event: 'Core CPI MoM',
            nameKo: '근원 소비자물가지수(전월 대비)',
            impact: 'High',
            actual: 0.3,
            estimate: 0.28,
            previous: 0.26,
            unit: '%',
            interpretationKo: '예상보다 조금 높게 나왔어요.',
        });
    });

    it('이름 사전에 없는 지표는 원문 이름을 쓴다', async () => {
        const snapshot = await collectUsCloseSnapshot(INPUT, makeDeps());

        expect(snapshot.releasedToday[1].nameKo).toBe('Fed Speech');
    });

    it('다음 세션의 경제 일정은 다음 거래일 것만 싣는다', async () => {
        const snapshot = await collectUsCloseSnapshot(INPUT, makeDeps());

        expect(snapshot.nextSession.economic).toEqual([
            expect.objectContaining({
                event: 'Initial Jobless Claims',
                actual: null,
                estimate: 215,
                unit: 'K',
            }),
        ]);
    });

    it('금요일 세션의 다음 거래일은 월요일이다', async () => {
        const deps = makeDeps();
        const snapshot = await collectUsCloseSnapshot(
            {
                ...INPUT,
                sessionDate: '2026-12-11',
                closeAtMs: Date.parse('2026-12-11T21:00:00Z'),
                now: new Date('2026-12-11T21:24:00Z'),
            },
            deps
        );

        expect({
            date: snapshot.nextSession.date,
            asked: vi
                .mocked(deps.loadNextSessionCalendar)
                .mock.calls.map(([date]) => date),
        }).toEqual({ date: '2026-12-14', asked: ['2026-12-14'] });
    });

    it('다음 세션의 실적·배당락을 싣는다', async () => {
        const snapshot = await collectUsCloseSnapshot(INPUT, makeDeps());

        expect({
            earnings: snapshot.nextSession.earnings,
            exDividends: snapshot.nextSession.exDividends,
        }).toEqual({ earnings: NEXT.earnings, exDividends: NEXT.exDividends });
    });

    it('받지 못한 실적·배당락 목록은 빈 목록으로 싣고 missing에 적는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                loadNextSessionCalendar: vi
                    .fn()
                    .mockResolvedValue({ ...NEXT, earnings: null }),
            })
        );

        expect({
            earnings: snapshot.nextSession.earnings,
            missing: snapshot.missing,
        }).toEqual({ earnings: [], missing: ['earnings'] });
    });

    it('일정 로더가 던지면 두 목록 모두 missing이다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                loadNextSessionCalendar: vi
                    .fn()
                    .mockRejectedValue(new Error('x')),
            })
        );

        expect(snapshot.missing).toEqual(['earnings', 'exDividends']);
    });

    it('캘린더가 통째로 비면 missing에 economic을 적는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ getCalendar: vi.fn().mockResolvedValue([]) })
        );

        expect({
            released: snapshot.releasedToday,
            missing: snapshot.missing,
        }).toEqual({ released: [], missing: ['economic'] });
    });
});

describe('collectUsCloseSnapshot: 브리핑·다이제스트·뉴스', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('마감 뒤에 만든 브리핑은 싣는다', async () => {
        const snapshot = await collectUsCloseSnapshot(INPUT, makeDeps());

        expect(snapshot.briefing).toEqual({
            summary: '대형주는 보합, 소형주는 강세예요.',
            generatedAt: '2026-12-09T21:05:00.000Z',
            afterClose: true,
        });
    });

    it('마감 전에 만든 브리핑은 싣지 않는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                readBriefing: vi.fn().mockResolvedValue({
                    ...BRIEFING,
                    generatedAt: '2026-12-09T20:59:59.000Z',
                }),
            })
        );

        expect(snapshot.briefing).toBeNull();
    });

    it('브리핑을 못 읽어도 missing에 적지 않는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                readBriefing: vi.fn().mockRejectedValue(new Error('x')),
            })
        );

        expect({
            briefing: snapshot.briefing,
            missing: snapshot.missing,
        }).toEqual({
            briefing: null,
            missing: [],
        });
    });

    it('다이제스트는 요약과 주요 사건만 싣는다', async () => {
        const snapshot = await collectUsCloseSnapshot(INPUT, makeDeps());

        expect(snapshot.newsDigest).toEqual({
            currentDriverKo: '물가 지표와 금리 기대',
            keyEventsKo: ['근원 CPI 발표'],
        });
    });

    it('기사는 최신순으로 news-N id를 매긴다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                listGeneralNews: vi
                    .fn()
                    .mockResolvedValue([newsRow(3), newsRow(1), newsRow(2)]),
            })
        );

        expect(
            snapshot.news.map(item => [item.id, item.titleKo, item.publisher])
        ).toEqual([
            ['news-1', '헤드라인 1', 'Reuters'],
            ['news-2', '헤드라인 2', 'Reuters'],
            ['news-3', '헤드라인 3', 'Reuters'],
        ]);
    });

    it('분석이 없거나 번역이 비었거나 직전 마감 이전·미래의 기사는 뺀다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                listGeneralNews: vi.fn().mockResolvedValue([
                    newsRow(1),
                    newsRow(2, { analyzedAt: null }),
                    newsRow(3, { titleKo: null }),
                    newsRow(4, { summaryKo: null }),
                    // 직전 거래일(12월 8일) 마감 21:00 UTC 이전.
                    newsRow(5, { publishedAt: '2026-12-08T20:59:00.000Z' }),
                    // 수집 시각 이후.
                    newsRow(6, { publishedAt: '2026-12-09T21:25:00.000Z' }),
                ]),
            })
        );

        expect(snapshot.news.map(item => item.titleKo)).toEqual(['헤드라인 1']);
    });

    it('기사는 25건까지만 싣는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                listGeneralNews: vi
                    .fn()
                    .mockResolvedValue(
                        Array.from({ length: 40 }, (_, i) => newsRow(i + 1))
                    ),
            })
        );

        expect({
            count: snapshot.news.length,
            last: snapshot.news[snapshot.news.length - 1].id,
        }).toEqual({ count: SNAPSHOT_NEWS_LIMIT, last: 'news-25' });
    });

    it('기사가 없으면 missing에 news를 적는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ listGeneralNews: vi.fn().mockResolvedValue([]) })
        );

        expect(snapshot.missing).toEqual(['news']);
    });

    it('기사를 읽다 던지면 missing에 news를 적고 계속한다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                listGeneralNews: vi.fn().mockRejectedValue(new Error('x')),
            })
        );

        expect({ news: snapshot.news, missing: snapshot.missing }).toEqual({
            news: [],
            missing: ['news'],
        });
    });

    it('일반 뉴스 적재를 먼저 하고, 적재가 실패해도 계속한다', async () => {
        const order: string[] = [];
        const deps = makeDeps({
            ingestGeneralNews: vi.fn(async () => {
                order.push('ingest');
                throw new Error('feed down');
            }),
            listGeneralNews: vi.fn(async () => {
                order.push('list');
                return [newsRow(1)];
            }),
        });

        const snapshot = await collectUsCloseSnapshot(INPUT, deps);

        expect({ order, news: snapshot.news.length }).toEqual({
            order: ['ingest', 'list'],
            news: 1,
        });
    });
});
