import type { MarketQuote } from '@y0ngha/siglens-core';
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
} from '@/shared/api/naver/naverIndexMarket';
import {
    collectKrPreopenSnapshot,
    type KrPreopenCollectDeps,
    type KrPreopenCollectInput,
} from '../collectKrPreopenSnapshot';

// 2026-12-11(금) 08:05 KST = 12월 10일 23:05Z. 전 거래일은 12월 10일(목).
const INPUT: KrPreopenCollectInput = {
    sessionDate: '2026-12-11',
    now: new Date('2026-12-10T23:05:30.250Z'),
};

const FX: MarketQuote = {
    symbol: 'KRW=X',
    price: 1452.2999,
    changesPercentage: 0.3149,
    name: 'USD/KRW',
    timestamp: Date.parse('2026-12-10T23:04:00Z') / 1000,
};

// 전 거래일(12월 10일 목)의 순매수와 그날 정규장 마감(15:45 KST) 뒤의 마지막 선물 체결.
const FLOWS: NaverIndexInvestorFlow[] = [
    {
        market: 'KOSPI',
        bizdate: '2026-12-10',
        foreignNet: 3_210,
        institutionNet: -1_150,
        individualNet: -2_060,
    },
    {
        market: 'KOSDAQ',
        bizdate: '2026-12-10',
        foreignNet: -140,
        institutionNet: 90,
        individualNet: 50,
    },
];

/** 직전 서울 마감의 원/달러. 현재 1452.3은 이보다 0.31% 높다. */
const FX_PREVIOUS = 1447.8;

const FUTURES: NaverKospi200Futures = {
    price: 819.05,
    changePct: 1.98,
    tradedAt: '2026-12-10T06:35:00.000Z',
    marketStatus: 'CLOSE',
};

function event(
    overrides: Partial<EconomicCalendarEventWithAnalysis>
): EconomicCalendarEventWithAnalysis {
    return {
        date: '2026-12-11 00:00:00',
        event: 'Unemployment Rate',
        impact: 'Medium',
        actual: null,
        estimate: 2.7,
        previous: 2.7,
        unit: '%',
        sentiment: null,
        summaryKo: null,
        interpretationKo: null,
        analyzedAt: null,
        ...overrides,
    };
}

