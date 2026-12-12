vi.mock('server-only', () => ({}));

const cache = vi.hoisted(() => ({
    loadRecentMarketArticlesStatic: vi.fn(),
    loadRecentPreopenArticlesStatic: vi.fn(),
    loadRecentKrArticlesStatic: vi.fn(),
    loadRecentKrPreopenArticlesStatic: vi.fn(),
    loadMarketArticleStatic: vi.fn(),
    loadMarketPreopenArticleStatic: vi.fn(),
    loadKrMarketArticleStatic: vi.fn(),
    loadKrMarketPreopenArticleStatic: vi.fn(),
}));
vi.mock('@/entities/market-article/api/marketArticleStaticCache', async () => {
    const actual = await vi.importActual<
        typeof import('@/entities/market-article/api/marketArticleStaticCache')
    >('@/entities/market-article/api/marketArticleStaticCache');
    return { ...actual, ...cache };
});
vi.mock('@/shared/lib/logToolDegrade', () => ({ logToolDegrade: vi.fn() }));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    articleDbRow,
    krCloseArticleDbRow,
    krCloseArticleRecord,
    krPreopenArticleDbRow,
    krPreopenArticleRecord,
    marketArticleRecord,
    preopenArticleDbRow,
    preopenArticleRecord,
} from '@/__tests__/fixtures/marketArticleFixtures';
import {
    buildKrCloseSnapshot,
    KR_FIXTURE_FLOWS,
    KR_FIXTURE_FUTURES,
} from '@/entities/market-article/__tests__/fixtures/krSnapshots';
import {
    buildUsCloseSnapshotV3,
    FIXTURE_ACTIVE_ISSUES,
} from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import {
    toArticleListItem,
    type MarketArticleDbRow,
} from '@/entities/market-article/lib/mapArticleRow';
import type { CalendarRow, QuoteRow } from '@/entities/market-article/model';
import { AGGREGATE_RESULT_MAX_CHARS } from '@/features/agent-tools/lib/truncate';
import { getMarketReportTool } from '@/features/agent-tools/server/tools/getMarketReport';
import { MARKET_REPORT_RESULT_NOTES } from '@/features/agent-tools/spec/resultNotes';
import { logToolDegrade } from '@/shared/lib/logToolDegrade';

const ctx = {
    userId: 'u',
    tier: 'member' as const,
    locale: 'ko' as const,
    signal: new AbortController().signal,
};
const rt = {
    analysisModel: 'deepseek-v4.1-flash' as const,
    ensureSymbolData: async (): Promise<void> => {},
};
const run = (args: Record<string, unknown>) =>
    getMarketReportTool(args, ctx, rt);

/** 한국 금요일 17:00 — 미국 12-10 장 시작 전 글, 한국 12-11 마감 글이 모두 발행된 뒤. */
const NOW = '2026-12-11T08:00:00.000Z';

const found = <T>(value: T) => ({ status: 'found' as const, value });
const MISSING = { status: 'missing' as const };
const DEGRADED = { status: 'degraded' as const };
const list = (...rows: MarketArticleDbRow[]) =>
    found(rows.map(toArticleListItem));

/** 모든 로더를 "글 없음"으로 되돌린다. */
function emptyWorld(): void {
    for (const loader of Object.values(cache)) {
        loader.mockReset();
        loader.mockResolvedValue(MISSING);
    }
}

