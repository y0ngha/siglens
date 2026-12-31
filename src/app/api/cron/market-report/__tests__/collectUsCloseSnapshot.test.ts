import type {
    MarketQuote,
    MarketSummaryData,
    NewsAnalysisResponse,
} from '@y0ngha/siglens-core';
import {
    issueRecord,
    unbriefedIssueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import type { FreshTreasuryRates } from '@/entities/economy/api/treasuryRatesCache';
import type { EconomicCalendarEventWithAnalysis } from '@/entities/economy/model';
import type { MacroSnapshotRow } from '@/entities/macro-snapshot/model';
import type { SnapshotTreasury } from '@/entities/market-article/model';
import type { NextSessionCalendar } from '@/entities/market-calendar/model';
import type { MarketNewsRow } from '@/entities/market-news/model';
import {
    SNAPSHOT_NEWS_LIMIT,
    collectUsCloseSnapshot,
    toSources,
    type CollectDeps,
    type CollectInput,
} from '../collectUsCloseSnapshot';
import { buildExpectationsDisplayFixture } from './fixtures/expectationsDisplay';

// 2026-12-09 (수) 장 마감은 21:00 UTC(EST). 글은 21:24 UTC에 쓴다. 다음 거래일은 12월 10일.
const CLOSE_MS = Date.parse('2026-12-09T21:00:00Z');
const INPUT: CollectInput = {
    sessionDate: '2026-12-09',
    earlyClose: false,
    closeAtMs: CLOSE_MS,
    now: new Date('2026-12-09T21:24:11.482Z'),
    // 마지막 tick: 공식 종가를 확인 못 해도 FMP 값으로 싣는다. 기다리는 경로는 아래 `공식 종가` 묶음이 본다.
    waitForOfficialClose: false,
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

/**
 * `macro_snapshots` 가짜. 마감(2026-12-09 21:00Z)과 전 거래일 같은 ET 시각(2026-12-08 21:00Z) 슬롯을 종목마다 둔다.
 * `readNearest`처럼 허용 오차 안에서 가장 가까운 행을 돌려준다. 값은 종목마다 달라 서로 바뀌어도 단언이 잡는다.
 */
const SLOT_CLOSE = Date.parse('2026-12-09T21:00:00Z');
const SLOT_PREV = Date.parse('2026-12-08T21:00:00Z');

function macroRow(
    instrument: string,
    slotMs: number,
    price: number,
    changePct: number | null
): MacroSnapshotRow {
    return {
        slotAt: new Date(slotMs),
        instrument,
        price,
        changePct,
        quoteAt: new Date(slotMs + 120_000),
        source: 'yahoo',
    };
}

/** 종목 → [마감 값(가격, 등락률), 전일 같은 시각 가격]. */
const MACRO_CLOSE: Record<string, [number, number | null, number]> = {
    '^GSPC': [6071.17, 0.03, 6050],
    '^RUT': [2343.57, 0.78, 2300],
    GCUSD: [4021.3, 0.62, 4000],
    '^NDX': [21500.5, 0.16, 21400],
    'CL=F': [58.2, -1.4, 59],
    'NG=F': [3.45, 2.1, 3.3],
    'DX-Y.NYB': [104.25, 0.1, 104.5],
    'KRW=X': [1432.5, -0.2, 1440],
    BTCUSD: [101250.75, 1.8, 100000],
};

function macroRows(
    table: Record<string, [number, number | null, number]> = MACRO_CLOSE
): MacroSnapshotRow[] {
    return Object.entries(table).flatMap(([instrument, [price, pct, prev]]) => [
        macroRow(instrument, SLOT_CLOSE, price, pct),
        macroRow(instrument, SLOT_PREV, prev, null),
    ]);
}

function fakeMacroReader(
    rows: readonly MacroSnapshotRow[]
): CollectDeps['readMacroNearest'] {
    return vi.fn(async (instrument, at, toleranceMin) => {
        const within = rows
            .filter(
                row =>
                    row.instrument === instrument &&
                    Math.abs(row.slotAt.getTime() - at.getTime()) <=
                        toleranceMin * 60_000
            )
            .toSorted(
                (a, b) =>
                    Math.abs(a.slotAt.getTime() - at.getTime()) -
                    Math.abs(b.slotAt.getTime() - at.getTime())
            );
        return within[0] ?? null;
    });
}

const MACRO_SYMBOLS = ['^NDX', 'CL=F', 'NG=F', 'DX-Y.NYB', 'KRW=X', 'BTCUSD'];

const digestAt = (generatedAtMs: number, digest = DIGEST) => ({
    digest,
    generatedAt: new Date(generatedAtMs).toISOString(),
});

function makeDeps(overrides: Partial<CollectDeps> = {}): CollectDeps {
    return {
        ingestGeneralNews: vi.fn().mockResolvedValue({ status: 'done' }),
        getMarketSummary: vi.fn().mockResolvedValue(SUMMARY),
        getQuote: vi.fn().mockResolvedValue(GOLD),
        getTreasury: vi.fn().mockResolvedValue(FRESH_TREASURY),
        loadPreviousTreasury: vi.fn().mockResolvedValue(PREVIOUS_TREASURY),
        getOfficialQuotes: vi.fn().mockResolvedValue(new Map()),
        readPreviousClose: vi.fn().mockResolvedValue(null),
        readGoldDayChange: vi.fn().mockResolvedValue(null),
        getCalendar: vi.fn().mockResolvedValue(CALENDAR),
        resolveEventLabels: vi.fn().mockResolvedValue({
            'Core CPI MoM': '근원 소비자물가지수(전월 대비)',
        }),
        loadNextSessionCalendar: vi.fn().mockResolvedValue(NEXT),
        readBriefing: vi.fn().mockResolvedValue(BRIEFING),
        readDigest: vi.fn().mockResolvedValue(digestAt(CLOSE_MS)),
        regenerateDigest: vi.fn().mockResolvedValue(null),
        listGeneralNews: vi
            .fn()
            .mockResolvedValue([newsRow(1), newsRow(2), newsRow(3)]),
        readMacroNearest: fakeMacroReader(macroRows()),
        readExpectations: vi
            .fn()
            .mockResolvedValue(buildExpectationsDisplayFixture()),
        readActiveIssues: vi.fn().mockResolvedValue([]),
        ...overrides,
    };
}

describe('toSources: 발행처 이름', () => {
    const SINCE = Date.parse('2026-12-09T00:00:00Z');
    const UNTIL = Date.parse('2026-12-09T23:00:00Z');
    const naverRow = (index: number, url: string) =>
        newsRow(index, { source: 'Naver News', url });
    const publishersOf = (rows: MarketNewsRow[]) =>
        toSources(rows, SINCE, UNTIL).map(source => source.publisher);

    it('이름을 아는 호스트는 매체 이름, 모르는 호스트는 플랫폼 표기, FMP 기사는 source 그대로다', () => {
        expect(
            publishersOf([
                naverRow(1, 'https://www.mk.co.kr/news/1'),
                naverRow(2, 'https://www.press9.kr/news/2'),
                newsRow(3, { source: 'Reuters' }),
                // FMP는 발행처가 없으면 사이트 주소를 준다. 네이버 기사가 아니므로 플랫폼 표기로 바꾸지 않는다.
                newsRow(4, { source: 'example-wire.com' }),
            ])
        ).toEqual(['매일경제', 'Naver News', 'Reuters', 'example-wire.com']);
    });

    it('이름 모르는 두 호스트는 저장 값이 같아도 매체 상한에서는 두 곳으로 센다', () => {
        // 앞의 30건은 한 도메인, 가장 오래된 2건만 다른 도메인이다. 저장 값(`Naver News`)으로 접어 세면 매체 상한에 걸린 뒤
        // 남는 자리를 최신순으로 채워 오래된 2건이 빠진다. 분류 상한이 끼지 않게 분류는 비운다.
        const rows = Array.from({ length: 32 }, (_, i) =>
            newsRow(i + 1, {
                source: 'Naver News',
                category: null,
                url:
                    i < 30
                        ? `https://www.press9.kr/news/${i}`
                        : `https://www.00news.co.kr/news/${i}`,
            })
        );

        const urls = toSources(rows, SINCE, UNTIL).map(source => source.url);

        expect(urls).toHaveLength(SNAPSHOT_NEWS_LIMIT);
        expect(urls).toContain('https://www.00news.co.kr/news/30');
        expect(urls).toContain('https://www.00news.co.kr/news/31');
    });
});

describe('collectUsCloseSnapshot', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('모든 소스가 오면 스냅샷 계약대로 모은다', async () => {
        const snapshot = await collectUsCloseSnapshot(INPUT, makeDeps());

        expect(snapshot).toMatchObject({
            schemaVersion: 3,
            market: 'us',
            kind: 'close',
            sessionDate: '2026-12-09',
            earlyClose: false,
            collectedAt: '2026-12-09T21:24:11.482Z',
            missing: [],
        });
    });

    it('지수와 섹터는 소수 둘째 자리로 반올림하고 한글명을 쓴다(정규 마감일의 지수에는 같은 시각 대비가 없다)', async () => {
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

    it('금 시세에 시각이 없으면 시각 없이 싣는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                getQuote: vi
                    .fn()
                    .mockResolvedValue({ ...GOLD, timestamp: undefined }),
            })
        );

        expect(snapshot.assets[0]).toMatchObject({
            symbol: 'GCUSD',
            asOf: null,
        });
    });

    it('금 시세는 공급자 시각을 asOf로 싣는다', async () => {
        const deps = makeDeps();
        const snapshot = await collectUsCloseSnapshot(INPUT, deps);

        expect({
            gold: snapshot.assets[0],
            symbolAsked: vi.mocked(deps.getQuote).mock.calls.map(([s]) => s),
        }).toEqual({
            gold: {
                symbol: 'GCUSD',
                nameKo: '금',
                price: 4021.3,
                changePct: 0.62,
                asOf: '2026-12-09T21:10:00.000Z',
                vsPrevSameTimePct: 0.53,
            },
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

        // 금만 빠지고 거시 자산은 그대로다.
        expect({
            symbols: snapshot.assets.map(row => row.symbol),
            missing: snapshot.missing,
        }).toEqual({
            symbols: MACRO_SYMBOLS,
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

    it('직전 값은 세션 날짜가 아니라 새 금리의 기준일 앞에서 찾는다', async () => {
        const loadPreviousTreasury = vi.fn().mockResolvedValue(null);

        await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                getTreasury: vi.fn().mockResolvedValue({
                    ...FRESH_TREASURY,
                    treasury: { date: '2026-12-08', year2: 4.1, year10: 4.3 },
                }),
                loadPreviousTreasury,
            })
        );

        expect(loadPreviousTreasury).toHaveBeenCalledWith('2026-12-08');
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

    it('분석이 매긴 강세·약세는 싣고, 분석 전이면 필드를 두지 않는다', async () => {
        const analyzed = CALENDAR.map(row =>
            row.event === 'Core CPI MoM'
                ? { ...row, sentiment: 'bearish' as const }
                : row
        );
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ getCalendar: vi.fn().mockResolvedValue(analyzed) })
        );

        expect(snapshot.releasedToday[0].sentiment).toBe('bearish');
        expect(snapshot.releasedToday[1]).not.toHaveProperty('sentiment');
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

    describe('다이제스트의 생성 시각', () => {
        const FRESH = { ...DIGEST, currentDriverKo: '마감 뒤에 쓴 글' };
        const driverWith = async (
            saved: ReturnType<typeof digestAt> | null,
            regenerateDigest: CollectDeps['regenerateDigest']
        ) => {
            const snapshot = await collectUsCloseSnapshot(
                INPUT,
                makeDeps({
                    readDigest: vi.fn().mockResolvedValue(saved),
                    regenerateDigest,
                })
            );
            return {
                driver: snapshot.newsDigest?.currentDriverKo ?? null,
                missing: snapshot.missing,
            };
        };

        it('마감 순간이나 그 뒤에 만든 글은 그대로 쓰고 새로 만들지 않는다', async () => {
            const regenerate = vi.fn();

            await expect(
                driverWith(digestAt(CLOSE_MS), regenerate)
            ).resolves.toEqual({ driver: DIGEST.currentDriverKo, missing: [] });
            expect(regenerate).not.toHaveBeenCalled();
        });

        it.each([
            ['마감 1ms 전에 만든 글이', digestAt(CLOSE_MS - 1)],
            ['저장된 글이 없어', null],
        ])('%s면 한 번 새로 만들어 쓴다', async (_label, saved) => {
            const regenerate = vi
                .fn()
                .mockResolvedValue(digestAt(CLOSE_MS + 1, FRESH));

            await expect(driverWith(saved, regenerate)).resolves.toEqual({
                driver: '마감 뒤에 쓴 글',
                missing: [],
            });
            expect(regenerate).toHaveBeenCalledTimes(1);
        });

        it.each([
            ['null이면', vi.fn().mockResolvedValue(null)],
            ['던지면', vi.fn().mockRejectedValue(new Error('llm down'))],
        ])(
            '새로 만들기가 %s 마감 전 글로 물러나지 않고 비운다',
            async (_label, regenerate) => {
                await expect(
                    driverWith(digestAt(CLOSE_MS - 1), regenerate)
                ).resolves.toEqual({ driver: null, missing: [] });
            }
        );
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

describe('collectUsCloseSnapshot: 스냅샷 v2 (macro_snapshots)', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    // WTI·천연가스는 연속 선물이라 두 슬롯 값이 다 있어도 같은 시각 대비를 싣지 않는다.
    it('금 다음에 나스닥 100·WTI·천연가스·달러 인덱스·원/달러·비트코인을 마감 슬롯 값으로 싣는다', async () => {
        const snapshot = await collectUsCloseSnapshot(INPUT, makeDeps());

        expect(snapshot.assets.slice(1)).toEqual([
            {
                symbol: '^NDX',
                nameKo: '나스닥 100',
                price: 21500.5,
                changePct: 0.16,
                asOf: '2026-12-09T21:02:00.000Z',
                vsPrevSameTimePct: 0.47,
            },
            {
                symbol: 'CL=F',
                nameKo: 'WTI',
                price: 58.2,
                changePct: -1.4,
                asOf: '2026-12-09T21:02:00.000Z',
            },
            {
                symbol: 'NG=F',
                nameKo: '천연가스',
                price: 3.45,
                changePct: 2.1,
                asOf: '2026-12-09T21:02:00.000Z',
            },
            {
                symbol: 'DX-Y.NYB',
                nameKo: '달러 인덱스',
                price: 104.25,
                changePct: 0.1,
                asOf: '2026-12-09T21:02:00.000Z',
                vsPrevSameTimePct: -0.24,
            },
            {
                symbol: 'KRW=X',
                nameKo: '원/달러',
                price: 1432.5,
                changePct: -0.2,
                asOf: '2026-12-09T21:02:00.000Z',
                vsPrevSameTimePct: -0.52,
            },
            {
                symbol: 'BTCUSD',
                nameKo: '비트코인',
                price: 101250.75,
                changePct: 1.8,
                asOf: '2026-12-09T21:02:00.000Z',
                vsPrevSameTimePct: 1.25,
            },
        ]);
    });

    it('섹터 ETF는 macro_snapshots에 없어 같은 시각 대비 값이 없다(필드도 없다)', async () => {
        const snapshot = await collectUsCloseSnapshot(INPUT, makeDeps());

        expect(snapshot.sectors.map(row => 'vsPrevSameTimePct' in row)).toEqual(
            [false, false]
        );
    });

    it('저장(JSON) 왕복 뒤에도 값이 같다 — undefined 필드를 만들지 않는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                readMacroNearest: fakeMacroReader(
                    macroRows({ ...MACRO_CLOSE, 'CL=F': [58.2, -1.4, 0] })
                ),
            })
        );

        expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);
    });

    it('마감 슬롯은 마감 시각(±10분), 비교 슬롯은 같은 ET 시각의 전 거래일로 읽는다', async () => {
        const deps = makeDeps();
        await collectUsCloseSnapshot(INPUT, deps);

        const calls = vi
            .mocked(deps.readMacroNearest)
            .mock.calls.map(([instrument, at, tolerance]) => ({
                instrument,
                at: at.toISOString(),
                tolerance,
            }));
        expect({
            close: calls.filter(c => c.at === '2026-12-09T21:00:00.000Z')
                .length,
            previous: calls.filter(c => c.at === '2026-12-08T21:00:00.000Z')
                .length,
            tolerances: [...new Set(calls.map(c => c.tolerance))],
            gspc: calls.some(c => c.instrument === '^GSPC'),
        }).toEqual({ close: 7, previous: 7, tolerances: [10], gspc: false });
    });

    it('월요일 마감은 금요일 같은 시각과 비교한다(주말을 건너뛴다)', async () => {
        const monday = Date.parse('2026-12-14T21:00:00Z');
        const friday = Date.parse('2026-12-11T21:00:00Z');
        const rows = Object.entries(MACRO_CLOSE).flatMap(
            ([instrument, [price, pct, prev]]) => [
                macroRow(instrument, monday, price, pct),
                macroRow(instrument, friday, prev, null),
                // 일요일 같은 시각의 값은 있어도 쓰지 않는다.
                macroRow(
                    instrument,
                    Date.parse('2026-12-13T21:00:00Z'),
                    1,
                    null
                ),
            ]
        );
        const snapshot = await collectUsCloseSnapshot(
            {
                ...INPUT,
                sessionDate: '2026-12-14',
                closeAtMs: monday,
                now: new Date('2026-12-14T21:24:00Z'),
            },
            makeDeps({ readMacroNearest: fakeMacroReader(rows) })
        );

        expect(
            snapshot.assets.find(row => row.symbol === '^NDX')
                ?.vsPrevSameTimePct
        ).toBe(0.47);
    });

    it('서머타임 전환 주 월요일(EDT 20:00Z)은 금요일(EST) 21:00Z와 비교한다 — ET 시각이 같다', async () => {
        const mondayEdt = Date.parse('2026-03-09T20:00:00Z');
        const fridayEst = Date.parse('2026-03-06T21:00:00Z');
        // UTC로 24시간 전(일요일 20:00Z)이나 3일 전 같은 UTC 시각(금요일 20:00Z)에 값을 두면 틀린 슬롯이다.
        const rows = Object.entries(MACRO_CLOSE).flatMap(
            ([instrument, [price, pct, prev]]) => [
                macroRow(instrument, mondayEdt, price, pct),
                macroRow(instrument, fridayEst, prev, null),
                macroRow(
                    instrument,
                    Date.parse('2026-03-06T20:00:00Z'),
                    1,
                    null
                ),
            ]
        );
        const snapshot = await collectUsCloseSnapshot(
            {
                ...INPUT,
                sessionDate: '2026-03-09',
                closeAtMs: mondayEdt,
                now: new Date('2026-03-09T20:24:00Z'),
            },
            makeDeps({ readMacroNearest: fakeMacroReader(rows) })
        );

        expect(
            snapshot.assets.find(row => row.symbol === '^NDX')
                ?.vsPrevSameTimePct
        ).toBe(0.47);
    });

    it('반장일(13:00 ET)은 마감 슬롯도 비교 슬롯도 13:00 ET다', async () => {
        const earlyClose = Date.parse('2026-11-27T18:00:00Z');
        const wednesday = Date.parse('2026-11-25T18:00:00Z');
        const rows = Object.entries(MACRO_CLOSE).flatMap(
            ([instrument, [price, pct, prev]]) => [
                macroRow(instrument, earlyClose, price, pct),
                macroRow(instrument, wednesday, prev, null),
            ]
        );
        const snapshot = await collectUsCloseSnapshot(
            {
                ...INPUT,
                sessionDate: '2026-11-27',
                earlyClose: true,
                closeAtMs: earlyClose,
                now: new Date('2026-11-27T18:24:00Z'),
            },
            makeDeps({ readMacroNearest: fakeMacroReader(rows) })
        );

        expect(snapshot.indices[0].vsPrevSameTimePct).toBe(0.35);
    });

    it('마감 슬롯이 어긋난 자산은 행을 빼고 그 자산 이름을 missing에 적는다', async () => {
        const { 'CL=F': _wti, BTCUSD: _btc, ...rest } = MACRO_CLOSE;
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ readMacroNearest: fakeMacroReader(macroRows(rest)) })
        );

        expect({
            symbols: snapshot.assets.map(row => row.symbol),
            missing: snapshot.missing,
        }).toEqual({
            symbols: ['GCUSD', '^NDX', 'NG=F', 'DX-Y.NYB', 'KRW=X'],
            missing: ['bitcoin', 'wti'],
        });
    });

    it('마감 슬롯이 허용 오차(10분) 밖이면 없는 것으로 본다', async () => {
        const stale = macroRows().map(row =>
            row.slotAt.getTime() === SLOT_CLOSE
                ? { ...row, slotAt: new Date(SLOT_CLOSE - 15 * 60_000) }
                : row
        );
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ readMacroNearest: fakeMacroReader(stale) })
        );

        expect(snapshot.assets.map(row => row.symbol)).toEqual(['GCUSD']);
        expect(snapshot.missing).toEqual(
            expect.arrayContaining([
                'bitcoin',
                'dollarIndex',
                'naturalGas',
                'ndx',
                'usdKrw',
                'wti',
            ])
        );
    });

    it('소스가 등락률을 주지 않은 자산(null)은 0으로 채우지 않고 뺀다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                readMacroNearest: fakeMacroReader(
                    macroRows({ ...MACRO_CLOSE, 'NG=F': [3.45, null, 3.3] })
                ),
            })
        );

        expect({
            hasNaturalGas: snapshot.assets.some(row => row.symbol === 'NG=F'),
            missing: snapshot.missing,
        }).toEqual({ hasNaturalGas: false, missing: ['naturalGas'] });
    });

    it('전 거래일 슬롯이 없는 종목은 자산 행은 싣고 같은 시각 대비 값만 뺀다', async () => {
        const noPrevious = macroRows().filter(
            row =>
                !(
                    row.slotAt.getTime() === SLOT_PREV &&
                    row.instrument === 'KRW=X'
                )
        );
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ readMacroNearest: fakeMacroReader(noPrevious) })
        );

        const krw = snapshot.assets.find(row => row.symbol === 'KRW=X');
        expect({
            krw: krw?.price,
            hasSameTime: krw !== undefined && 'vsPrevSameTimePct' in krw,
            missing: snapshot.missing,
        }).toEqual({ krw: 1432.5, hasSameTime: false, missing: [] });
    });

    it('전 거래일 가격이 0이면 같은 시각 대비를 계산하지 않는다(0으로 나누지 않는다)', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                readMacroNearest: fakeMacroReader(
                    macroRows({ ...MACRO_CLOSE, 'CL=F': [58.2, -1.4, 0] })
                ),
            })
        );

        const wti = snapshot.assets.find(row => row.symbol === 'CL=F');
        expect(wti !== undefined && 'vsPrevSameTimePct' in wti).toBe(false);
    });

    it('전 거래일 슬롯이 하나도 없으면 sameTime을 missing에 적는다', async () => {
        const closeOnly = macroRows().filter(
            row => row.slotAt.getTime() === SLOT_CLOSE
        );
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ readMacroNearest: fakeMacroReader(closeOnly) })
        );

        expect({
            missing: snapshot.missing,
            withSameTime: [...snapshot.indices, ...snapshot.assets].filter(
                row => 'vsPrevSameTimePct' in row
            ).length,
        }).toEqual({ missing: ['sameTime'], withSameTime: 0 });
    });

    it('macro_snapshots를 읽다 던져도 던지지 않고 macro 하나만 missing에 적는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                readMacroNearest: vi
                    .fn()
                    .mockRejectedValue(new Error('connection refused')),
            })
        );

        expect({
            schemaVersion: snapshot.schemaVersion,
            symbols: snapshot.assets.map(row => row.symbol),
            indexHasSameTime: 'vsPrevSameTimePct' in snapshot.indices[0],
            missing: snapshot.missing,
        }).toEqual({
            schemaVersion: 3,
            symbols: ['GCUSD'],
            indexHasSameTime: false,
            missing: ['macro'],
        });
    });

    it('macro_snapshots가 완전히 비어 있어도(배포 직후) 글에 필요한 나머지는 모은다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ readMacroNearest: vi.fn().mockResolvedValue(null) })
        );

        expect({
            symbols: snapshot.assets.map(row => row.symbol),
            missing: snapshot.missing,
        }).toEqual({
            symbols: ['GCUSD'],
            missing: [
                'bitcoin',
                'dollarIndex',
                'naturalGas',
                'ndx',
                'sameTime',
                'usdKrw',
                'wti',
            ],
        });
    });

    describe('시장 기대(v3)', () => {
        it('시장 기대 화면과 같은 모델에서 다음 FOMC·CPI·고용 줄을 뽑는다', async () => {
            const readExpectations = vi
                .fn()
                .mockResolvedValue(buildExpectationsDisplayFixture());

            const snapshot = await collectUsCloseSnapshot(
                INPUT,
                makeDeps({ readExpectations })
            );

            expect(readExpectations).toHaveBeenCalledWith(INPUT.now);
            expect(
                snapshot.schemaVersion === 3 &&
                    snapshot.expectations?.rows.map(row => row.sourceKind)
            ).toEqual([
                'futures',
                'prediction_market',
                'prediction_market',
                'prediction_market',
            ]);
            expect(snapshot.missing).not.toContain('expectations');
        });

        it('읽다 던져도 던지지 않고 expectations를 null로 두고 missing에 적는다', async () => {
            const snapshot = await collectUsCloseSnapshot(
                INPUT,
                makeDeps({
                    readExpectations: vi
                        .fn()
                        .mockRejectedValue(new Error('redis down')),
                })
            );

            expect({
                expectations:
                    snapshot.schemaVersion === 3
                        ? snapshot.expectations
                        : 'not v3',
                missing: snapshot.missing,
            }).toEqual({ expectations: null, missing: ['expectations'] });
        });

        it('싣을 줄이 없으면(빈 화면 모델) null과 missing이다', async () => {
            const snapshot = await collectUsCloseSnapshot(
                INPUT,
                makeDeps({
                    readExpectations: vi.fn().mockResolvedValue(
                        buildExpectationsDisplayFixture({
                            rates: [],
                            macro: [],
                        })
                    ),
                })
            );

            expect({
                expectations:
                    snapshot.schemaVersion === 3
                        ? snapshot.expectations
                        : 'not v3',
                missing: snapshot.missing,
            }).toEqual({ expectations: null, missing: ['expectations'] });
        });
    });

    describe('주요 이슈(v3 선택 필드)', () => {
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

            const snapshot = await collectUsCloseSnapshot(
                INPUT,
                makeDeps({ readActiveIssues })
            );

            expect(readActiveIssues).toHaveBeenCalledWith(INPUT.now);
            expect(
                snapshot.schemaVersion === 3 && snapshot.activeIssues
            ).toEqual([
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
            const snapshot = await collectUsCloseSnapshot(INPUT, makeDeps());

            expect('activeIssues' in snapshot).toBe(false);
            expect(snapshot.missing).not.toContain('activeIssues');
        });

        it('읽기에 실패해도 글을 막지 않고 필드 없이, missing에도 적지 않고 나간다', async () => {
            const snapshot = await collectUsCloseSnapshot(
                INPUT,
                makeDeps({
                    readActiveIssues: vi
                        .fn()
                        .mockRejectedValue(new Error('db down')),
                })
            );

            expect('activeIssues' in snapshot).toBe(false);
            expect(snapshot.missing).not.toContain('activeIssues');
        });

        it('저장소가 미검증 이슈를 섞어 줘도 싣지 않는다', async () => {
            const snapshot = await collectUsCloseSnapshot(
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

const ORCL_OUTCOME = {
    symbol: 'ORCL',
    nameKo: '오라클',
    timing: 'amc' as const,
    epsActual: 1.23,
    epsEstimated: 1.1,
    revenueActual: 12_300_000_000,
    revenueEstimated: 12_000_000_000,
    reaction: { session: 'after-hours' as const, changePct: 3.2 },
};

describe('collectUsCloseSnapshot: 실적 결과·발언 요지', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('전 거래일과 세션 날짜의 실적 결과를 close 모드로 읽어 싣는다', async () => {
        const readEarningsOutcomes = vi.fn().mockResolvedValue([ORCL_OUTCOME]);

        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ readEarningsOutcomes })
        );

        expect({
            todayEarnings:
                snapshot.schemaVersion === 3 && snapshot.todayEarnings,
            missing: snapshot.missing.includes('todayEarnings'),
        }).toEqual({
            todayEarnings: [ORCL_OUTCOME],
            missing: false,
        });
        expect(readEarningsOutcomes).toHaveBeenCalledWith({
            slices: [{ date: '2026-12-08' }, { date: '2026-12-09' }],
            mode: 'close',
            now: INPUT.now,
            closeAtMs: CLOSE_MS,
        });
    });

    it('실적 읽기가 실패하면 필드를 빼고 missing에 적는다(글은 계속)', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                readEarningsOutcomes: vi
                    .fn()
                    .mockRejectedValue(new Error('fmp')),
            })
        );

        expect('todayEarnings' in snapshot).toBe(false);
        expect(snapshot.missing).toContain('todayEarnings');
    });

    it('종목이 없으면(빈 결과) 필드를 싣지 않고 missing도 아니다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ readEarningsOutcomes: vi.fn().mockResolvedValue([]) })
        );

        expect('todayEarnings' in snapshot).toBe(false);
        expect(snapshot.missing).not.toContain('todayEarnings');
    });

    it('그날 발언 기사를 요지로 싣고 글의 기사 목록에 이어 붙인다', async () => {
        const trump = newsRow(9, {
            titleEn: 'Trump says tariffs on China will rise',
            summaryKo: '트럼프 대통령이 중국 관세 인상을 말했어요.',
            // 09일 00:00 ET = 05:00Z 이후.
            publishedAt: '2026-12-09T18:00:00Z',
            url: 'https://example.com/news/trump',
        });
        const stale = newsRow(8, {
            titleEn: 'Trump says tariffs on Mexico will rise',
            publishedAt: '2026-12-09T04:59:00Z',
            url: 'https://example.com/news/stale',
        });
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                listGeneralNews: vi
                    .fn()
                    .mockResolvedValue([newsRow(1), trump, stale]),
            })
        );

        const remark =
            snapshot.schemaVersion === 3 ? snapshot.remarks?.[0] : undefined;
        expect(remark).toEqual({
            speaker: '트럼프',
            role: '미국 대통령',
            event: null,
            items: [
                {
                    summary: '트럼프 대통령이 중국 관세 인상을 말했어요.',
                    outlet: 'Reuters',
                    sourceId: expect.stringMatching(/^news-\d+$/),
                    publishedAt: '2026-12-09T18:00:00.000Z',
                },
            ],
        });
        // 인용하는 id는 기사 목록에 실제로 있다.
        expect(snapshot.news.map(item => item.id)).toContain(
            remark?.items[0].sourceId
        );
    });

    it('그날 일정의 연설 인물만 발언 대상이고 다음 세션 일정의 인물은 아니다', async () => {
        const speechRow = (index: number, name: string) =>
            newsRow(index, {
                titleEn: `Fed ${name} says rates can fall`,
                summaryKo: `${name} 이사가 금리를 말했어요.`,
                publishedAt: '2026-12-09T18:00:00Z',
                url: `https://example.com/news/${name}`,
            });
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                getCalendar: vi.fn().mockResolvedValue([
                    event({
                        event: 'Fed Waller Speech',
                        date: '2026-12-09 15:00:00',
                    }),
                    event({
                        event: 'Fed Barr Speech',
                        date: '2026-12-10 15:00:00',
                    }),
                ]),
                listGeneralNews: vi
                    .fn()
                    .mockResolvedValue([
                        speechRow(7, 'Waller'),
                        speechRow(8, 'Barr'),
                    ]),
            })
        );

        const speakers =
            snapshot.schemaVersion === 3
                ? snapshot.remarks?.map(remark => remark.speaker)
                : undefined;
        expect(speakers).toEqual(['월러']);
    });

    it('한국어 네이버 뉴스의 연준 의장 발언도 발언 요지에 싣고 missing에는 영향이 없다', async () => {
        const naver = newsRow(9, {
            source: 'Naver News',
            titleEn:
                '워시 연준 의장 "주가 등락에 집중하지 않아"…월가 기대 약화',
            titleKo:
                '워시 연준 의장 "주가 등락에 집중하지 않아"…월가 기대 약화',
            summaryKo: null,
            publishedAt: '2026-12-09T18:00:00Z',
            url: 'https://www.polinews.co.kr/news/articleView.html?idxno=1',
            symbol: '__NEWS_KR__',
        });
        const listKrNews = vi.fn().mockResolvedValue([naver]);
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ listKrNews })
        );

        const remark =
            snapshot.schemaVersion === 3 ? snapshot.remarks?.[0] : undefined;
        expect(remark?.speaker).toBe('워시');
        expect(remark?.items.map(item => item.outlet)).toEqual(['폴리뉴스']);
        expect(snapshot.missing).toEqual([]);
        // 발언 기사는 글의 기사 목록에 이어 붙고 `sourceId`가 그 id다.
        expect(
            snapshot.news.find(item => item.id === remark?.items[0].sourceId)
                ?.url
        ).toBe(naver.url);
    });

    it('한국어 뉴스 읽기가 주입되지 않았으면 읽지 않고 오류도 남기지 않는다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});

        await collectUsCloseSnapshot(INPUT, makeDeps());

        expect(error).not.toHaveBeenCalled();
        error.mockRestore();
    });

    it('한국어 뉴스를 못 읽어도 글은 계속되고 missing에 적지 않는다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ listKrNews: vi.fn().mockRejectedValue(new Error('db')) })
        );

        expect(snapshot.missing).toEqual([]);
        expect(error).toHaveBeenCalledTimes(1);
        error.mockRestore();
    });

    it('연준 공식 발언(RSS) 행도 발언 요지에 싣고 missing에는 영향이 없다', async () => {
        const official = newsRow(10, {
            source: 'Federal Reserve',
            titleEn:
                "Fed's Warsh: Economic Outlook (speech at the Economic Club of New York)",
            titleKo: null,
            summaryKo: null,
            publishedAt: '2026-12-09T17:00:00Z',
            url: 'https://www.federalreserve.gov/newsevents/speech/warsh20261209a.htm',
            symbol: '__FED_REMARKS__',
        });
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ listFedRemarks: vi.fn().mockResolvedValue([official]) })
        );

        const remark =
            snapshot.schemaVersion === 3 ? snapshot.remarks?.[0] : undefined;
        expect(remark?.speaker).toBe('워시');
        expect(remark?.items.map(item => item.outlet)).toEqual([
            'Federal Reserve',
        ]);
        expect(snapshot.missing).toEqual([]);
    });

    it('연준 공식 발언 읽기가 주입되지 않았으면 읽지 않고, 못 읽어도 missing에 적지 않는다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});

        await collectUsCloseSnapshot(INPUT, makeDeps());
        expect(error).not.toHaveBeenCalled();

        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                listFedRemarks: vi.fn().mockRejectedValue(new Error('rss')),
            })
        );
        expect(snapshot.missing).toEqual([]);
        expect(error).toHaveBeenCalledTimes(1);
        error.mockRestore();
    });

    it('발언 기사가 없으면 remarks 필드가 없다', async () => {
        const snapshot = await collectUsCloseSnapshot(INPUT, makeDeps());

        expect('remarks' in snapshot).toBe(false);
    });
});

