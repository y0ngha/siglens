import type {
    MarketSummaryData,
    NewsAnalysisResponse,
} from '@y0ngha/siglens-core';
import {
    issueRecord,
    unbriefedIssueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import type { EconomicCalendarEventWithAnalysis } from '@/entities/economy/model';
import { KR_FIXTURE_PROVISIONAL_EARNING } from '@/entities/kr-earnings/__tests__/fixtures/provisionalEarnings';
import { KR_FIXTURE_US_OVERNIGHT } from '@/entities/market-article/__tests__/fixtures/krSnapshots';
import type { MarketNewsRow } from '@/entities/market-news/model';
import type {
    NaverIndexInvestorFlow,
    NaverKospi200Futures,
    NaverIndexClose,
} from '@/shared/api/naver/naverIndexMarket';
import {
    collectKrCloseSnapshot,
    type KrCloseCollectDeps,
    type KrCloseCollectInput,
    type KrQuotedSummary,
} from '../collectKrCloseSnapshot';

// 2026-12-11(금) 마감은 06:30Z(15:30 KST). 글은 06:55Z에 쓴다. 다음 거래일은 12월 14일(월).
const CLOSE_MS = Date.parse('2026-12-11T06:30:00Z');
const INPUT: KrCloseCollectInput = {
    sessionDate: '2026-12-11',
    closeAtMs: CLOSE_MS,
    now: new Date('2026-12-11T06:55:11.482Z'),
};

const SUMMARY: MarketSummaryData = {
    indices: [
        {
            symbol: 'KS11',
            fmpSymbol: '^KS11',
            displayName: 'KOSPI',
            koreanName: '코스피',
            price: 2543.2100000000001,
            changesPercentage: 1.2012345,
        },
        {
            symbol: 'KQ11',
            fmpSymbol: '^KQ11',
            displayName: 'KOSDAQ',
            koreanName: '코스닥',
            price: 812.3399999999999,
            changesPercentage: -0.8044,
        },
        {
            symbol: 'USDKRW',
            fmpSymbol: 'KRW=X',
            displayName: 'USD/KRW',
            koreanName: '원/달러 환율',
            price: 1452.3,
            changesPercentage: 0.3149,
        },
    ],
    sectors: [
        {
            symbol: '091160.KS',
            sectorName: 'Semiconductor',
            koreanName: '반도체',
            price: 41250,
            changesPercentage: 2.1544,
        },
        {
            symbol: '091170.KS',
            sectorName: 'Banks',
            koreanName: '은행',
            price: 15320,
            changesPercentage: -0.6188,
        },
    ],
};

// 마감 직후(15:30 KST = 06:30Z) 체결된 시세는 세션 날짜(12월 11일 KST)의 것이다.
const QUOTED_AT_SEC = Date.parse('2026-12-11T06:30:00Z') / 1000;
// 전 거래일(12월 10일) 마감 시세 — 공급자가 아직 갱신하지 못한 낡은 시세다.
const STALE_AT_SEC = Date.parse('2026-12-10T06:30:00Z') / 1000;

/** 요약의 모든 행에 세션 날짜의 시세 시각을 붙인다. `stale`에 든 심볼은 전 거래일 시각이고, `untimed`는 시각이 없다. */
function quotedSummary(
    summary: MarketSummaryData,
    { stale = [], untimed = [] }: { stale?: string[]; untimed?: string[] } = {}
): KrQuotedSummary {
    const symbols = [...summary.indices, ...summary.sectors].map(
        row => row.symbol
    );
    const timeOf = (symbol: string): number | undefined => {
        if (untimed.includes(symbol)) return undefined;
        return stale.includes(symbol) ? STALE_AT_SEC : QUOTED_AT_SEC;
    };
    return {
        summary,
        quotedAtSec: Object.fromEntries(
            symbols.map(symbol => [symbol, timeOf(symbol)])
        ),
    };
}

const FLOWS: NaverIndexInvestorFlow[] = [
    {
        market: 'KOSPI',
        bizdate: '2026-12-11',
        foreignNet: -17_931,
        institutionNet: -4_418,
        individualNet: 16_843,
    },
    {
        market: 'KOSDAQ',
        bizdate: '2026-12-11',
        foreignNet: 512,
        institutionNet: -230,
        individualNet: -310,
    },
];

// 정규장 선물은 15:45 KST(= 06:45Z)에 마지막으로 체결된다.
const FUTURES: NaverKospi200Futures = {
    price: 773.8,
    changePct: -5.52,
    tradedAt: '2026-12-11T06:45:00.000Z',
    marketStatus: 'CLOSE',
};

function event(
    overrides: Partial<EconomicCalendarEventWithAnalysis>
): EconomicCalendarEventWithAnalysis {
    return {
        date: '2026-12-11 00:00:00',
        event: 'Unemployment Rate',
        impact: 'Medium',
        actual: 2.6,
        estimate: 2.7,
        previous: 2.7,
        unit: '%',
        sentiment: null,
        summaryKo: null,
        interpretationKo: '예상보다 낮게 나왔어요.',
        analyzedAt: null,
        ...overrides,
    };
}

const CALENDAR: EconomicCalendarEventWithAnalysis[] = [
    event({}),
    event({ event: 'Low Impact Thing', impact: 'Low' }),
    event({ event: 'Not Released Yet', actual: null }),
    // KST 12월 11일 23:30은 UTC로 같은 날 14:30이라 같은 세션이다.
    event({ event: 'Late Night Speech', date: '2026-12-11 14:30:00' }),
    // KST 12월 12일 00:30(= UTC 11일 15:30)은 토요일 새벽이라 이 세션도 다음 거래일도 아니다.
    event({ event: 'Saturday Dawn', date: '2026-12-11 15:30:00' }),
    // 다음 거래일(12월 14일 월요일 09:30 KST).
    event({
        event: 'Trade Balance',
        date: '2026-12-14 00:30:00',
        impact: 'High',
        actual: null,
        estimate: 55,
        previous: 48,
        unit: '억 달러',
    }),
    // 그 다음 날은 다음 거래일이 아니다.
    event({
        event: 'Producer Prices',
        date: '2026-12-15 00:30:00',
        actual: null,
    }),
];

function newsRow(
    index: number,
    overrides: Partial<MarketNewsRow> = {}
): MarketNewsRow {
    return {
        id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        publishedAt: new Date(
            Date.parse('2026-12-11T05:30:00Z') - index * 60_000
        ).toISOString(),
        titleEn: `Headline ${index}`,
        titleKo: `헤드라인 ${index}`,
        sentiment: 'neutral',
        category: 'macro',
        bodyKo: null,
        summaryKo: `요약 ${index}`,
        priceImpact: 'low',
        url: `https://example.com/kr/${index}`,
        source: '연합뉴스',
        bodyEn: null,
        symbol: '__NEWS_KR__',
        tickers: [],
        analyzedAt: new Date('2026-12-11T05:40:00Z'),
        ...overrides,
    };
}

const BRIEFING = {
    briefing: { summary: '반도체가 지수를 이끌었어요.' },
    generatedAt: '2026-12-11T06:40:00.000Z',
} as unknown as Awaited<ReturnType<KrCloseCollectDeps['readBriefing']>>;

const DIGEST: NewsAnalysisResponse = {
    currentDriverKo: '반도체 업종 강세',
    keyEventsKo: ['실업률 발표'],
    upcomingEventsKo: [],
    overallSentiment: 'neutral',
};

/**
 * 기본 픽스처의 네이버 값: 요약 행과 값이 같아, 덮어도 표의 숫자는 그대로다(덮기는 `officialCloses`를 바꾼 테스트가 본다).
 * 값의 시각은 요약의 시세 시각과 다른 15:32 KST다.
 */
function officialCloses(
    overrides: Record<string, NaverIndexClose | undefined> = {}
): ReadonlyMap<string, NaverIndexClose> {
    const entries: Record<string, NaverIndexClose | undefined> = {
        KS11: {
            market: 'KOSPI',
            price: 2543.21,
            changePct: 1.2,
            tradedAt: '2026-12-11T06:32:00.000Z',
        },
        KQ11: {
            market: 'KOSDAQ',
            price: 812.34,
            changePct: -0.8,
            tradedAt: '2026-12-11T06:32:00.000Z',
        },
        ...overrides,
    };
    return new Map(
        Object.entries(entries).flatMap(([symbol, close]) =>
            close === undefined ? [] : [[symbol, close] as const]
        )
    );
}

function makeDeps(
    overrides: Partial<KrCloseCollectDeps> = {}
): KrCloseCollectDeps {
    return {
        ingestKrNews: vi.fn().mockResolvedValue({ status: 'ok' }),
        getMarketSummary: vi.fn().mockResolvedValue(quotedSummary(SUMMARY)),
        // 이 세션 마감 1452.3은 직전 마감 1447.8보다 0.31% 높다.
        readFxAtKrClose: vi.fn(async (date: string) =>
            date === INPUT.sessionDate ? 1452.3 : 1447.8
        ),
        getInvestorFlows: vi.fn().mockResolvedValue(FLOWS),
        getFutures: vi.fn().mockResolvedValue(FUTURES),
        getCalendar: vi.fn().mockResolvedValue(CALENDAR),
        resolveEventLabels: vi
            .fn()
            .mockResolvedValue({ 'Unemployment Rate': '실업률' }),
        readBriefing: vi.fn().mockResolvedValue(BRIEFING),
        readDigest: vi.fn().mockResolvedValue(DIGEST),
        listKrNews: vi
            .fn()
            .mockResolvedValue([newsRow(1), newsRow(2), newsRow(3)]),
        readUsOvernight: vi.fn().mockResolvedValue(KR_FIXTURE_US_OVERNIGHT),
        readActiveIssues: vi.fn().mockResolvedValue([]),
        getOfficialIndexCloses: vi.fn().mockResolvedValue(officialCloses()),
        ...overrides,
    };
}

describe('collectKrCloseSnapshot', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('모든 소스가 오면 한국 스냅샷 계약대로 모은다', async () => {
        const snapshot = await collectKrCloseSnapshot(INPUT, makeDeps());

        expect(snapshot).toMatchObject({
            schemaVersion: 1,
            market: 'kr',
            kind: 'close',
            sessionDate: '2026-12-11',
            collectedAt: '2026-12-11T06:55:11.482Z',
            missing: [],
        });
    });

    it('지수 표에는 코스피와 코스닥만 싣고 소수 둘째 자리로 반올림한다', async () => {
        const snapshot = await collectKrCloseSnapshot(INPUT, makeDeps());

        expect(snapshot.indices).toEqual([
            {
                symbol: 'KS11',
                nameKo: '코스피',
                price: 2543.21,
                changePct: 1.2,
                asOf: '2026-12-11T06:32:00.000Z',
            },
            {
                symbol: 'KQ11',
                nameKo: '코스닥',
                price: 812.34,
                changePct: -0.8,
                asOf: '2026-12-11T06:32:00.000Z',
            },
        ]);
    });

    it('환율은 지수 표에서 빼고 글에서 부르는 이름(원/달러)으로 싣는다', async () => {
        const snapshot = await collectKrCloseSnapshot(INPUT, makeDeps());

        expect(snapshot.fx).toEqual([
            {
                symbol: 'USDKRW',
                nameKo: '원/달러',
                price: 1452.3,
                changePct: 0.31,
                asOf: '2026-12-11T06:30:00.000Z',
            },
        ]);
    });

    it('섹터는 가격 0(공급자 실패)인 행을 빼고 싣는다', async () => {
        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({
                getMarketSummary: vi.fn().mockResolvedValue(
                    quotedSummary({
                        ...SUMMARY,
                        sectors: [
                            ...SUMMARY.sectors,
                            {
                                symbol: '244580.KS',
                                sectorName: 'Biotech',
                                koreanName: '바이오',
                                price: 0,
                                changesPercentage: 0,
                            },
                        ],
                    })
                ),
            })
        );

        expect({
            sectors: snapshot.sectors.map(row => row.symbol),
            missing: snapshot.missing,
        }).toEqual({
            sectors: ['091160.KS', '091170.KS'],
            missing: ['sectors'],
        });
    });

    it('그날 발표된 지표만 한국 날짜로 가르고 중요도 낮은 것·발표 전인 것은 뺀다', async () => {
        const snapshot = await collectKrCloseSnapshot(INPUT, makeDeps());

        expect(snapshot.releasedToday.map(row => row.event)).toEqual([
            'Unemployment Rate',
            'Late Night Speech',
        ]);
    });

    it('발표된 지표 행에는 이름 번역과 해석이 붙는다', async () => {
        const snapshot = await collectKrCloseSnapshot(INPUT, makeDeps());

        expect(snapshot.releasedToday[0]).toEqual({
            date: '2026-12-11T00:00:00.000Z',
            event: 'Unemployment Rate',
            nameKo: '실업률',
            impact: 'Medium',
            actual: 2.6,
            estimate: 2.7,
            previous: 2.7,
            unit: '%',
            interpretationKo: '예상보다 낮게 나왔어요.',
        });
    });

    it('다음 거래일은 주말을 건너뛴 월요일이고 그날 일정만 싣는다', async () => {
        const snapshot = await collectKrCloseSnapshot(INPUT, makeDeps());

        expect({
            date: snapshot.nextSession.date,
            events: snapshot.nextSession.economic.map(row => row.event),
        }).toEqual({ date: '2026-12-14', events: ['Trade Balance'] });
    });

    it('마감 뒤에 만든 브리핑만 싣는다', async () => {
        const after = await collectKrCloseSnapshot(INPUT, makeDeps());
        const before = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({
                readBriefing: vi.fn().mockResolvedValue({
                    ...BRIEFING,
                    generatedAt: '2026-12-11T06:29:00.000Z',
                }),
            })
        );

        expect({ after: after.briefing, before: before.briefing }).toEqual({
            after: {
                summary: '반도체가 지수를 이끌었어요.',
                generatedAt: '2026-12-11T06:40:00.000Z',
                afterClose: true,
            },
            before: null,
        });
    });

    it('뉴스 다이제스트와 간밤 미국 장을 그대로 싣는다', async () => {
        const snapshot = await collectKrCloseSnapshot(INPUT, makeDeps());

        expect({
            digest: snapshot.newsDigest,
            usOvernight: snapshot.usOvernight,
        }).toEqual({
            digest: {
                currentDriverKo: '반도체 업종 강세',
                keyEventsKo: ['실업률 발표'],
            },
            usOvernight: KR_FIXTURE_US_OVERNIGHT,
        });
    });

    it('전 거래일 마감 뒤 기사만 최신순으로 싣고 id를 매긴다', async () => {
        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({
                listKrNews: vi.fn().mockResolvedValue([
                    newsRow(1),
                    // 전 거래일(12월 10일) 마감 15:30 KST(06:30Z)보다 앞선 기사.
                    newsRow(2, { publishedAt: '2026-12-10T06:29:00.000Z' }),
                    // 아직 분석되지 않은 기사.
                    newsRow(3, { analyzedAt: null }),
                ]),
            })
        );

        expect(snapshot.news.map(item => [item.id, item.titleKo])).toEqual([
            ['news-1', '헤드라인 1'],
        ]);
    });

    it('뉴스를 적재하고 나서 읽는다(적재 실패는 수집을 막지 않는다)', async () => {
        const ingest = vi.fn().mockRejectedValue(new Error('naver down'));
        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({ ingestKrNews: ingest })
        );

        expect({
            ingested: ingest.mock.calls.length,
            news: snapshot.news.length,
        }).toEqual({ ingested: 1, news: 3 });
    });

    it('뉴스 적재가 실패하면 그 사실을 오류 로그로 남긴다', async () => {
        await collectKrCloseSnapshot(
            INPUT,
            makeDeps({
                ingestKrNews: vi
                    .fn()
                    .mockRejectedValue(new Error('naver down')),
            })
        );

        expect(console.error).toHaveBeenCalledWith(
            expect.stringContaining('news ingest failed'),
            expect.anything()
        );
    });

    it('이름 번역을 못 읽어도 지표 행은 원래 이름으로 싣고 오류 로그를 남긴다', async () => {
        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({
                resolveEventLabels: vi.fn().mockRejectedValue(new Error('db')),
            })
        );

        expect({
            names: snapshot.releasedToday.map(row => row.nameKo),
            logged: vi
                .mocked(console.error)
                .mock.calls.some(([message]) =>
                    String(message).includes('event labels unavailable')
                ),
        }).toEqual({
            names: ['Unemployment Rate', 'Late Night Speech'],
            logged: true,
        });
    });

    it('마감 시각 정각에 만든 브리핑은 마감 뒤 것으로 싣는다', async () => {
        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({
                readBriefing: vi.fn().mockResolvedValue({
                    ...BRIEFING,
                    generatedAt: new Date(CLOSE_MS).toISOString(),
                }),
            })
        );

        expect(snapshot.briefing).toMatchObject({
            generatedAt: '2026-12-11T06:30:00.000Z',
            afterClose: true,
        });
    });

    it('캘린더를 읽었지만 비어 있으면 missing에 economic을 적는다', async () => {
        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({ getCalendar: vi.fn().mockResolvedValue([]) })
        );

        expect(snapshot.missing).toEqual(['economic']);
    });

    it('뉴스를 읽었지만 쓸 기사가 없으면 missing에 news를 적는다', async () => {
        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({ listKrNews: vi.fn().mockResolvedValue([]) })
        );

        expect(snapshot.missing).toEqual(['news']);
    });

    it('지수 시세가 하나도 없으면 던진다', async () => {
        await expect(
            collectKrCloseSnapshot(
                INPUT,
                makeDeps({
                    getMarketSummary: vi
                        .fn()
                        .mockResolvedValue(
                            quotedSummary({ ...SUMMARY, indices: [] })
                        ),
                })
            )
        ).rejects.toThrow('index or sector quotes unavailable');
    });

    it('섹터 시세가 하나도 없으면 던진다', async () => {
        await expect(
            collectKrCloseSnapshot(
                INPUT,
                makeDeps({
                    getMarketSummary: vi
                        .fn()
                        .mockResolvedValue(
                            quotedSummary({ ...SUMMARY, sectors: [] })
                        ),
                })
            )
        ).rejects.toThrow('index or sector quotes unavailable');
    });

    describe('시세가 그 세션 날짜의 것인지(KST) 본다', () => {
        const collectWith = (options: {
            stale?: string[];
            untimed?: string[];
        }) =>
            collectKrCloseSnapshot(
                INPUT,
                makeDeps({
                    getMarketSummary: vi
                        .fn()
                        .mockResolvedValue(quotedSummary(SUMMARY, options)),
                })
            );

        it('시세 시각을 표의 asOf로 싣는다', async () => {
            const snapshot = await collectWith({});

            expect(snapshot.sectors.map(row => row.asOf)).toEqual([
                '2026-12-11T06:30:00.000Z',
                '2026-12-11T06:30:00.000Z',
            ]);
        });

        it('전 거래일 시각의 섹터 행은 빼고 missing에 sectors를 적는다', async () => {
            const snapshot = await collectWith({ stale: ['091170.KS'] });

            expect({
                sectors: snapshot.sectors.map(row => row.symbol),
                missing: snapshot.missing,
            }).toEqual({ sectors: ['091160.KS'], missing: ['sectors'] });
        });

        it('시각을 모르는 행은 낡은 것으로 본다', async () => {
            const snapshot = await collectWith({ untimed: ['091160.KS'] });

            expect(snapshot.sectors.map(row => row.symbol)).toEqual([
                '091170.KS',
            ]);
        });

        it('전 거래일 시각의 코스닥은 빼고 코스피만 싣고 missing에 indices를 적는다', async () => {
            const snapshot = await collectWith({ stale: ['KQ11'] });

            expect({
                indices: snapshot.indices.map(row => row.symbol),
                missing: snapshot.missing,
            }).toEqual({ indices: ['KS11'], missing: ['indices'] });
        });

        it('지수가 모두 낡으면 던진다(전 거래일 값으로 글을 만들지 않는다)', async () => {
            await expect(
                collectWith({ stale: ['KS11', 'KQ11'] })
            ).rejects.toThrow('index or sector quotes unavailable');
        });

        it('섹터가 모두 낡아도 던진다', async () => {
            await expect(
                collectWith({ stale: ['091160.KS', '091170.KS'] })
            ).rejects.toThrow('index or sector quotes unavailable');
        });

        it('KST 날짜로 가른다: UTC로는 전날이지만 KST로는 세션 날짜인 시각(00:30 KST)은 그날의 시세다', async () => {
            const early = Date.parse('2026-12-10T15:30:00Z') / 1000;
            const snapshot = await collectKrCloseSnapshot(
                INPUT,
                makeDeps({
                    getMarketSummary: vi.fn().mockResolvedValue({
                        summary: SUMMARY,
                        quotedAtSec: {
                            ...quotedSummary(SUMMARY).quotedAtSec,
                            KS11: early,
                        },
                    }),
                })
            );

            expect(snapshot.indices.map(row => row.symbol)).toContain('KS11');
        });
    });

    describe('코스피·코스닥의 공식 종가', () => {
        const KOSPI_CLOSE: NaverIndexClose = {
            market: 'KOSPI',
            price: 2544.02,
            changePct: 1.23,
            tradedAt: '2026-12-11T11:15:00.000Z',
        };
        const collectWith = (
            closes: ReadonlyMap<string, NaverIndexClose>
        ): ReturnType<typeof collectKrCloseSnapshot> =>
            collectKrCloseSnapshot(
                INPUT,
                makeDeps({
                    getOfficialIndexCloses: vi.fn().mockResolvedValue(closes),
                })
            );

        beforeEach(() => {
            vi.spyOn(console, 'warn').mockImplementation(() => {});
        });

        it('지수의 가격·등락률·시각을 네이버 값으로 바꾼다', async () => {
            const snapshot = await collectWith(
                officialCloses({ KS11: KOSPI_CLOSE })
            );

            expect(snapshot.indices[0]).toEqual({
                symbol: 'KS11',
                nameKo: '코스피',
                price: 2544.02,
                changePct: 1.23,
                asOf: '2026-12-11T11:15:00.000Z',
            });
            expect(console.warn).not.toHaveBeenCalled();
        });

        it('네이버 값이 없는 지수는 야후 행을 두고 두 값을 경고에 적는다', async () => {
            const snapshot = await collectWith(
                officialCloses({ KS11: undefined, KQ11: undefined })
            );

            expect(snapshot.indices.map(row => [row.price, row.asOf])).toEqual([
                [2543.21, '2026-12-11T06:30:00.000Z'],
                [812.34, '2026-12-11T06:30:00.000Z'],
            ]);
            expect(console.warn).toHaveBeenCalledWith(
                '[market-report-kr] official close not confirmed, keeping Yahoo: KS11 yahoo 2543.21 (1.2%) naver none'
            );
        });

        it('마감 전 시각의 네이버 값은 쓰지 않는다', async () => {
            const snapshot = await collectWith(
                officialCloses({
                    KS11: {
                        ...KOSPI_CLOSE,
                        tradedAt: '2026-12-11T06:29:59.000Z',
                    },
                })
            );

            expect(snapshot.indices[0].price).toBe(2543.21);
            expect(console.warn).toHaveBeenCalledWith(
                '[market-report-kr] official close not confirmed, keeping Yahoo: KS11 yahoo 2543.21 (1.2%) naver 2544.02 (1.23%) at 2026-12-11T06:29:59.000Z'
            );
        });

        it('1% 넘게 어긋나면 야후 행을 두고 두 값을 에러로 적는다', async () => {
            const snapshot = await collectWith(
                officialCloses({ KS11: { ...KOSPI_CLOSE, price: 2600 } })
            );

            expect(snapshot.indices[0].price).toBe(2543.21);
            expect(snapshot.missing).toEqual([]);
            expect(console.error).toHaveBeenCalledWith(
                '[market-report-kr] official close mismatch, keeping Yahoo: KS11 yahoo 2543.21 (1.2%) naver 2600 (1.23%) at 2026-12-11T11:15:00.000Z'
            );
        });

        it('야후 시세가 그 세션의 것이 아닌 지수는 네이버 값이 있어도 싣지 않는다', async () => {
            const snapshot = await collectKrCloseSnapshot(
                INPUT,
                makeDeps({
                    getMarketSummary: vi
                        .fn()
                        .mockResolvedValue(
                            quotedSummary(SUMMARY, { stale: ['KS11'] })
                        ),
                })
            );

            expect(snapshot.indices.map(row => row.symbol)).toEqual(['KQ11']);
        });
    });

    describe('투자자별 순매수와 코스피 200 선물', () => {
        it('순매수는 세션 날짜를 지정해 요청한다', async () => {
            const getInvestorFlows = vi.fn().mockResolvedValue(FLOWS);

            await collectKrCloseSnapshot(INPUT, makeDeps({ getInvestorFlows }));

            expect(getInvestorFlows).toHaveBeenCalledWith('2026-12-11');
        });

        it('세션 날짜의 순매수를 시장별 행으로 싣는다(억원)', async () => {
            const snapshot = await collectKrCloseSnapshot(INPUT, makeDeps());

            expect(snapshot.investorFlows).toEqual([
                {
                    market: 'kospi',
                    sessionDate: '2026-12-11',
                    foreignNet: -17_931,
                    institutionNet: -4_418,
                    individualNet: 16_843,
                },
                {
                    market: 'kosdaq',
                    sessionDate: '2026-12-11',
                    foreignNet: 512,
                    institutionNet: -230,
                    individualNet: -310,
                },
            ]);
        });

        it('날짜가 세션과 다른 시장이 있으면 순매수 표 전체를 싣지 않고 missing에 적는다', async () => {
            const snapshot = await collectKrCloseSnapshot(
                INPUT,
                makeDeps({
                    getInvestorFlows: vi
                        .fn()
                        .mockResolvedValue([
                            FLOWS[0],
                            { ...FLOWS[1], bizdate: '2026-12-10' },
                        ]),
                })
            );

            expect({
                hasFlows: 'investorFlows' in snapshot,
                missing: snapshot.missing,
            }).toEqual({ hasFlows: false, missing: ['investorFlows'] });
        });

        it('순매수를 못 읽어도 글을 막지 않고 missing에 적는다', async () => {
            const snapshot = await collectKrCloseSnapshot(
                INPUT,
                makeDeps({
                    getInvestorFlows: vi
                        .fn()
                        .mockRejectedValue(new Error('naver')),
                })
            );

            expect({
                hasFlows: 'investorFlows' in snapshot,
                missing: snapshot.missing,
            }).toEqual({ hasFlows: false, missing: ['investorFlows'] });
        });

        it('선물은 마지막 체결 시각이 세션 날짜(KST)일 때 싣는다', async () => {
            const snapshot = await collectKrCloseSnapshot(INPUT, makeDeps());

            expect(snapshot.futures).toEqual([
                {
                    symbol: 'KS200FUT',
                    nameKo: '코스피 200 선물',
                    price: 773.8,
                    changePct: -5.52,
                    asOf: '2026-12-11T06:45:00.000Z',
                },
            ]);
        });

        it('전 거래일에 멈춘 선물은 싣지 않고 missing에 적는다', async () => {
            const snapshot = await collectKrCloseSnapshot(
                INPUT,
                makeDeps({
                    getFutures: vi.fn().mockResolvedValue({
                        ...FUTURES,
                        tradedAt: '2026-12-10T06:45:00.000Z',
                    }),
                })
            );

            expect({
                hasFutures: 'futures' in snapshot,
                missing: snapshot.missing,
            }).toEqual({ hasFutures: false, missing: ['futures'] });
        });

        it('선물을 못 읽어도 글을 막지 않고 missing에 적는다', async () => {
            const snapshot = await collectKrCloseSnapshot(
                INPUT,
                makeDeps({
                    getFutures: vi.fn().mockRejectedValue(new Error('naver')),
                })
            );

            expect(snapshot.missing).toEqual(['futures']);
        });
    });

    describe('선택 소스가 던지면', () => {
        it('캘린더를 못 읽으면 지표 표 없이 missing에 economic을 적는다', async () => {
            const snapshot = await collectKrCloseSnapshot(
                INPUT,
                makeDeps({
                    getCalendar: vi.fn().mockRejectedValue(new Error('db')),
                })
            );

            expect({
                released: snapshot.releasedToday,
                next: snapshot.nextSession.economic,
                missing: snapshot.missing,
            }).toEqual({ released: [], next: [], missing: ['economic'] });
        });

        it('간밤 미국 장을 못 읽으면 null이고 missing에 usOvernight를 적는다', async () => {
            const snapshot = await collectKrCloseSnapshot(
                INPUT,
                makeDeps({
                    readUsOvernight: vi.fn().mockRejectedValue(new Error('db')),
                })
            );

            expect({
                usOvernight: snapshot.usOvernight,
                missing: snapshot.missing,
            }).toEqual({ usOvernight: null, missing: ['usOvernight'] });
        });

        it('간밤 미국 장 글이 없으면(null) 같은 이름으로 missing에 적는다', async () => {
            const snapshot = await collectKrCloseSnapshot(
                INPUT,
                makeDeps({ readUsOvernight: vi.fn().mockResolvedValue(null) })
            );

            expect(snapshot.missing).toEqual(['usOvernight']);
        });

        it('뉴스를 못 읽으면 기사 없이 missing에 news를 적는다', async () => {
            const snapshot = await collectKrCloseSnapshot(
                INPUT,
                makeDeps({
                    listKrNews: vi.fn().mockRejectedValue(new Error('db')),
                })
            );

            expect({
                news: snapshot.news,
                missing: snapshot.missing,
            }).toEqual({ news: [], missing: ['news'] });
        });

        it('환율이 지수 목록에 없으면 fx가 비고 missing에 fx를 적는다', async () => {
            const snapshot = await collectKrCloseSnapshot(
                INPUT,
                makeDeps({
                    getMarketSummary: vi.fn().mockResolvedValue(
                        quotedSummary({
                            ...SUMMARY,
                            indices: SUMMARY.indices.filter(
                                row => row.symbol !== 'USDKRW'
                            ),
                        })
                    ),
                })
            );

            expect({ fx: snapshot.fx, missing: snapshot.missing }).toEqual({
                fx: [],
                missing: ['fx'],
            });
        });

        it('브리핑·다이제스트를 못 읽어도 글을 막지 않고 missing에도 적지 않는다', async () => {
            const snapshot = await collectKrCloseSnapshot(
                INPUT,
                makeDeps({
                    readBriefing: vi.fn().mockRejectedValue(new Error('x')),
                    readDigest: vi.fn().mockRejectedValue(new Error('x')),
                })
            );

            expect({
                briefing: snapshot.briefing,
                digest: snapshot.newsDigest,
                missing: snapshot.missing,
            }).toEqual({ briefing: null, digest: null, missing: [] });
        });
    });
    describe('읽기 실패와 빈 결과는 같은 이름을 한 번만 missing에 적는다', () => {
        it.each([
            [
                'investorFlows',
                { getInvestorFlows: vi.fn().mockRejectedValue(new Error('x')) },
                { getInvestorFlows: vi.fn().mockResolvedValue([]) },
            ],
            [
                'futures',
                { getFutures: vi.fn().mockRejectedValue(new Error('x')) },
                { getFutures: vi.fn().mockResolvedValue(null) },
            ],
            [
                'usOvernight',
                { readUsOvernight: vi.fn().mockRejectedValue(new Error('x')) },
                { readUsOvernight: vi.fn().mockResolvedValue(null) },
            ],
        ] as const)('%s', async (name, failing, empty) => {
            const failed = await collectKrCloseSnapshot(
                INPUT,
                makeDeps(failing)
            );
            const emptied = await collectKrCloseSnapshot(
                INPUT,
                makeDeps(empty)
            );

            expect({
                failed: failed.missing,
                emptied: emptied.missing,
            }).toEqual({
                failed: [name],
                emptied: [name],
            });
        });
    });

    describe('한국 주요 이슈(선택 필드)', () => {
        it('활성 공개 한국 이슈를 제목, 한 줄 요약, 주제, 첫 보도 시각으로 박제한다', async () => {
            const readActiveIssues = vi.fn().mockResolvedValue([
                issueRecord({
                    market: 'kr',
                    slug: 'kr-bok-20261210',
                    titleKo: '금통위가 기준금리를 동결했어요',
                    summaryKo: '시장 예상대로 동결했어요. 두 번째 문장이에요.',
                    topic: 'monetary_policy',
                    firstSeen: new Date('2026-12-10T01:00:00.000Z'),
                }),
            ]);

            const snapshot = await collectKrCloseSnapshot(
                INPUT,
                makeDeps({ readActiveIssues })
            );

            expect(readActiveIssues).toHaveBeenCalledWith(INPUT.now);
            expect(snapshot.activeIssues).toEqual([
                {
                    slug: 'kr-bok-20261210',
                    title: '금통위가 기준금리를 동결했어요',
                    summary: '시장 예상대로 동결했어요.',
                    topic: 'monetary_policy',
                    firstSeenAt: '2026-12-10T01:00:00.000Z',
                },
            ]);
        });

        it('이슈가 없거나 읽지 못했거나 미검증이면 필드가 없고 missing에도 적지 않는다', async () => {
            for (const readActiveIssues of [
                vi.fn().mockResolvedValue([]),
                vi.fn().mockRejectedValue(new Error('db down')),
                vi.fn().mockResolvedValue([unbriefedIssueRecord()]),
            ]) {
                const snapshot = await collectKrCloseSnapshot(
                    INPUT,
                    makeDeps({ readActiveIssues })
                );

                expect('activeIssues' in snapshot).toBe(false);
                expect(snapshot.missing).not.toContain('activeIssues');
            }
        });
    });
});