function newsRow(
    index: number,
    overrides: Partial<MarketNewsRow> = {}
): MarketNewsRow {
    return {
        id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        publishedAt: new Date(
            Date.parse('2026-12-10T22:30:00Z') - index * 60_000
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
        analyzedAt: new Date('2026-12-10T22:40:00Z'),
        ...overrides,
    };
}

const PREVIOUS = {
    sessionDate: '2026-12-10',
    title: '12월 10일 코스피 마감: 코스피 0.50% 하락',
    path: '/market/daily/kr/2026-12-10',
};

function makeDeps(
    overrides: Partial<KrPreopenCollectDeps> = {}
): KrPreopenCollectDeps {
    return {
        ingestKrNews: vi.fn().mockResolvedValue({ status: 'ok' }),
        getFxQuote: vi.fn().mockResolvedValue(FX),
        readFxAtKrClose: vi.fn().mockResolvedValue(FX_PREVIOUS),
        getCalendar: vi.fn().mockResolvedValue([
            event({}),
            event({ event: 'Low Thing', impact: 'Low' }),
            // 한국 12월 11일 00:30(= 10일 15:30Z)은 오늘이 아니라 전날 밤이다.
            event({ event: 'Yesterday Night', date: '2026-12-10 14:30:00' }),
            // 12월 12일은 내일이다.
            event({ event: 'Tomorrow', date: '2026-12-12 00:00:00' }),
        ]),
        resolveEventLabels: vi
            .fn()
            .mockResolvedValue({ 'Unemployment Rate': '실업률' }),
        listKrNews: vi.fn().mockResolvedValue([newsRow(1), newsRow(2)]),
        readUsOvernight: vi.fn().mockResolvedValue(KR_FIXTURE_US_OVERNIGHT),
        readActiveIssues: vi.fn().mockResolvedValue([]),
        getInvestorFlows: vi.fn().mockResolvedValue(FLOWS),
        getFutures: vi.fn().mockResolvedValue(FUTURES),
        findPreviousClose: vi.fn().mockResolvedValue(PREVIOUS),
        ...overrides,
    };
}

describe('collectKrPreopenSnapshot', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('모든 소스가 오면 한국 개장 전 스냅샷 계약대로 모은다', async () => {
        const snapshot = await collectKrPreopenSnapshot(INPUT, makeDeps());

        expect(snapshot).toMatchObject({
            schemaVersion: 1,
            market: 'kr',
            kind: 'preopen',
            sessionDate: '2026-12-11',
            collectedAt: '2026-12-10T23:05:30.250Z',
            missing: [],
        });
    });

    it('환율은 반올림하고 시세 시각을 싣는다', async () => {
        const snapshot = await collectKrPreopenSnapshot(INPUT, makeDeps());

        expect(snapshot.fx).toEqual([
            {
                symbol: 'USDKRW',
                nameKo: '원/달러',
                price: 1452.3,
                changePct: 0.31,
                asOf: '2026-12-10T23:04:00.000Z',
            },
        ]);
    });

    it('시세 시각을 모르는 환율은 asOf가 null이다', async () => {
        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({
                getFxQuote: vi
                    .fn()
                    .mockResolvedValue({ ...FX, timestamp: undefined }),
            })
        );

        expect(snapshot.fx[0].asOf).toBeNull();
    });

    it('오늘 일정은 한국 날짜가 오늘이고 중요도가 낮지 않은 지표만이다', async () => {
        const snapshot = await collectKrPreopenSnapshot(INPUT, makeDeps());

        expect({
            date: snapshot.today.date,
            events: snapshot.today.economic.map(row => row.event),
            label: snapshot.today.economic[0].nameKo,
        }).toEqual({
            date: '2026-12-11',
            events: ['Unemployment Rate'],
            label: '실업률',
        });
    });

    it('오늘이 코스피200 옵션 만기일이면 일정에 그 종류를 싣고, 아니면 필드가 없다', async () => {
        // 2026년 12월 둘째 목요일(10일)은 선물·옵션 동시 만기다.
        const expiryDay = await collectKrPreopenSnapshot(
            {
                sessionDate: '2026-12-10',
                now: new Date('2026-12-09T23:05:30.250Z'),
            },
            makeDeps()
        );
        const plainDay = await collectKrPreopenSnapshot(INPUT, makeDeps());

        expect({
            expiry: expiryDay.today.optionExpiry,
            plain: 'optionExpiry' in plainDay.today,
        }).toEqual({ expiry: 'quarterly', plain: false });
    });

    it('간밤 미국 장과 전 거래일 마감 글을 그대로 싣는다', async () => {
        const snapshot = await collectKrPreopenSnapshot(INPUT, makeDeps());

        expect({
            usOvernight: snapshot.usOvernight,
            previousClose: snapshot.previousClose,
        }).toEqual({
            usOvernight: KR_FIXTURE_US_OVERNIGHT,
            previousClose: PREVIOUS,
        });
    });

    it('전 거래일 마감 뒤 기사만 싣는다', async () => {
        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({
                listKrNews: vi
                    .fn()
                    .mockResolvedValue([
                        newsRow(1),
                        newsRow(2, { publishedAt: '2026-12-10T06:00:00.000Z' }),
                    ]),
            })
        );

        expect(snapshot.news.map(item => item.titleKo)).toEqual(['헤드라인 1']);
    });

    it('네이버 뉴스 기사는 출처를 원문 도메인의 매체 이름으로 싣고, 다른 출처는 그대로 둔다', async () => {
        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({
                listKrNews: vi.fn().mockResolvedValue([
                    newsRow(1, {
                        source: 'Naver News',
                        url: 'https://www.hankyung.com/article/2026121100001',
                    }),
                    newsRow(2),
                ]),
            })
        );

        expect(snapshot.news.map(item => item.publisher)).toEqual([
            '한국경제',
            '연합뉴스',
        ]);
    });

    it('환율도 간밤 미국 장도 없으면 던진다', async () => {
        await expect(
            collectKrPreopenSnapshot(
                INPUT,
                makeDeps({
                    getFxQuote: vi.fn().mockResolvedValue(null),
                    readUsOvernight: vi.fn().mockResolvedValue(null),
                })
            )
        ).rejects.toThrow('neither fx nor us overnight');
    });

    it('환율만 없으면 간밤 미국 장으로 쓰고 missing에 fx를 적는다', async () => {
        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({ getFxQuote: vi.fn().mockResolvedValue(null) })
        );

        expect({ fx: snapshot.fx, missing: snapshot.missing }).toEqual({
            fx: [],
            missing: ['fx'],
        });
    });

    it('환율 시세가 0이면 공급자 실패라 싣지 않는다', async () => {
        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({
                getFxQuote: vi.fn().mockResolvedValue({ ...FX, price: 0 }),
            })
        );

        expect(snapshot.fx).toEqual([]);
    });

    it('간밤 미국 장만 없으면 환율로 쓰고 missing에 usOvernight를 적는다', async () => {
        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({ readUsOvernight: vi.fn().mockResolvedValue(null) })
        );

        expect({
            usOvernight: snapshot.usOvernight,
            missing: snapshot.missing,
        }).toEqual({ usOvernight: null, missing: ['usOvernight'] });
    });

    it('환율 읽기가 던져도 같은 이름으로 missing에 한 번 적는다', async () => {
        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({
                getFxQuote: vi.fn().mockRejectedValue(new Error('yahoo')),
            })
        );

        expect(snapshot.missing).toEqual(['fx']);
    });

    it('전 거래일 마감 글을 못 읽어도 글을 막지 않는다', async () => {
        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({
                findPreviousClose: vi.fn().mockRejectedValue(new Error('db')),
            })
        );

        expect(snapshot.previousClose).toBeNull();
    });

    it('캘린더가 비어 있으면 missing에 economic을 적는다', async () => {
        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({ getCalendar: vi.fn().mockResolvedValue([]) })
        );

        expect(snapshot.missing).toEqual(['economic']);
    });

    it('뉴스 적재가 실패해도 DB에 있는 기사로 계속한다', async () => {
        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({
                ingestKrNews: vi.fn().mockRejectedValue(new Error('naver')),
            })
        );

        expect(snapshot.news).toHaveLength(2);
    });

    it('뉴스 적재가 실패하면 그 사실을 오류 로그로 남긴다', async () => {
        await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({
                ingestKrNews: vi.fn().mockRejectedValue(new Error('naver')),
            })
        );

        expect(console.error).toHaveBeenCalledWith(
            expect.stringContaining('preopen news ingest failed'),
            expect.anything()
        );
    });

    it('이름 번역을 못 읽어도 오늘 일정은 원래 이름으로 싣고 오류 로그를 남긴다', async () => {
        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({
                resolveEventLabels: vi.fn().mockRejectedValue(new Error('db')),
            })
        );

        expect({
            names: snapshot.today.economic.map(row => row.nameKo),
            logged: vi
                .mocked(console.error)
                .mock.calls.some(([message]) =>
                    String(message).includes('event labels unavailable')
                ),
        }).toEqual({ names: ['Unemployment Rate'], logged: true });
    });

    it('뉴스를 읽었지만 쓸 기사가 없으면 missing에 news를 적는다', async () => {
        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({ listKrNews: vi.fn().mockResolvedValue([]) })
        );

        expect(snapshot.missing).toEqual(['news']);
    });

    describe('전 거래일 순매수와 코스피 200 선물', () => {
        it('순매수는 전 거래일 날짜를 지정해 요청한다', async () => {
            const getInvestorFlows = vi.fn().mockResolvedValue(FLOWS);

            await collectKrPreopenSnapshot(
                INPUT,
                makeDeps({ getInvestorFlows })
            );

            expect(getInvestorFlows).toHaveBeenCalledWith('2026-12-10');
        });

        it('순매수는 전 거래일(12월 10일) 값을 싣는다', async () => {
            const snapshot = await collectKrPreopenSnapshot(INPUT, makeDeps());

            expect(snapshot.investorFlows?.map(row => row.sessionDate)).toEqual(
                ['2026-12-10', '2026-12-10']
            );
        });

        it('순매수 날짜가 전 거래일이 아니면(예: 오늘 값) 싣지 않고 missing에 적는다', async () => {
            const snapshot = await collectKrPreopenSnapshot(
                INPUT,
                makeDeps({
                    getInvestorFlows: vi.fn().mockResolvedValue(
                        FLOWS.map(row => ({
                            ...row,
                            bizdate: '2026-12-09',
                        }))
                    ),
                })
            );

            expect({
                hasFlows: 'investorFlows' in snapshot,
                missing: snapshot.missing,
            }).toEqual({ hasFlows: false, missing: ['investorFlows'] });
        });

        it('선물은 전 거래일 정규장 마감 뒤부터 개장 전까지의 체결만 싣는다(실제 응답처럼 15시 35분 마지막 체결)(행의 asOf가 체결 시각)', async () => {
            const snapshot = await collectKrPreopenSnapshot(INPUT, makeDeps());

            expect(snapshot.futures).toEqual([
                {
                    symbol: 'KS200FUT',
                    nameKo: '코스피 200 선물',
                    price: 819.05,
                    changePct: 1.98,
                    asOf: '2026-12-10T06:35:00.000Z',
                },
            ]);
        });

        it('야간 체결(전 거래일 밤~오늘 새벽)도 창 안이다', async () => {
            const snapshot = await collectKrPreopenSnapshot(
                INPUT,
                makeDeps({
                    getFutures: vi.fn().mockResolvedValue({
                        ...FUTURES,
                        tradedAt: '2026-12-10T22:59:00.000Z',
                    }),
                })
            );

            expect(snapshot.futures).toHaveLength(1);
        });

        it.each([
            ['전 거래일 정규장 마감(15:30) 전', '2026-12-10T06:29:00.000Z'],
            ['이틀 전 체결', '2026-12-09T06:45:00.000Z'],
            ['오늘 개장(09:00 KST) 뒤', '2026-12-11T00:00:00.000Z'],
        ])(
            '%s에 멈춘 선물은 싣지 않고 missing에 적는다',
            async (_label, at) => {
                const snapshot = await collectKrPreopenSnapshot(
                    INPUT,
                    makeDeps({
                        getFutures: vi
                            .fn()
                            .mockResolvedValue({ ...FUTURES, tradedAt: at }),
                    })
                );

                expect({
                    hasFutures: 'futures' in snapshot,
                    missing: snapshot.missing,
                }).toEqual({ hasFutures: false, missing: ['futures'] });
            }
        );

        it('선물·순매수를 못 읽어도 글을 막지 않고 둘 다 missing에 적는다', async () => {
            const snapshot = await collectKrPreopenSnapshot(
                INPUT,
                makeDeps({
                    getFutures: vi.fn().mockRejectedValue(new Error('x')),
                    getInvestorFlows: vi.fn().mockRejectedValue(new Error('x')),
                })
            );

            expect(snapshot.missing).toEqual(['futures', 'investorFlows']);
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
            [
                'fx',
                { getFxQuote: vi.fn().mockRejectedValue(new Error('x')) },
                { getFxQuote: vi.fn().mockResolvedValue(null) },
            ],
        ] as const)('%s', async (name, failing, empty) => {
            const failed = await collectKrPreopenSnapshot(
                INPUT,
                makeDeps(failing)
            );
            const emptied = await collectKrPreopenSnapshot(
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

            const snapshot = await collectKrPreopenSnapshot(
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
                const snapshot = await collectKrPreopenSnapshot(
                    INPUT,
                    makeDeps({ readActiveIssues })
                );

                expect('activeIssues' in snapshot).toBe(false);
                expect(snapshot.missing).not.toContain('activeIssues');
            }
        });
    });
});