/** 미국 마감 12-09, 미국 장 시작 전 12-10, 한국 마감 12-11, 한국 장 시작 전 12-11이 모두 발행된 세계. */
function fullWorld(): void {
    emptyWorld();
    cache.loadRecentMarketArticlesStatic.mockResolvedValue(
        list(articleDbRow())
    );
    cache.loadRecentPreopenArticlesStatic.mockResolvedValue(
        list(preopenArticleDbRow())
    );
    cache.loadRecentKrArticlesStatic.mockResolvedValue(
        list(krCloseArticleDbRow())
    );
    cache.loadRecentKrPreopenArticlesStatic.mockResolvedValue(
        list(krPreopenArticleDbRow())
    );
    cache.loadMarketArticleStatic.mockImplementation(async (date: string) =>
        date === '2026-12-09'
            ? found(
                  marketArticleRecord(
                      {},
                      buildUsCloseSnapshotV3({
                          activeIssues: FIXTURE_ACTIVE_ISSUES,
                      })
                  )
              )
            : MISSING
    );
    cache.loadMarketPreopenArticleStatic.mockImplementation(
        async (date: string) =>
            date === '2026-12-10' ? found(preopenArticleRecord()) : MISSING
    );
    cache.loadKrMarketArticleStatic.mockImplementation(async (date: string) =>
        date === '2026-12-11'
            ? found(
                  krCloseArticleRecord(
                      {},
                      buildKrCloseSnapshot({
                          investorFlows: KR_FIXTURE_FLOWS,
                          futures: KR_FIXTURE_FUTURES,
                      })
                  )
              )
            : MISSING
    );
    cache.loadKrMarketPreopenArticleStatic.mockImplementation(
        async (date: string) =>
            date === '2026-12-11' ? found(krPreopenArticleRecord()) : MISSING
    );
}

type Report = Record<string, unknown> & {
    report: Record<string, unknown>;
};

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(NOW));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(logToolDegrade).mockClear();
    fullWorld();
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('getMarketReportTool 인자', () => {
    it.each([
        {},
        { market: 'jp' },
        { market: 'us', kind: 'intraday' },
        { market: 'us', date: 20261209 },
        { market: 'us', kind: 7 },
    ])('시장이 없거나 모르는 값이면 invalid_args(%j)', async args => {
        expect(await run(args)).toEqual({ error: 'invalid_args' });
        for (const loader of Object.values(cache))
            expect(loader).not.toHaveBeenCalled();
    });

    it.each(['2026-12-12', '2026-11-30', '2026-02-30', '12월 9일', 'latest'])(
        '미래·보관 시작 전·없는 달력 날짜(%s)는 DB를 읽지 않고 not_found다',
        async date => {
            expect(await run({ market: 'us', date })).toEqual({
                asOf: NOW,
                found: false,
                reason: 'not_found',
            });
            for (const loader of Object.values(cache))
                expect(loader).not.toHaveBeenCalled();
        }
    );
});