describe('collectKrCloseSnapshot: 발언 요지', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('한국 뉴스의 한은 총재 발언과 미국 뉴스의 연준 의장 발언을 그날 00:00 KST부터 싣는다', async () => {
        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({
                listKrNews: vi.fn().mockResolvedValue([
                    newsRow(1, {
                        titleKo: '한은 총재 "환율 변동성 주시"',
                        summaryKo: '총재는 시장 안정을 강조했어요.',
                        publishedAt: '2026-12-11T01:00:00Z',
                        url: 'https://www.mk.co.kr/news/bok',
                    }),
                    newsRow(2, {
                        titleKo: '한은 총재 "어제 발언"',
                        summaryKo: '어제 한 말이에요.',
                        // 12월 10일 23:59 KST는 그날이 아니다.
                        publishedAt: '2026-12-10T14:59:59Z',
                        url: 'https://www.mk.co.kr/news/old',
                    }),
                ]),
                listGlobalNews: vi.fn().mockResolvedValue([
                    newsRow(3, {
                        titleEn:
                            'Fed Chair Powell says rates are well positioned',
                        summaryKo: '파월 의장은 금리가 적절하다고 말했어요.',
                        publishedAt: '2026-12-10T20:00:00Z',
                        url: 'https://example.com/us/powell',
                        source: 'Reuters',
                    }),
                ]),
            })
        );

        expect(
            snapshot.remarks?.map(remark => [
                remark.speaker,
                remark.items.map(item => item.outlet),
            ])
        ).toEqual([
            ['한국은행 총재', [expect.any(String)]],
            ['파월', ['Reuters']],
        ]);
        // 인용 id는 기사 목록에 있다.
        const ids = snapshot.news.map(item => item.id);
        expect(
            snapshot.remarks?.every(remark =>
                remark.items.every(item => ids.includes(item.sourceId))
            )
        ).toBe(true);
    });

    it('발언이 없으면 필드가 없다', async () => {
        const snapshot = await collectKrCloseSnapshot(INPUT, makeDeps());

        expect('remarks' in snapshot).toBe(false);
    });

    it('해외 뉴스를 읽는 의존성이 없어도 못 모은 항목이 아니다', async () => {
        const snapshot = await collectKrCloseSnapshot(INPUT, makeDeps());

        expect(snapshot.missing).not.toContain('globalNews');
    });
});