describe('collectKrPreopenSnapshot: 밤사이 발언 요지', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('전 거래일 한국 마감(15:30 KST = 06:30Z) 뒤부터의 한국·미국 발언을 싣는다', async () => {
        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({
                listKrNews: vi.fn().mockResolvedValue([
                    newsRow(1, {
                        titleKo: '기재부 장관 "내년 성장률 목표 유지"',
                        summaryKo: '장관은 성장 목표를 유지한다고 밝혔어요.',
                        publishedAt: '2026-12-10T06:30:00Z',
                        url: 'https://www.mk.co.kr/news/moef',
                    }),
                    newsRow(2, {
                        titleKo: '기재부 장관 "마감 전 발언"',
                        publishedAt: '2026-12-10T06:29:59Z',
                        url: 'https://www.mk.co.kr/news/early',
                    }),
                ]),
                listGlobalNews: vi.fn().mockResolvedValue([
                    newsRow(3, {
                        titleEn: 'Trump says tariffs on China will rise',
                        summaryKo: '트럼프 대통령이 관세를 말했어요.',
                        publishedAt: '2026-12-10T21:00:00Z',
                        url: 'https://example.com/us/trump',
                        source: 'Reuters',
                    }),
                ]),
            })
        );

        expect(snapshot.remarks?.map(remark => remark.speaker)).toEqual([
            '기획재정부 장관',
            '트럼프',
        ]);
    });

    it('listGlobalNews가 던져도 한국 발언은 싣는다', async () => {
        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({
                listKrNews: vi.fn().mockResolvedValue([
                    newsRow(1, {
                        titleKo: '한은 총재 "금리 동결 기조"',
                        summaryKo: '총재는 동결 기조를 밝혔어요.',
                        publishedAt: '2026-12-10T10:00:00Z',
                        url: 'https://www.mk.co.kr/news/bok',
                    }),
                ]),
                listGlobalNews: vi.fn().mockRejectedValue(new Error('db')),
            })
        );

        expect(snapshot.remarks?.map(remark => remark.speaker)).toEqual([
            '한국은행 총재',
        ]);
    });

    it('해외 뉴스를 읽는 의존성이 없어도 못 모은 항목이 아니다', async () => {
        const snapshot = await collectKrPreopenSnapshot(INPUT, makeDeps());

        expect(snapshot.missing).not.toContain('globalNews');
    });

    it('발언이 없으면 필드가 없다', async () => {
        const snapshot = await collectKrPreopenSnapshot(INPUT, makeDeps());

        expect('remarks' in snapshot).toBe(false);
    });
});