describe('getMarketReportTool 가장 최근 글', () => {
    it('종류를 정하지 않으면 마감·장 시작 전 중 발행 시각이 늦은 글을 고른다', async () => {
        const result = (await run({ market: 'us' })) as Report;

        expect(result).toMatchObject({
            asOf: NOW,
            found: true,
            report: {
                market: 'us',
                kind: 'preopen',
                sessionDate: '2026-12-10',
                publishedAt: '2026-12-10T13:21:07.123Z',
                url: 'https://siglens.io/market/daily/us/2026-12-10/preopen',
            },
        });
        expect(cache.loadMarketPreopenArticleStatic).toHaveBeenCalledWith(
            '2026-12-10'
        );
        expect(cache.loadMarketArticleStatic).not.toHaveBeenCalled();
    });

    it('kind를 close로 정하면 마감 글만 본다(장 시작 전 목록은 읽지 않는다)', async () => {
        const result = (await run({ market: 'us', kind: 'close' })) as Report;

        expect(result.report).toMatchObject({
            kind: 'close',
            sessionDate: '2026-12-09',
            url: 'https://siglens.io/market/daily/us/2026-12-09',
        });
        expect(cache.loadRecentPreopenArticlesStatic).not.toHaveBeenCalled();
    });

    it('한국은 한국 글 로더만 읽고 미국 글은 건드리지 않는다', async () => {
        const result = (await run({ market: 'kr' })) as Report;

        expect(result.report).toMatchObject({
            market: 'kr',
            kind: 'close',
            sessionDate: '2026-12-11',
            url: 'https://siglens.io/market/daily/kr/2026-12-11',
            hubUrl: 'https://siglens.io/market/daily/kr',
        });
        expect(cache.loadRecentMarketArticlesStatic).not.toHaveBeenCalled();
        expect(cache.loadMarketArticleStatic).not.toHaveBeenCalled();
    });

    it('발행 시각이 지금보다 늦은 글과 발행되지 않은 글(data_only)은 건너뛰고 앞선 글을 고른다', async () => {
        cache.loadRecentKrArticlesStatic.mockResolvedValue(
            list(
                krCloseArticleDbRow({
                    publishedAt: new Date('2026-12-11T08:30:00.000Z'),
                }),
                krCloseArticleDbRow({
                    slug: '2026-12-10',
                    status: 'data_only',
                    publishedAt: null,
                })
            )
        );

        const result = (await run({ market: 'kr', kind: 'close' })) as Report;

        // 마감 글이 하나도 열리지 않아 못 찾는다(장 시작 전 글로 대신하지 않는다).
        expect(result).toEqual({
            asOf: NOW,
            found: false,
            reason: 'not_found',
        });
    });

    it('목록의 후보를 골랐다가 글 한 건을 읽지 못하면 없다고 하지 않고 unavailable이다', async () => {
        cache.loadKrMarketArticleStatic.mockResolvedValue(DEGRADED);

        expect(await run({ market: 'kr', kind: 'close' })).toEqual({
            asOf: NOW,
            found: false,
            reason: 'unavailable',
        });
        // 읽기 실패를 분기로 처리한 것이지, 값 없음에서 예외가 나 catch로 떨어진 것이 아니다.
        expect(logToolDegrade).not.toHaveBeenCalled();
    });

    it('후보를 고른 뒤 글이 내려갔으면(발행 상태가 아님) 그 글을 싣지 않고 unavailable이다', async () => {
        cache.loadKrMarketArticleStatic.mockResolvedValue(
            found(krCloseArticleRecord({ status: 'data_only' }))
        );

        expect(await run({ market: 'kr', kind: 'close' })).toEqual({
            asOf: NOW,
            found: false,
            reason: 'unavailable',
        });
        expect(logToolDegrade).not.toHaveBeenCalled();
    });

    it('한국 장 시작 전만 정하면 장 시작 전 목록만 읽는다', async () => {
        const result = (await run({ market: 'kr', kind: 'preopen' })) as Report;

        expect(result.report).toMatchObject({ kind: 'preopen' });
        expect(cache.loadRecentKrPreopenArticlesStatic).toHaveBeenCalledTimes(
            1
        );
        expect(cache.loadRecentKrArticlesStatic).not.toHaveBeenCalled();
    });

    it('발행 상태가 아닌 글은 발행 시각이 있어도 건너뛴다', async () => {
        cache.loadRecentKrArticlesStatic.mockResolvedValue(
            list(krCloseArticleDbRow({ status: 'failed' }))
        );

        expect(await run({ market: 'kr', kind: 'close' })).toEqual({
            asOf: NOW,
            found: false,
            reason: 'not_found',
        });
    });

    it('발행 시각이 지금과 같은 글은 열린 글이고, 세션 날짜가 오늘 이후인 글은 닫힌 글이다', async () => {
        cache.loadRecentKrArticlesStatic.mockResolvedValue(
            list(krCloseArticleDbRow({ publishedAt: new Date(NOW) }))
        );
        expect(
            ((await run({ market: 'kr', kind: 'close' })) as Report).report
        ).toMatchObject({ publishedAt: NOW });

        cache.loadRecentKrArticlesStatic.mockResolvedValue(
            list(krCloseArticleDbRow({ slug: '2026-12-12' }))
        );
        expect(await run({ market: 'kr', kind: 'close' })).toEqual({
            asOf: NOW,
            found: false,
            reason: 'not_found',
        });
    });
});