describe('collectUsCloseSnapshot: 금리 곡선·물가연동', () => {
    const CURVE = {
        asOf: '2026-12-08',
        month3: 3.92,
        year30: 4.71,
        prevMonth3: 3.93,
        prevYear30: 4.7,
    };
    const LINKED = {
        real10: { asOf: '2026-12-08', value: 1.85, previous: 1.8 },
        breakeven10: null,
    };
    const v3 = (
        snapshot: Awaited<ReturnType<typeof collectUsCloseSnapshot>>
    ) => (snapshot.schemaVersion === 3 ? snapshot : null);

    it('둘 다 읽히면 스냅샷에 싣고, 물가연동은 세션 날짜로 부른다', async () => {
        const loadInflationLinked = vi.fn().mockResolvedValue(LINKED);

        const snapshot = v3(
            await collectUsCloseSnapshot(
                INPUT,
                makeDeps({
                    getTreasuryCurve: vi.fn().mockResolvedValue(CURVE),
                    loadInflationLinked,
                })
            )
        );

        expect({
            curve: snapshot?.treasuryCurve,
            linked: snapshot?.inflationLinked,
            missing: snapshot?.missing,
            calls: loadInflationLinked.mock.calls,
        }).toEqual({
            curve: CURVE,
            linked: LINKED,
            missing: [],
            calls: [[INPUT.sessionDate]],
        });
    });

    it('의존성이 없으면 필드도 missing도 없다', async () => {
        const snapshot = v3(await collectUsCloseSnapshot(INPUT, makeDeps()));

        expect({
            hasCurve: snapshot !== null && 'treasuryCurve' in snapshot,
            hasLinked: snapshot !== null && 'inflationLinked' in snapshot,
            missing: snapshot?.missing,
        }).toEqual({ hasCurve: false, hasLinked: false, missing: [] });
    });

    it('곡선 행이 없거나 읽기가 던지면 missing에 적고 글은 이어 간다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});

        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                getTreasuryCurve: vi.fn().mockResolvedValue(null),
                loadInflationLinked: vi
                    .fn()
                    .mockRejectedValue(new Error('fred')),
            })
        );

        expect(snapshot.missing).toEqual(['inflationLinked', 'treasuryCurve']);
        error.mockRestore();
    });
});