describe('collectKrPreopenSnapshot: 잠정 실적', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('전 거래일부터 세션 날짜까지의 창으로 읽어 스냅샷에 싣는다', async () => {
        const loadProvisionalEarnings = vi
            .fn()
            .mockResolvedValue([KR_FIXTURE_PROVISIONAL_EARNING]);

        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({ loadProvisionalEarnings })
        );

        expect(loadProvisionalEarnings).toHaveBeenCalledWith({
            beginDate: '2026-12-10',
            endDate: '2026-12-11',
        });
        expect(snapshot.provisionalEarnings).toEqual([
            KR_FIXTURE_PROVISIONAL_EARNING,
        ]);
        expect(snapshot.missing).not.toContain('todayEarnings');
    });

    it('공시가 없거나 의존성이 없으면 필드가 없고 못 모은 항목도 아니다', async () => {
        for (const deps of [
            makeDeps({
                loadProvisionalEarnings: vi.fn().mockResolvedValue([]),
            }),
            makeDeps(),
        ]) {
            const snapshot = await collectKrPreopenSnapshot(INPUT, deps);

            expect('provisionalEarnings' in snapshot).toBe(false);
            expect(snapshot.missing).not.toContain('todayEarnings');
        }
    });

    it('읽기가 실패하면 글은 이어 가고 missing에 todayEarnings를 적는다', async () => {
        const snapshot = await collectKrPreopenSnapshot(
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
});

describe('collectKrPreopenSnapshot: 원/달러', () => {
    beforeEach(() => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('지금 가격을 공급자 등락률이 아니라 직전 거래일 마감과 견준다', async () => {
        const readFxAtKrClose = vi.fn().mockResolvedValue(1438);

        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({ readFxAtKrClose })
        );

        expect(snapshot.fx[0]).toMatchObject({
            price: 1452.3,
            changePct: 0.99,
        });
        expect(readFxAtKrClose.mock.calls).toEqual([['2026-12-10']]);
    });

    it('직전 마감 값을 못 읽으면 환율 행을 빼고 missing에 적는다', async () => {
        const snapshot = await collectKrPreopenSnapshot(
            INPUT,
            makeDeps({ readFxAtKrClose: vi.fn().mockResolvedValue(null) })
        );

        expect({ fx: snapshot.fx, missing: snapshot.missing }).toEqual({
            fx: [],
            missing: ['fx'],
        });
    });
});