describe('getMarketReportTool 날짜 지정', () => {
    it('날짜의 글을 날짜별 캐시로 읽고 목록은 읽지 않는다', async () => {
        const result = (await run({
            market: 'us',
            kind: 'close',
            date: '2026-12-09',
        })) as Report;

        expect(result.report).toMatchObject({
            kind: 'close',
            sessionDate: '2026-12-09',
        });
        expect(cache.loadMarketArticleStatic).toHaveBeenCalledWith(
            '2026-12-09'
        );
        expect(cache.loadRecentMarketArticlesStatic).not.toHaveBeenCalled();
    });

    it('같은 날 마감·장 시작 전이 모두 있고 kind가 없으면 발행이 늦은 글(마감)을 돌려준다', async () => {
        cache.loadKrMarketPreopenArticleStatic.mockResolvedValue(
            found(krPreopenArticleRecord())
        );

        const result = (await run({
            market: 'kr',
            date: '2026-12-11',
        })) as Report;

        expect(result.report).toMatchObject({ kind: 'close' });
    });

    it('그 날짜에 글이 없으면 not_found, 읽다가 실패하면 unavailable이다', async () => {
        expect(await run({ market: 'us', date: '2026-12-08' })).toEqual({
            asOf: NOW,
            found: false,
            reason: 'not_found',
        });

        cache.loadMarketArticleStatic.mockResolvedValue(DEGRADED);
        cache.loadMarketPreopenArticleStatic.mockResolvedValue(MISSING);
        expect(await run({ market: 'us', date: '2026-12-08' })).toEqual({
            asOf: NOW,
            found: false,
            reason: 'unavailable',
        });
        expect(logToolDegrade).not.toHaveBeenCalled();
    });

    it('아직 발행되지 않은 글(발행 시각 없음·미래)은 날짜를 짚어도 돌려주지 않는다', async () => {
        cache.loadKrMarketArticleStatic.mockResolvedValue(
            found(
                krCloseArticleRecord({ publishedAt: null, status: 'data_only' })
            )
        );
        expect(
            await run({ market: 'kr', kind: 'close', date: '2026-12-11' })
        ).toMatchObject({ found: false, reason: 'not_found' });

        cache.loadKrMarketArticleStatic.mockResolvedValue(
            found(
                krCloseArticleRecord({
                    publishedAt: new Date('2026-12-11T09:00:00.000Z'),
                })
            )
        );
        expect(
            await run({ market: 'kr', kind: 'close', date: '2026-12-11' })
        ).toMatchObject({ found: false, reason: 'not_found' });
    });
});