describe('collectUsCloseSnapshot: 대형주 등락', () => {
    const MOVES = [
        {
            symbol: 'AAPL',
            nameKo: '애플',
            price: 182.4,
            changePct: 1.24,
            asOf: '2026-12-09T21:00:00.000Z',
        },
    ];
    const v3 = (
        snapshot: Awaited<ReturnType<typeof collectUsCloseSnapshot>>
    ) => (snapshot.schemaVersion === 3 ? snapshot : null);

    it('읽히면 스냅샷에 싣는다', async () => {
        const snapshot = v3(
            await collectUsCloseSnapshot(
                INPUT,
                makeDeps({ getStockMoves: vi.fn().mockResolvedValue(MOVES) })
            )
        );

        expect({
            stockMoves: snapshot?.stockMoves,
            missing: snapshot?.missing,
        }).toEqual({ stockMoves: MOVES, missing: [] });
    });

    it('의존성이 없거나 행이 없으면 필드도 missing도 없다', async () => {
        const withoutDep = v3(await collectUsCloseSnapshot(INPUT, makeDeps()));
        const empty = v3(
            await collectUsCloseSnapshot(
                INPUT,
                makeDeps({ getStockMoves: vi.fn().mockResolvedValue([]) })
            )
        );

        expect(
            [withoutDep, empty].map(s => s !== null && 'stockMoves' in s)
        ).toEqual([false, false]);
    });

    it('읽기가 던지면 missing에 적고 글은 이어 간다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});

        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                getStockMoves: vi.fn().mockRejectedValue(new Error('fmp')),
            })
        );

        expect(snapshot.missing).toEqual(['stockMoves']);
        error.mockRestore();
    });
});

