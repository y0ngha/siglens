vi.mock('next/server', async () => {
    const actual =
        await vi.importActual<typeof import('next/server')>('next/server');
    return { ...actual };
});
vi.mock('@/entities/guide/api', () => ({
    loadGuideCatalog: vi.fn().mockResolvedValue(null),
}));
// 신호 이력 집계는 DB를 읽는다 — 목 없이 두면 테스트가 실제 DB 클라이언트로 간다.
const signalHubCounts = vi.hoisted(() => ({
    value: [] as {
        signalType: string;
        symbols: number;
        latestSession: string;
    }[],
}));
vi.mock('@/entities/signal-history/api', () => ({
    loadSignalHubCounts: vi.fn(async () => signalHubCounts.value),
}));

// 시장 글(`/market/daily`) 목록은 DB를 읽는다 — 이 파일은 정적 sitemap이 그 목록을 어떻게 쓰는지만 본다.
const marketArticles = vi.hoisted(() => ({
    load: vi.fn(),
    loadPreopen: vi.fn(),
    loadKr: vi.fn(),
    loadKrPreopen: vi.fn(),
}));
vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    loadIndexableArticleEntriesStatic: marketArticles.load,
    loadIndexablePreopenEntriesStatic: marketArticles.loadPreopen,
    loadIndexableKrArticleEntriesStatic: marketArticles.loadKr,
    loadIndexableKrPreopenEntriesStatic: marketArticles.loadKrPreopen,
}));

// 주요 이슈(`/market/issues/*`) 목록은 DB를 읽는다 — 이 파일은 정적 sitemap이 그 목록을 어떻게 쓰는지만 본다.
const marketIssues = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('@/entities/market-issue/api/marketIssueStaticCache', () => ({
    loadIssueSitemapItemsStatic: marketIssues.load,
}));

// 시장 기대(`/market/expectations`) 값은 저장소(Redis·DB)를 읽는다 — 이 파일은 정적 sitemap이 그 값을 어떻게 쓰는지만 본다.
const marketExpectations = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('@/entities/market-expectations/api/loadMarketExpectations', () => ({
    loadMarketExpectationsStatic: marketExpectations.load,
}));

vi.mock('@/entities/sitemap-entry/lib/buildStaticEntries', () => ({
    buildStaticEntries: vi.fn().mockReturnValue([]),
}));
vi.mock('@/entities/sitemap-entry/lib/xml', () => ({
    toUrlSetXml: vi.fn().mockReturnValue('<?xml version="1.0"?><urlset/>'),
}));
vi.mock('@/entities/sitemap-entry/lib/backtestingDataDate', () => ({
    backtestingDataDate: vi.fn(() => BACKTESTING_DATA_AT),
}));

import type { MockedFunction } from 'vitest';
import { GET } from '@/app/api/sitemap/static/route';
import { buildStaticEntries } from '@/entities/sitemap-entry/lib/buildStaticEntries';
import { toUrlSetXml } from '@/entities/sitemap-entry/lib/xml';

const BACKTESTING_DATA_AT = new Date('2026-03-31T00:00:00.000Z');

const mockBuildStaticEntries = buildStaticEntries as MockedFunction<
    typeof buildStaticEntries
>;
const mockToUrlSetXml = toUrlSetXml as MockedFunction<typeof toUrlSetXml>;

function mainHostRequest(): Request {
    return new Request('https://siglens.io/api/sitemap/static');
}