describe('collectKrCloseSnapshot: 잠정 실적', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('그 세션 날짜 하루 창으로 읽어 스냅샷에 싣는다', async () => {
        const loadProvisionalEarnings = vi
            .fn()
            .mockResolvedValue([KR_FIXTURE_PROVISIONAL_EARNING]);

        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({ loadProvisionalEarnings })
        );

        expect(loadProvisionalEarnings).toHaveBeenCalledWith({
            beginDate: '2026-12-11',
            endDate: '2026-12-11',
        });
        expect(snapshot.provisionalEarnings).toEqual([
            KR_FIXTURE_PROVISIONAL_EARNING,
        ]);
        expect(snapshot.missing).not.toContain('todayEarnings');
    });

    it('공시가 없으면 필드가 없고 못 모은 항목도 아니다', async () => {
        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({
                loadProvisionalEarnings: vi.fn().mockResolvedValue([]),
            })
        );

        expect('provisionalEarnings' in snapshot).toBe(false);
        expect(snapshot.missing).not.toContain('todayEarnings');
    });

    it('읽기가 실패하면 글은 이어 가고 missing에 todayEarnings를 적는다', async () => {
        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({
                loadProvisionalEarnings: vi
                    .fn()
                    .mockRejectedValue(new Error('dart down')),
            })
        );

        expect('provisionalEarnings' in snapshot).toBe(false);
        expect(snapshot.missing).toContain('todayEarnings');
    });

    it('의존성이 없으면(DART 꺼짐) 블록 없이 쓰고 못 모은 항목도 아니다', async () => {
        const snapshot = await collectKrCloseSnapshot(INPUT, makeDeps());

        expect('provisionalEarnings' in snapshot).toBe(false);
        expect(snapshot.missing).not.toContain('todayEarnings');
    });
});