describe('collectUsCloseSnapshot: VIX 기간구조·옵션 만기', () => {
    const TERM_ROW = {
        symbol: '^VIX9D',
        nameKo: 'VIX 9D',
        price: 13.2,
        changePct: -2.1,
        asOf: '2026-12-09T21:15:00.000Z',
    };
    const TERM = [
        { ...TERM_ROW, nameKo: 'VIX 9일물' },
        { ...TERM_ROW, symbol: '^VIX3M', nameKo: 'VIX 3개월물', price: 17.4 },
    ];
    const termQuotes = (rows: readonly { symbol: string; price: number }[]) =>
        new Map(
            rows.map(row => [
                row.symbol,
                {
                    price: row.price,
                    changePct: TERM_ROW.changePct,
                    timeIso: TERM_ROW.asOf,
                },
            ])
        );
    const v3 = (
        snapshot: Awaited<ReturnType<typeof collectUsCloseSnapshot>>
    ) => (snapshot.schemaVersion === 3 ? snapshot : null);

    it('두 줄을 다 읽으면 싣고 수집 시각으로 부른다', async () => {
        const getVolatilityTerm = vi.fn().mockResolvedValue(termQuotes(TERM));

        const snapshot = v3(
            await collectUsCloseSnapshot(INPUT, makeDeps({ getVolatilityTerm }))
        );

        expect({
            term: snapshot?.volatilityTerm,
            missing: snapshot?.missing,
            calls: getVolatilityTerm.mock.calls,
        }).toEqual({ term: TERM, missing: [], calls: [[INPUT.now]] });
    });

    it('한 줄만 읽으면 그 줄을 싣고 missing에 한 번 적는다', async () => {
        const snapshot = v3(
            await collectUsCloseSnapshot(
                INPUT,
                makeDeps({
                    getVolatilityTerm: vi
                        .fn()
                        .mockResolvedValue(termQuotes([TERM_ROW])),
                })
            )
        );

        expect(snapshot?.volatilityTerm).toEqual([TERM[0]]);
        expect(snapshot?.missing).toEqual(['volatilityTerm']);
    });

    it('읽기가 던지면 필드 없이 missing에 한 번만 적는다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});

        const snapshot = v3(
            await collectUsCloseSnapshot(
                INPUT,
                makeDeps({
                    getVolatilityTerm: vi
                        .fn()
                        .mockRejectedValue(new Error('yahoo')),
                })
            )
        );

        expect(snapshot !== null && 'volatilityTerm' in snapshot).toBe(false);
        expect(snapshot?.missing).toEqual(['volatilityTerm']);
        error.mockRestore();
    });

    it('다음 거래일이 만기일이 아니면 일정에 만기 필드가 없다', async () => {
        const snapshot = await collectUsCloseSnapshot(INPUT, makeDeps());

        expect('optionExpiry' in snapshot.nextSession).toBe(false);
    });
});