describe('GET /api/sitemap/static', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        signalHubCounts.value = [];
        marketArticles.load.mockResolvedValue({ status: 'missing' });
        marketArticles.loadPreopen.mockResolvedValue({ status: 'missing' });
        marketArticles.loadKr.mockResolvedValue({ status: 'missing' });
        marketArticles.loadKrPreopen.mockResolvedValue({ status: 'missing' });
        marketIssues.load.mockResolvedValue({ status: 'missing' });
        marketExpectations.load.mockResolvedValue({ status: 'missing' });
    });

    it('returns XML with correct content-type header', async () => {
        const res = await GET(mainHostRequest());

        expect(res.headers.get('Content-Type')).toBe(
            'application/xml; charset=utf-8'
        );
    });

    it('passes the backtesting data date through to buildStaticEntries', async () => {
        await GET(mainHostRequest());

        expect(mockBuildStaticEntries).toHaveBeenCalledWith(
            expect.any(Date),
            expect.objectContaining({
                backtestingDataDate: BACKTESTING_DATA_AT,
            })
        );
    });

    it('passes a Date to buildStaticEntries', async () => {
        await GET(mainHostRequest());

        expect(mockBuildStaticEntries).toHaveBeenCalledTimes(1);
        expect(mockBuildStaticEntries.mock.calls[0][0]).toBeInstanceOf(Date);
    });

    it('passes built entries to toUrlSetXml', async () => {
        const entries = [
            {
                url: 'https://siglens.io/',
                lastModified: new Date(),
                changeFrequency: 'daily' as const,
                priority: 1.0,
            },
        ];
        mockBuildStaticEntries.mockReturnValue(entries);

        await GET(mainHostRequest());

        expect(mockToUrlSetXml).toHaveBeenCalledWith(entries);
    });

    it('색인 기준을 채운 신호 페이지만 정적 엔트리 뒤에 싣는다', async () => {
        mockBuildStaticEntries.mockReturnValue([]);
        signalHubCounts.value = [
            {
                signalType: 'golden_cross',
                symbols: 5,
                latestSession: '2026-11-13',
            },
            {
                signalType: 'death_cross',
                symbols: 4,
                latestSession: '2026-11-13',
            },
        ];

        await GET(mainHostRequest());

        const entries = mockToUrlSetXml.mock.calls.find(Boolean)?.[0] ?? [];
        const urls = entries.map(entry => entry.url);
        expect(urls).toContain(
            'https://siglens.io/market/signals/golden-cross'
        );
        expect(urls).not.toContain(
            'https://siglens.io/market/signals/death-cross'
        );
    });

    describe('시장 글(/market/daily)', () => {
        const ENTRIES = [
            {
                kind: 'close',
                slug: '2026-12-09',
                sessionDate: '2026-12-09',
                publishedAt: '2026-12-09T21:41:07.123Z',
                updatedAt: '2026-12-09T21:41:07.500Z',
            },
            {
                kind: 'close',
                slug: '2026-12-08',
                sessionDate: '2026-12-08',
                publishedAt: '2026-12-08T21:40:00.000Z',
                updatedAt: '2026-12-08T21:40:30.000Z',
            },
        ];

        function xmlEntries() {
            return mockToUrlSetXml.mock.calls.find(Boolean)?.[0] ?? [];
        }

        it('색인 대상 글을 정적 엔트리 뒤에 싣고, 허브가 글보다 먼저이며 lastmod는 가장 최근 글의 변경 시각이다', async () => {
            mockBuildStaticEntries.mockReturnValue([]);
            marketArticles.load.mockResolvedValue({
                status: 'found',
                value: ENTRIES,
            });

            await GET(mainHostRequest());

            const entries = xmlEntries();
            expect(entries.map(entry => entry.url)).toEqual([
                'https://siglens.io/market/daily',
                'https://siglens.io/market/daily/us/2026-12-09',
                'https://siglens.io/market/daily/us/2026-12-08',
            ]);
            expect(entries[0]?.lastModified).toEqual(
                new Date('2026-12-09T21:41:07.500Z')
            );
        });

        it('장 시작 전 글도 마감 글 뒤에 /preopen 주소로 싣고 허브 lastmod는 둘 중 늦은 쪽이다', async () => {
            mockBuildStaticEntries.mockReturnValue([]);
            marketArticles.load.mockResolvedValue({
                status: 'found',
                value: ENTRIES,
            });
            marketArticles.loadPreopen.mockResolvedValue({
                status: 'found',
                value: [
                    {
                        kind: 'preopen',
                        slug: '2026-12-10',
                        sessionDate: '2026-12-10',
                        publishedAt: '2026-12-10T13:21:00.000Z',
                        updatedAt: '2026-12-10T13:21:30.000Z',
                    },
                ],
            });

            await GET(mainHostRequest());

            const entries = xmlEntries();
            expect(entries.map(entry => entry.url)).toEqual([
                'https://siglens.io/market/daily',
                'https://siglens.io/market/daily/us/2026-12-09',
                'https://siglens.io/market/daily/us/2026-12-08',
                'https://siglens.io/market/daily/us/2026-12-10/preopen',
            ]);
            expect(entries[0]?.lastModified).toEqual(
                new Date('2026-12-10T13:21:30.000Z')
            );
        });

        it('한국 마감·개장 전 글은 /kr/ 주소로 싣고 허브 lastmod는 가장 늦은 글이다', async () => {
            mockBuildStaticEntries.mockReturnValue([]);
            marketArticles.load.mockResolvedValue({
                status: 'found',
                value: ENTRIES,
            });
            marketArticles.loadKr.mockResolvedValue({
                status: 'found',
                value: [
                    {
                        kind: 'close',
                        market: 'kr',
                        slug: '2026-12-11',
                        sessionDate: '2026-12-11',
                        publishedAt: '2026-12-11T06:56:00.000Z',
                        updatedAt: '2026-12-11T06:56:30.000Z',
                    },
                ],
            });
            marketArticles.loadKrPreopen.mockResolvedValue({
                status: 'found',
                value: [
                    {
                        kind: 'preopen',
                        market: 'kr',
                        slug: '2026-12-11',
                        sessionDate: '2026-12-11',
                        publishedAt: '2026-12-10T23:06:00.000Z',
                        updatedAt: '2026-12-10T23:06:30.000Z',
                    },
                ],
            });

            await GET(mainHostRequest());

            const entries = xmlEntries();
            expect({
                urls: entries.map(entry => entry.url),
                hubLastModified: entries[0]?.lastModified,
            }).toEqual({
                urls: [
                    'https://siglens.io/market/daily',
                    'https://siglens.io/market/daily/us/2026-12-09',
                    'https://siglens.io/market/daily/us/2026-12-08',
                    'https://siglens.io/market/daily/kr/2026-12-11',
                    'https://siglens.io/market/daily/kr/2026-12-11/preopen',
                ],
                hubLastModified: new Date('2026-12-11T06:56:30.000Z'),
            });
        });

        it('한국 글 목록만 못 읽어도 미국 글은 그대로 싣는다', async () => {
            mockBuildStaticEntries.mockReturnValue([]);
            marketArticles.load.mockResolvedValue({
                status: 'found',
                value: ENTRIES,
            });
            marketArticles.loadKr.mockResolvedValue({ status: 'degraded' });

            await GET(mainHostRequest());

            expect(xmlEntries().map(entry => entry.url)).toEqual([
                'https://siglens.io/market/daily',
                'https://siglens.io/market/daily/us/2026-12-09',
                'https://siglens.io/market/daily/us/2026-12-08',
            ]);
        });

        it('최근 60일 창의 시작 날짜(UTC)로 목록을 읽는다', async () => {
            vi.useFakeTimers({ now: new Date('2026-12-10T12:00:00.000Z') });
            try {
                await GET(mainHostRequest());
            } finally {
                vi.useRealTimers();
            }

            expect(marketArticles.load).toHaveBeenCalledWith('2026-10-11');
            expect(marketArticles.loadPreopen).toHaveBeenCalledWith(
                '2026-10-11'
            );
        });

        it('글이 없으면 허브도 글도 싣지 않는다(빈 허브는 noindex다)', async () => {
            await GET(mainHostRequest());

            expect(xmlEntries()).toEqual([]);
        });

        it('읽지 못하거나 로더가 던져도 sitemap은 나간다(글 목록만 빠진다)', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            marketArticles.load.mockResolvedValueOnce({ status: 'degraded' });
            const degraded = await GET(mainHostRequest());
            expect(degraded.status).toBe(200);
            expect(xmlEntries()).toEqual([]);

            mockToUrlSetXml.mockClear();
            marketArticles.load.mockRejectedValueOnce(new Error('cache down'));
            const thrown = await GET(mainHostRequest());
            expect(thrown.status).toBe(200);
            expect(xmlEntries()).toEqual([]);
            vi.restoreAllMocks();
        });
    });

    describe('주요 이슈(/market/issues/*)', () => {
        const xmlEntries = () =>
            mockToUrlSetXml.mock.calls.find(Boolean)?.[0] ?? [];

        it('색인 대상 이슈를 정적 엔트리 뒤에 싣고 lastmod는 마지막 기사 시각이다', async () => {
            mockBuildStaticEntries.mockReturnValue([]);
            marketIssues.load.mockImplementation(async (market: string) =>
                market === 'kr'
                    ? { status: 'found', value: [] }
                    : {
                          status: 'found',
                          value: [
                              {
                                  slug: 'us-ppi-2026-11-20261210',
                                  lastSeen: '2026-12-10T15:40:00.000Z',
                              },
                              {
                                  slug: 'fomc-20261209',
                                  lastSeen: '2026-12-09T19:00:00.000Z',
                              },
                          ],
                      }
            );

            await GET(mainHostRequest());

            const entries = xmlEntries();
            expect(entries.map(entry => entry.url)).toEqual([
                'https://siglens.io/market/issues/us-ppi-2026-11-20261210',
                'https://siglens.io/market/issues/fomc-20261209',
            ]);
            expect(entries[0]?.lastModified).toEqual(
                new Date('2026-12-10T15:40:00.000Z')
            );
        });

        it('미국과 한국 이슈를 시장마다 읽어 마지막 기사가 늦은 순으로 합쳐 싣는다', async () => {
            mockBuildStaticEntries.mockReturnValue([]);
            marketIssues.load.mockImplementation(async (market: string) => ({
                status: 'found',
                value:
                    market === 'kr'
                        ? [
                              {
                                  slug: 'kr-bok-20261210',
                                  lastSeen: '2026-12-10T08:00:00.000Z',
                              },
                          ]
                        : [
                              {
                                  slug: 'us-ppi-20261210',
                                  lastSeen: '2026-12-10T15:40:00.000Z',
                              },
                              {
                                  slug: 'us-fomc-20261209',
                                  lastSeen: '2026-12-09T19:00:00.000Z',
                              },
                          ],
            }));

            await GET(mainHostRequest());

            expect(xmlEntries().map(entry => entry.url)).toEqual([
                'https://siglens.io/market/issues/us-ppi-20261210',
                'https://siglens.io/market/issues/kr-bok-20261210',
                'https://siglens.io/market/issues/us-fomc-20261209',
            ]);
        });

        it('한 시장을 읽지 못해도 다른 시장의 이슈는 싣는다', async () => {
            mockBuildStaticEntries.mockReturnValue([]);
            marketIssues.load.mockImplementation(async (market: string) =>
                market === 'kr'
                    ? { status: 'degraded' }
                    : {
                          status: 'found',
                          value: [
                              {
                                  slug: 'us-ppi-20261210',
                                  lastSeen: '2026-12-10T15:40:00.000Z',
                              },
                          ],
                      }
            );

            await GET(mainHostRequest());

            expect(xmlEntries().map(entry => entry.url)).toEqual([
                'https://siglens.io/market/issues/us-ppi-20261210',
            ]);
        });

        it('최근 90일 창의 시작 날짜(UTC)로 목록을 읽는다', async () => {
            vi.useFakeTimers({ now: new Date('2026-12-10T12:00:00.000Z') });
            try {
                await GET(mainHostRequest());
            } finally {
                vi.useRealTimers();
            }

            expect(marketIssues.load).toHaveBeenCalledWith('us', '2026-09-11');
            expect(marketIssues.load).toHaveBeenCalledWith('kr', '2026-09-11');
        });

        it('이슈가 없으면 아무것도 싣지 않는다', async () => {
            await GET(mainHostRequest());

            expect(xmlEntries()).toEqual([]);
        });

        it('읽지 못하거나 로더가 던져도 sitemap은 나간다(이슈 목록만 빠진다)', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            marketIssues.load.mockResolvedValueOnce({ status: 'degraded' });
            const degraded = await GET(mainHostRequest());
            expect(degraded.status).toBe(200);
            expect(xmlEntries()).toEqual([]);

            mockToUrlSetXml.mockClear();
            marketIssues.load.mockRejectedValueOnce(new Error('cache down'));
            const thrown = await GET(mainHostRequest());
            expect(thrown.status).toBe(200);
            expect(xmlEntries()).toEqual([]);
            vi.restoreAllMocks();
        });
    });

    describe('시장 기대(/market/expectations)', () => {
        const xmlEntries = () =>
            mockToUrlSetXml.mock.calls.find(Boolean)?.[0] ?? [];
        const display = (indexable: boolean, asOf: string | null) => ({
            status: 'found',
            value: { indexable, asOf, sections: [] },
        });

        it('색인 대상이면 lastmod가 값의 기준 시각인 항목을 싣는다', async () => {
            mockBuildStaticEntries.mockReturnValue([]);
            marketExpectations.load.mockResolvedValue(
                display(true, '2026-12-10T11:00:00.000Z')
            );

            await GET(mainHostRequest());

            expect(xmlEntries()).toMatchObject([
                {
                    url: 'https://siglens.io/market/expectations',
                    lastModified: new Date('2026-12-10T11:00:00.000Z'),
                },
            ]);
        });

        it.each([
            [
                'noindex 화면(색인 판정 거짓)',
                display(false, '2026-12-10T11:00:00.000Z'),
            ],
            ['기준 시각이 없다', display(true, null)],
            ['기준 시각을 읽을 수 없다', display(true, 'not-a-date')],
            ['값이 없다', { status: 'missing' }],
            ['읽지 못했다', { status: 'degraded' }],
        ])('%s: 싣지 않는다', async (_label, load) => {
            mockBuildStaticEntries.mockReturnValue([]);
            marketExpectations.load.mockResolvedValue(load);

            await GET(mainHostRequest());

            expect(xmlEntries()).toEqual([]);
        });

        it('로더가 던져도 sitemap은 나간다(이 항목만 빠진다)', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            mockBuildStaticEntries.mockReturnValue([]);
            marketExpectations.load.mockRejectedValueOnce(
                new Error('redis down')
            );

            const res = await GET(mainHostRequest());

            expect(res.status).toBe(200);
            expect(xmlEntries()).toEqual([]);
            vi.restoreAllMocks();
        });
    });

    it('includes cache-control header', async () => {
        const res = await GET(mainHostRequest());

        expect(res.headers.get('Cache-Control')).toContain(
            'stale-while-revalidate'
        );
    });
});