describe('getMarketReportTool 결과 모양', () => {
    it('미국 마감 글: 요약·지수·자산·금리(bp)·섹터 양끝·지표·일정·이슈 링크를 싣고 표 전체나 출처는 싣지 않는다', async () => {
        const result = (await run({
            market: 'us',
            kind: 'close',
        })) as Report;
        const { report } = result;

        expect(report.summary).toBe(
            '9일 미국 증시는 대형주가 보합권에서 마감했고 소형주가 상대적으로 강했어요. 근원 물가 발표 이후에도 지수 변동은 크지 않았어요.'
        );
        expect(report.indices).toContainEqual({
            name: '미국 대형주 500',
            price: 6071.17,
            changePct: 0.0312000000000001,
            vsPrevSameTimePct: 0.35,
        });
        expect(report.rates).toEqual({
            asOf: '2026-12-09',
            year2: 4.12,
            year2ChangeBp: -3,
            year10: 4.38,
            year10ChangeBp: -2,
        });
        expect(report.sectors).toEqual({
            leaders: [expect.objectContaining({ name: '기술' })],
            laggards: [expect.objectContaining({ name: '에너지' })],
        });
        expect(report.released).toEqual([
            {
                event: '근원 소비자물가지수(전월 대비)',
                impact: 'High',
                actual: 0.3,
                estimate: 0.28,
                previous: 0.26,
                unit: '%',
            },
        ]);
        expect(report.schedule).toEqual({
            date: '2026-12-10',
            economic: [],
            earnings: [
                {
                    symbol: 'COST',
                    name: '코스트코',
                    timing: 'amc',
                    epsEstimated: 4.95,
                },
            ],
        });
        expect(report.activeIssues).toEqual([
            {
                title: '연준 금리 결정을 앞두고 시장이 숨을 죽이고 있어요',
                slug: 'fomc-rate-decision-20261209',
                url: 'https://siglens.io/market/issues/fomc-rate-decision-20261209',
            },
            expect.objectContaining({ slug: 'us-cpi-surprise-20261209' }),
            expect.objectContaining({ slug: 'megacap-earnings-20261208' }),
        ]);
        for (const dropped of ['news', 'sources', 'expectations', 'data'])
            expect(report).not.toHaveProperty(dropped);
        expect(result).not.toHaveProperty('notes');
    });

    it('옛 마감 글(활성 이슈·금리 없음)은 그 키를 싣지 않는다 — 빈 배열로 "이슈 없음"처럼 읽히지 않게', async () => {
        cache.loadMarketArticleStatic.mockResolvedValue(
            found(
                marketArticleRecord(
                    {},
                    buildUsCloseSnapshotV3({
                        treasury: null,
                        releasedToday: [],
                        newsDigest: null,
                    })
                )
            )
        );

        const { report } = (await run({
            market: 'us',
            kind: 'close',
        })) as Report;

        for (const absent of [
            'activeIssues',
            'rates',
            'released',
            'newsDigest',
        ])
            expect(report).not.toHaveProperty(absent);
    });

    it('미국 장 시작 전 글: 선물(체결 시각)·전 거래일 마감·오늘 일정을 싣고, 못 모은 항목은 notes로 알린다', async () => {
        const result = (await run({
            market: 'us',
            kind: 'preopen',
        })) as Report;

        expect(result.report.futures).toContainEqual({
            name: 'S&P 500 선물',
            price: 6080.2500000001,
            changePct: 0.3012345,
            asOf: '2026-12-10T13:15:00.000Z',
        });
        expect(result.report.previousClose).toEqual({
            sessionDate: '2026-12-09',
            title: '12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승',
        });
        expect(result.report.schedule).toMatchObject({
            date: '2026-12-10',
            earnings: [expect.objectContaining({ symbol: 'ORCL' })],
        });
        expect(result.report).not.toHaveProperty('premarketMovers');
        expect(result.notes).toEqual([
            MARKET_REPORT_RESULT_NOTES.itemsMissing(['premarket']),
        ]);
    });

    it('한국 마감 글: 지수·환율·선물·투자자별 순매수(억원)·간밤 미국·섹터를 싣는다', async () => {
        const { report } = (await run({
            market: 'kr',
            kind: 'close',
        })) as Report;

        expect(report.investorFlows).toEqual([
            {
                market: 'kospi',
                sessionDate: '2026-12-11',
                foreignNet: -17931,
                institutionNet: -4418,
                individualNet: 16843,
                unit: '억원',
            },
            expect.objectContaining({ market: 'kosdaq', foreignNet: 512 }),
        ]);
        expect(report.fx).toEqual([
            expect.objectContaining({ name: expect.stringContaining('원') }),
        ]);
        expect(report.futures).toEqual([
            expect.objectContaining({ asOf: expect.any(String) }),
        ]);
        expect(report.usOvernight).toMatchObject({
            sessionDate: expect.any(String),
            rows: expect.any(Array),
        });
        const sectors = report.sectors as {
            leaders: { name: string }[];
            laggards: { name: string }[];
        };
        expect(sectors.leaders.map(row => row.name)).toEqual(['반도체']);
        expect(sectors.laggards.map(row => row.name)).toEqual(['은행']);
    });

    it('한국 장 시작 전 글에는 지수 표가 없다', async () => {
        const { report } = (await run({
            market: 'kr',
            kind: 'preopen',
        })) as Report;

        expect(report).toMatchObject({ kind: 'preopen' });
        expect(report).not.toHaveProperty('indices');
        expect(report.schedule).toMatchObject({ date: '2026-12-11' });
    });

    it('서술 요약이 없는 글은 summary 키 없이 notes로 알린다', async () => {
        cache.loadKrMarketArticleStatic.mockResolvedValue(
            found(krCloseArticleRecord({ summary: null, narrative: null }))
        );

        const result = (await run({ market: 'kr', kind: 'close' })) as Report;

        expect(result.report).not.toHaveProperty('summary');
        expect(result.notes).toEqual([
            MARKET_REPORT_RESULT_NOTES.summaryMissing,
        ]);
    });

    it('요약 열이 비어도 서술 안의 요약이 있으면 그것을 쓴다', async () => {
        cache.loadKrMarketArticleStatic.mockResolvedValue(
            found(krCloseArticleRecord({ summary: null }))
        );

        const result = (await run({ market: 'kr', kind: 'close' })) as Report;

        expect(result.report.summary).toEqual(
            expect.stringContaining('코스피')
        );
        expect(result).not.toHaveProperty('notes');
    });
});