describe('collectUsCloseSnapshot: 공식 종가', () => {
    const AFTER_CLOSE = '2026-12-09T21:31:00.000Z';
    const WAITING: CollectInput = { ...INPUT, waitForOfficialClose: true };

    /** 요약의 지수·섹터에 맞춘 Yahoo 시세. `over`는 심볼별로 덮는다(`null`은 못 읽음). */
    function official(
        over: Record<string, { price: number; changePct?: number } | null> = {}
    ) {
        const rows = [
            ...SUMMARY.indices.map(row => ({ ...row, key: row.fmpSymbol })),
            ...SUMMARY.sectors.map(row => ({ ...row, key: row.symbol })),
        ];
        return vi.fn().mockResolvedValue(
            new Map(
                rows.map(row => {
                    const patch = over[row.key];
                    return [
                        row.key,
                        patch === null
                            ? null
                            : {
                                  price: patch?.price ?? row.price,
                                  changePct:
                                      patch?.changePct ?? row.changesPercentage,
                                  timeIso: AFTER_CLOSE,
                              },
                    ];
                })
            )
        );
    }

    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('지수·섹터는 Yahoo 종가를 FMP 전일 종가에 견줘 싣는다', async () => {
        const getOfficialQuotes = official({
            '^GSPC': { price: 6074.2, changePct: 0.0811 },
            XLE: { price: 94.5, changePct: -1.3 },
        });

        const snapshot = await collectUsCloseSnapshot(
            WAITING,
            makeDeps({ getOfficialQuotes })
        );

        expect({
            index: snapshot.indices[0],
            sector: snapshot.sectors[1],
            asked: getOfficialQuotes.mock.calls,
        }).toMatchObject({
            index: { price: 6074.2, changePct: 0.08 },
            // 전일 종가 94.12 / (1 - 0.009127...) = 94.987 → 94.5는 -0.51%. 배당락만큼 낮은 Yahoo의 -1.3%는 쓰지 않는다.
            sector: { price: 94.5, changePct: -0.51 },
            asked: [[['^GSPC', '^RUT', 'XLK', 'XLE']]],
        });
    });

    it('대형주도 같은 호출에서 읽어 공식 종가와 그 시각으로 바꾸고, 어긋난 종목은 뺀다', async () => {
        const moves = ['AAPL', 'NVDA', 'MSFT'].map(symbol => ({
            symbol,
            nameKo: symbol,
            price: 100,
            changePct: 1,
            asOf: '2026-12-09T21:00:00.000Z',
        }));
        const getOfficialQuotes = vi.fn().mockResolvedValue(
            new Map([
                [
                    'AAPL',
                    { price: 100.2, changePct: 1.2, timeIso: AFTER_CLOSE },
                ],
                ['NVDA', { price: 103, changePct: 4, timeIso: AFTER_CLOSE }],
            ])
        );

        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                getOfficialQuotes,
                getStockMoves: vi.fn().mockResolvedValue(moves),
            })
        );

        expect(snapshot.schemaVersion === 3 && snapshot.stockMoves).toEqual([
            {
                symbol: 'AAPL',
                nameKo: 'AAPL',
                price: 100.2,
                changePct: 1.2,
                asOf: AFTER_CLOSE,
            },
            moves[2],
        ]);
        expect(getOfficialQuotes).toHaveBeenCalledWith([
            '^GSPC',
            '^RUT',
            'XLK',
            'XLE',
            'AAPL',
            'NVDA',
            'MSFT',
        ]);
    });

    it.each([
        ['아직 없음', { '^RUT': null }],
        ['어긋남', { '^RUT': { price: 2343.57, changePct: 1.5 } }],
    ])(
        '마지막 tick이 아닌데 지수의 공식 종가가 %s이면 던져 다음 tick이 다시 읽는다',
        async (_label, over) => {
            await expect(
                collectUsCloseSnapshot(
                    WAITING,
                    makeDeps({ getOfficialQuotes: official(over) })
                )
            ).rejects.toThrow('official close not ready: ^RUT');
        }
    );

    it('시세를 통째로 못 읽으면 모든 지수가 확인 전이라 던진다', async () => {
        await expect(
            collectUsCloseSnapshot(
                WAITING,
                makeDeps({
                    getOfficialQuotes: vi
                        .fn()
                        .mockRejectedValue(new Error('y')),
                })
            )
        ).rejects.toThrow('official close not ready: ^GSPC, ^RUT');
    });

    it('마지막 tick에는 확인 못 한 지수는 FMP 값으로 두고 어긋난 지수는 빼고 missing에 적는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                getOfficialQuotes: official({
                    '^GSPC': null,
                    '^RUT': { price: 2343.57, changePct: 1.5 },
                }),
            })
        );

        expect({
            symbols: snapshot.indices.map(row => row.symbol),
            price: snapshot.indices[0].price,
            missing: snapshot.missing,
        }).toEqual({
            symbols: ['GSPC'],
            price: 6071.17,
            missing: ['indices'],
        });
    });

    it('확인 못 한 심볼은 경고로, 어긋나서 뺀 행은 두 값과 함께 오류로 남긴다', async () => {
        const warn = vi.spyOn(console, 'warn');
        const error = vi.spyOn(console, 'error');
        const quotes = await official({ '^RUT': null, XLE: { price: 120 } })();
        const nvda = {
            symbol: 'NVDA',
            nameKo: '엔비디아',
            price: 100,
            changePct: 1,
            asOf: null,
        };

        await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                getOfficialQuotes: vi.fn().mockResolvedValue(
                    new Map([
                        ...quotes,
                        [
                            'NVDA',
                            {
                                price: 103,
                                changePct: 4,
                                timeIso: AFTER_CLOSE,
                            },
                        ],
                    ])
                ),
                getStockMoves: vi.fn().mockResolvedValue([nvda]),
            })
        );

        expect(warn).toHaveBeenCalledWith(
            '[market-report] official close unconfirmed (indices), keeping FMP: ^RUT'
        );
        expect(error).toHaveBeenCalledWith(
            '[market-report] official close mismatch (sectors), rows dropped: XLE fmp 94.12 yahoo 120'
        );
        expect(error).toHaveBeenCalledWith(
            '[market-report] official close mismatch (stocks), rows dropped: NVDA fmp 100 yahoo 103'
        );
    });

    it('모두 확인되면 공식 종가 로그가 없다', async () => {
        const warn = vi.spyOn(console, 'warn');
        const error = vi.spyOn(console, 'error');

        await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ getOfficialQuotes: official() })
        );

        const officialLogs = [...warn.mock.calls, ...error.mock.calls].filter(
            ([message]) => String(message).includes('official close')
        );
        expect(officialLogs).toEqual([]);
    });

    it('섹터는 지수를 기다리는 tick에도 확인 못 하면 FMP 값, 어긋나면 뺀다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            WAITING,
            makeDeps({
                getOfficialQuotes: official({
                    XLK: null,
                    XLE: { price: 120 },
                }),
            })
        );

        expect({
            symbols: snapshot.sectors.map(row => row.symbol),
            missing: snapshot.missing,
        }).toEqual({ symbols: ['XLK'], missing: ['sectors'] });
    });
});