describe('collectKrCloseSnapshot: 아시아 지수·국고채', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    const ASIA = [
        {
            symbol: '^N225',
            nameKo: '닛케이 225',
            price: 38_512.4,
            changePct: -0.42,
            asOf: '2026-12-11T06:30:00.000Z',
        },
    ];
    const KR_TREASURY = {
        asOf: '2026-12-10',
        year3: 2.91,
        year10: 3.1,
        prevYear3: null,
        prevYear10: null,
    };

    it('둘 다 읽히면 세션 날짜로 불러 스냅샷에 싣는다', async () => {
        const getAsiaIndices = vi.fn().mockResolvedValue(ASIA);
        const loadKrTreasury = vi.fn().mockResolvedValue(KR_TREASURY);

        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({ getAsiaIndices, loadKrTreasury })
        );

        expect({
            asiaIndices: snapshot.asiaIndices,
            krTreasury: snapshot.krTreasury,
            missing: snapshot.missing,
            calls: [getAsiaIndices.mock.calls, loadKrTreasury.mock.calls],
        }).toEqual({
            asiaIndices: ASIA,
            krTreasury: KR_TREASURY,
            missing: [],
            calls: [[['2026-12-11']], [['2026-12-11']]],
        });
    });

    it('의존성이 없으면(ECOS 키 없음 등) 필드도 missing도 없다', async () => {
        const snapshot = await collectKrCloseSnapshot(INPUT, makeDeps());

        expect({
            hasAsia: 'asiaIndices' in snapshot,
            hasTreasury: 'krTreasury' in snapshot,
            missing: snapshot.missing,
        }).toEqual({ hasAsia: false, hasTreasury: false, missing: [] });
    });

    it('읽기가 던지면 글을 막지 않고 missing에 적는다', async () => {
        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({
                getAsiaIndices: vi.fn().mockRejectedValue(new Error('yahoo')),
                loadKrTreasury: vi.fn().mockRejectedValue(new Error('ecos')),
            })
        );

        expect({
            hasAsia: 'asiaIndices' in snapshot,
            hasTreasury: 'krTreasury' in snapshot,
            missing: snapshot.missing,
        }).toEqual({
            hasAsia: false,
            hasTreasury: false,
            missing: ['asiaIndices', 'krTreasury'],
        });
    });
});