describe('getMarketReportTool 읽기 실패', () => {
    it('모든 목록이 없음이면 not_found다', async () => {
        emptyWorld();
        expect(await run({ market: 'us' })).toEqual({
            asOf: NOW,
            found: false,
            reason: 'not_found',
        });
    });

    it('목록을 읽지 못하고 찾은 글이 없으면 unavailable이다 — 글이 없다고 하지 않는다', async () => {
        emptyWorld();
        cache.loadRecentKrArticlesStatic.mockResolvedValue(DEGRADED);

        expect(await run({ market: 'kr' })).toEqual({
            asOf: NOW,
            found: false,
            reason: 'unavailable',
        });
        expect(logToolDegrade).not.toHaveBeenCalled();
    });

    it('한쪽 목록만 읽지 못해도 다른 쪽에서 찾은 글은 돌려준다', async () => {
        cache.loadRecentPreopenArticlesStatic.mockResolvedValue(DEGRADED);

        const result = (await run({ market: 'us' })) as Report;

        expect(result.report).toMatchObject({ kind: 'close' });
    });

    it('로더가 던져도 도구는 던지지 않고 unavailable로 낮춰 기록한다', async () => {
        cache.loadRecentKrArticlesStatic.mockRejectedValue(
            new Error('Failed query: select ... params: secret')
        );

        const result = await run({ market: 'kr', kind: 'close' });

        expect(result).toEqual({
            asOf: NOW,
            found: false,
            reason: 'unavailable',
        });
        expect(logToolDegrade).toHaveBeenCalledWith(
            'get_market_report',
            'market report read',
            expect.any(Error)
        );
    });
});