describe('collectUsCloseSnapshot: 당일 등락률 검산', () => {
    /** 자산의 마감 값이 함의하는 전일 종가. `bad`의 심볼만 1% 어긋난 일봉을 돌려준다. */
    function dailyCloses(bad: readonly string[] = []) {
        const rows: Record<string, [number, number]> = {
            '^NDX': [21500.5, 0.16],
            'CL=F': [58.2, -1.4],
            'NG=F': [3.45, 2.1],
            'DX-Y.NYB': [104.25, 0.1],
            '^VIX9D': [13.2, -2.1],
        };
        return vi.fn(async (symbol: string) => {
            const [price, pct] = rows[symbol];
            const implied = price / (1 + pct / 100);
            return {
                date: '2026-12-08',
                close: bad.includes(symbol) ? implied * 1.01 : implied,
            };
        });
    }

    const vix = vi.fn().mockResolvedValue(
        new Map([
            [
                '^VIX9D',
                {
                    price: 13.2,
                    changePct: -2.1,
                    timeIso: '2026-12-09T21:15:00.000Z',
                },
            ],
        ])
    );

    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('일봉과 견주는 것은 나스닥 100·유가·천연가스·달러 인덱스·VIX 만기이고, 금·원/달러·비트코인은 보지 않는다', async () => {
        const readPreviousClose = dailyCloses();

        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({ readPreviousClose, getVolatilityTerm: vix })
        );

        expect(readPreviousClose.mock.calls.map(([s]) => s).toSorted()).toEqual(
            ['CL=F', 'DX-Y.NYB', 'NG=F', '^NDX', '^VIX9D']
        );
        expect(snapshot.missing).toEqual(['volatilityTerm']);
    });

    it('어긋난 행은 빠지고 기존 missing 이름으로 적는다', async () => {
        const snapshot = await collectUsCloseSnapshot(
            INPUT,
            makeDeps({
                readPreviousClose: dailyCloses(['NG=F', '^VIX9D']),
                getVolatilityTerm: vix,
            })
        );

        expect({
            assets: snapshot.assets.map(row => row.symbol),
            term: 'volatilityTerm' in snapshot,
            missing: snapshot.missing,
        }).toEqual({
            assets: ['GCUSD', '^NDX', 'CL=F', 'DX-Y.NYB', 'KRW=X', 'BTCUSD'],
            term: false,
            missing: ['naturalGas', 'volatilityTerm'],
        });
    });

    it.each([
        ['맞으면 싣는다', 0, true],
        ['0.5%p 안이면 싣는다', 0.49, true],
        ['월물이 갈린 만큼 다르면 뺀다', 0.8, false],
    ])(
        '금은 Yahoo 금 선물의 등락률과 %s',
        async (_label, gapPoints, listed) => {
            const snapshot = await collectUsCloseSnapshot(
                INPUT,
                makeDeps({
                    readGoldDayChange: vi
                        .fn()
                        .mockResolvedValue(GOLD.changesPercentage - gapPoints),
                })
            );

            expect({
                gold: snapshot.assets.some(row => row.symbol === 'GCUSD'),
                missing: snapshot.missing.includes('gold'),
            }).toEqual({ gold: listed, missing: !listed });
        }
    );
});