describe('collectKrCloseSnapshot: 대형주 등락', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    const MOVES = [
        {
            symbol: '005930.KS',
            nameKo: '삼성전자',
            price: 71_300,
            changePct: -0.42,
            asOf: '2026-12-11T06:30:00.000Z',
        },
    ];

    it('세션 날짜로 불러 스냅샷에 싣는다', async () => {
        const getStockMoves = vi.fn().mockResolvedValue(MOVES);

        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({ getStockMoves })
        );

        expect({
            stockMoves: snapshot.stockMoves,
            missing: snapshot.missing,
            calls: getStockMoves.mock.calls,
        }).toEqual({
            stockMoves: MOVES,
            missing: [],
            calls: [['2026-12-11']],
        });
    });

    it('의존성이 없으면 필드도 missing도 없다', async () => {
        const snapshot = await collectKrCloseSnapshot(INPUT, makeDeps());

        expect({
            hasMoves: 'stockMoves' in snapshot,
            missing: snapshot.missing,
        }).toEqual({ hasMoves: false, missing: [] });
    });

    it('읽기가 던지면 missing에 적는다', async () => {
        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({
                getStockMoves: vi.fn().mockRejectedValue(new Error('yahoo')),
            })
        );

        expect({
            hasMoves: 'stockMoves' in snapshot,
            missing: snapshot.missing,
        }).toEqual({ hasMoves: false, missing: ['stockMoves'] });
    });
});