describe('getMarketReportTool 최악 크기', () => {
    /** 종목명이 긴 시세 행 `count`개. 가격은 소수 여러 자리로 둔다. */
    const quotes = (count: number, tag: string): QuoteRow[] =>
        Array.from({ length: count }, (_, i) => ({
            symbol: `${tag}${i}`,
            nameKo: `${tag} 긴 이름의 섹터 상장지수펀드 ${i}`,
            price: 12345.6789 + i,
            changePct: -3.14159 + i,
            vsPrevSameTimePct: 1.23456,
            asOf: '2026-12-09T21:00:00.000Z',
        }));
    const calendar = (count: number): CalendarRow[] =>
        Array.from({ length: count }, (_, i) => ({
            date: '2026-12-10T13:30:00.000Z',
            event: `Event ${i}`,
            nameKo: `매우 긴 이름의 경제 지표 발표 항목 ${i}번`,
            impact: 'High',
            actual: 1234.5678,
            estimate: 1234.1234,
            previous: 1233.9876,
            unit: '%',
            interpretationKo: '해석 '.repeat(100),
        }));
    const issues = Array.from({ length: 3 }, (_, i) => ({
        slug: `a-rather-long-issue-slug-for-the-worst-case-${i}-20261209`,
        title: `제목이 아주 길게 이어지는 이슈 ${i}: ${'가'.repeat(60)}`,
        summary: '요약 '.repeat(60),
        topic: 'monetary_policy' as const,
        firstSeenAt: '2026-12-08T13:00:00.000Z',
    }));
    const digest = {
        currentDriverKo: '가'.repeat(400),
        keyEventsKo: Array.from({ length: 8 }, () => '나'.repeat(300)),
    };
    const SUMMARY = '요약 문장입니다. '.repeat(60);

    /** 결과가 6,000자 상한 안이고, 모델이 인용해야 하는 필수 필드가 잘리지 않았는지 본다. */
    function expectWithinCapKeepingRequired(
        result: Report,
        summary: string
    ): void {
        const size = JSON.stringify(result).length;
        expect(size).toBeLessThanOrEqual(AGGREGATE_RESULT_MAX_CHARS);
        expect(result.found).toBe(true);
        expect(result.report.summary).toBe(summary);
        expect(result.report.url).toEqual(expect.stringMatching(/^https:/));
        expect(result.report.sessionDate).toEqual(expect.any(String));
        expect(result.report.title).toEqual(expect.any(String));
        expect(result.report.publishedAt).toEqual(expect.any(String));
        expect(result.report.hubUrl).toEqual(expect.any(String));
    }

    it('미국 마감 글: 모든 표를 상한까지 채우고 요약이 길어도 6,000자 안이다', async () => {
        const snapshot = buildUsCloseSnapshotV3({
            indices: quotes(6, 'IDX'),
            assets: quotes(8, 'AST'),
            sectors: quotes(11, 'SEC'),
            releasedToday: calendar(12),
            nextSession: {
                date: '2026-12-10',
                economic: calendar(12),
                earnings: Array.from({ length: 12 }, (_, i) => ({
                    symbol: `SYM${i}`,
                    nameKo: `긴 이름의 회사 ${i}`,
                    timing: 'amc',
                    epsEstimated: 4.95,
                })),
                exDividends: [],
            },
            newsDigest: digest,
            activeIssues: issues,
        });
        cache.loadMarketArticleStatic.mockImplementation(async () =>
            found(marketArticleRecord({ summary: SUMMARY }, snapshot))
        );

        const result = (await run({
            market: 'us',
            kind: 'close',
        })) as Report;

        expectWithinCapKeepingRequired(result, SUMMARY);
        expect(result.report.activeIssues).toHaveLength(3);
    });

    it('결과가 정확히 6,000자이면 그대로 싣고, 한 글자 넘으면 줄이거나 뺀다', async () => {
        const sizeWithTitle = async (title: string): Promise<number> => {
            cache.loadKrMarketArticleStatic.mockResolvedValue(
                found(krCloseArticleRecord({ title }))
            );
            return JSON.stringify(await run({ market: 'kr', kind: 'close' }))
                .length;
        };
        const probe = await sizeWithTitle('가');
        const padding = AGGREGATE_RESULT_MAX_CHARS - probe;
        expect(padding).toBeGreaterThan(0);

        cache.loadKrMarketArticleStatic.mockResolvedValue(
            found(krCloseArticleRecord({ title: '가'.repeat(1 + padding) }))
        );
        const exact = (await run({ market: 'kr', kind: 'close' })) as Report;
        expect(JSON.stringify(exact).length).toBe(AGGREGATE_RESULT_MAX_CHARS);
        expect(exact).not.toHaveProperty('notes');
        expect(exact.report).toHaveProperty('schedule');

        cache.loadKrMarketArticleStatic.mockResolvedValue(
            found(krCloseArticleRecord({ title: '가'.repeat(2 + padding) }))
        );
        const over = (await run({ market: 'kr', kind: 'close' })) as Report;
        expect(JSON.stringify(over).length).toBeLessThanOrEqual(
            AGGREGATE_RESULT_MAX_CHARS
        );
        expect(over).toHaveProperty('notes');
    });

    it('요약이 아주 길어 표가 들어가지 않으면 표를 빼고 notes로 알리며 요약은 그대로다', async () => {
        const longSummary = '가'.repeat(5_000);
        cache.loadMarketArticleStatic.mockImplementation(async () =>
            found(
                marketArticleRecord(
                    { summary: longSummary },
                    buildUsCloseSnapshotV3({
                        indices: [],
                        assets: [],
                        sectors: [],
                        releasedToday: calendar(6),
                        newsDigest: digest,
                    })
                )
            )
        );

        const result = (await run({
            market: 'us',
            kind: 'close',
        })) as Report;

        expectWithinCapKeepingRequired(result, longSummary);
        expect(result.report).not.toHaveProperty('newsDigest');
        expect(result.notes).toEqual(
            expect.arrayContaining([expect.stringContaining('left out')])
        );
    });

    it('빼지 않는 표(지수·선물·수급·이슈)를 가장 길게 채우고 긴 요약을 붙여도 6,000자 안에서 그 표들이 남는다', async () => {
        const summary = '요약 문장입니다. '.repeat(150);
        const snapshot = buildKrCloseSnapshot({
            indices: quotes(4, 'KI'),
            fx: quotes(3, 'FX'),
            sectors: quotes(11, 'KS'),
            futures: quotes(2, 'FUT'),
            investorFlows: KR_FIXTURE_FLOWS,
            usOvernight: {
                sessionDate: '2026-12-10',
                title: `미국 증시 마감 ${'가'.repeat(60)}`,
                path: '/market/daily/2026-12-10',
                rows: quotes(5, 'US'),
            },
            releasedToday: calendar(12),
            nextSession: { date: '2026-12-14', economic: calendar(12) },
            newsDigest: digest,
            activeIssues: issues,
        });
        cache.loadKrMarketArticleStatic.mockImplementation(async () =>
            found(krCloseArticleRecord({ summary }, snapshot))
        );

        const result = (await run({ market: 'kr', kind: 'close' })) as Report;

        expectWithinCapKeepingRequired(result, summary);
        for (const key of [
            'indices',
            'futures',
            'investorFlows',
            'activeIssues',
        ])
            expect(result.report).toHaveProperty(key);
    });

    it('목록만 줄이고 맞으면 줄인 목록 이름을 notes로 알린다', async () => {
        const snapshot = buildKrCloseSnapshot({
            indices: quotes(4, 'KI'),
            fx: quotes(3, 'FX'),
            sectors: quotes(11, 'KS'),
            futures: quotes(2, 'FUT'),
            investorFlows: KR_FIXTURE_FLOWS,
            releasedToday: calendar(12),
            nextSession: { date: '2026-12-14', economic: calendar(12) },
            newsDigest: digest,
            activeIssues: issues,
        });
        cache.loadKrMarketArticleStatic.mockImplementation(async () =>
            found(krCloseArticleRecord({ summary: SUMMARY }, snapshot))
        );

        const result = (await run({ market: 'kr', kind: 'close' })) as Report;

        expect(result.notes).toEqual([
            MARKET_REPORT_RESULT_NOTES.listsShortened([
                'newsDigest.keyEvents',
                'schedule.economic',
                'released',
            ]),
        ]);

        expect(JSON.stringify(result).length).toBeLessThanOrEqual(
            AGGREGATE_RESULT_MAX_CHARS
        );
    });

    it('한국 마감 글: 모든 표를 채워도 6,000자 안이다', async () => {
        const snapshot = buildKrCloseSnapshot({
            indices: quotes(4, 'KI'),
            fx: quotes(3, 'FX'),
            sectors: quotes(11, 'KS'),
            futures: quotes(2, 'FUT'),
            investorFlows: KR_FIXTURE_FLOWS,
            usOvernight: {
                sessionDate: '2026-12-10',
                title: `미국 증시 마감 ${'가'.repeat(60)}`,
                path: '/market/daily/2026-12-10',
                rows: quotes(5, 'US'),
            },
            releasedToday: calendar(12),
            nextSession: { date: '2026-12-14', economic: calendar(12) },
            newsDigest: digest,
            activeIssues: issues,
        });
        cache.loadKrMarketArticleStatic.mockImplementation(async () =>
            found(krCloseArticleRecord({ summary: SUMMARY }, snapshot))
        );

        const result = (await run({ market: 'kr', kind: 'close' })) as Report;

        expectWithinCapKeepingRequired(result, SUMMARY);
        expect(result.report.activeIssues).toHaveLength(3);
    });

    it('미국 장 시작 전 글: 선물·프리마켓·일정을 채워도 6,000자 안이다', async () => {
        const base = preopenArticleRecord();
        const snapshot = {
            ...base.data,
            futures: quotes(4, 'FUT'),
            premarketMovers: quotes(8, 'PRE'),
            today: {
                date: '2026-12-10',
                economic: calendar(12),
                earnings: Array.from({ length: 12 }, (_, i) => ({
                    symbol: `SYM${i}`,
                    nameKo: `긴 이름의 회사 ${i}`,
                    timing: 'bmo',
                    epsEstimated: 4.95,
                })),
                exDividends: [],
            },
            activeIssues: issues,
        };
        cache.loadMarketPreopenArticleStatic.mockImplementation(async () =>
            found({ ...base, summary: SUMMARY, data: snapshot })
        );

        const result = (await run({
            market: 'us',
            kind: 'preopen',
        })) as Report;

        expectWithinCapKeepingRequired(result, SUMMARY);
        const movers = result.report.premarketMovers as {
            name: string;
            asOf?: string;
        }[];
        expect(movers.map(row => row.name)).toEqual(
            quotes(5, 'PRE').map(row => row.nameKo)
        );
        expect(movers[0]).toHaveProperty('asOf');
    });
});