describe('collectKrCloseSnapshot: 원/달러', () => {
    /** 거래일 → 그날 15:30 KST의 원/달러. */
    const closes = (table: Record<string, number>) =>
        vi.fn(async (date: string) => table[date] ?? null);

    beforeEach(() => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('가격은 글을 쓰는 시각이 아니라 이 세션 마감 시각 것이고, 직전 거래일 마감과 견준다', async () => {
        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({
                readFxAtKrClose: closes({
                    '2026-12-11': 1344.3800048,
                    '2026-12-10': 1322.1800537,
                }),
            })
        );

        expect(snapshot.fx).toEqual([
            {
                symbol: 'USDKRW',
                nameKo: '원/달러',
                price: 1344.38,
                changePct: 1.68,
                asOf: '2026-12-11T06:30:00.000Z',
            },
        ]);
    });

    it('이 세션 마감 시각 값만 못 읽으면 지금 가격을 직전 마감과 견준다', async () => {
        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({ readFxAtKrClose: closes({ '2026-12-10': 1438 }) })
        );

        expect(snapshot.fx[0]).toMatchObject({
            price: 1452.3,
            changePct: 0.99,
        });
    });

    it('직전 마감 값을 못 읽으면 환율 행을 빼고 missing에 적는다', async () => {
        const snapshot = await collectKrCloseSnapshot(
            INPUT,
            makeDeps({ readFxAtKrClose: closes({ '2026-12-11': 1344.38 }) })
        );

        expect({ fx: snapshot.fx, missing: snapshot.missing }).toEqual({
            fx: [],
            missing: ['fx'],
        });
    });
});
