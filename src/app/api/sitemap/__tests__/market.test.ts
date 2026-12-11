vi.mock('next/server', async () => {
    const actual =
        await vi.importActual<typeof import('next/server')>('next/server');
    return { ...actual };
});
const guide = vi.hoisted(() => ({ catalog: vi.fn() }));
vi.mock('@/entities/guide/api', () => ({
    loadGuideCatalog: guide.catalog,
}));

// 시장 글·이슈·시장 기대는 DB·Redis를 읽는다 — 이 파일은 시장 sitemap이 그 값을 어떻게 쓰는지만 본다.
const marketArticles = vi.hoisted(() => ({
    load: vi.fn(),
    loadPreopen: vi.fn(),
    loadKr: vi.fn(),
    loadKrPreopen: vi.fn(),
    months: vi.fn(),
}));
vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    loadIndexableArticleEntriesStatic: marketArticles.load,
    loadIndexablePreopenEntriesStatic: marketArticles.loadPreopen,
    loadIndexableKrArticleEntriesStatic: marketArticles.loadKr,
    loadIndexableKrPreopenEntriesStatic: marketArticles.loadKrPreopen,
    loadMonthCountsStatic: marketArticles.months,
}));
const marketIssues = vi.hoisted(() => ({ sitemap: vi.fn(), list: vi.fn() }));
vi.mock('@/entities/market-issue/api/marketIssueStaticCache', () => ({
    loadIssueSitemapItemsStatic: marketIssues.sitemap,
    loadAllPublicIssueListStatic: marketIssues.list,
}));
const marketExpectations = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('@/entities/market-expectations/api/loadMarketExpectations', () => ({
    loadMarketExpectationsStatic: marketExpectations.load,
}));
vi.mock('@/entities/sitemap-entry/lib/xml', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/entities/sitemap-entry/lib/xml')
    >()),
    toUrlSetXml: vi.fn().mockReturnValue('<?xml version="1.0"?><urlset/>'),
}));

import type { MockedFunction } from 'vitest';
import { loadMarketChildEntries } from '@/app/api/sitemap/_shared/childEntries';
import { GET } from '@/app/api/sitemap/market/route';
import { toUrlSetXml } from '@/entities/sitemap-entry/lib/xml';

const mockToUrlSetXml = toUrlSetXml as MockedFunction<typeof toUrlSetXml>;

const NOW = new Date('2026-12-11T12:00:00.000Z');

function mainHostRequest(): Request {
    return new Request('https://siglens.io/api/sitemap/market');
}

const US_ENTRIES = [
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

const KR_ENTRY = {
    kind: 'close',
    market: 'kr',
    slug: '2026-12-11',
    sessionDate: '2026-12-11',
    publishedAt: '2026-12-11T06:56:00.000Z',
    updatedAt: '2026-12-11T06:56:30.000Z',
};

const found = (value: unknown) => ({ status: 'found', value });

function xmlEntries() {
    return mockToUrlSetXml.mock.calls.find(Boolean)?.[0] ?? [];
}

function urlsOf(entries: readonly { url: string }[]): string[] {
    return entries.map(entry => entry.url);
}

describe('GET /api/sitemap/market', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: NOW });
        vi.clearAllMocks();
        guide.catalog.mockResolvedValue(null);
        marketArticles.load.mockResolvedValue({ status: 'missing' });
        marketArticles.loadPreopen.mockResolvedValue({ status: 'missing' });
        marketArticles.loadKr.mockResolvedValue({ status: 'missing' });
        marketArticles.loadKrPreopen.mockResolvedValue({ status: 'missing' });
        marketArticles.months.mockResolvedValue({ status: 'missing' });
        marketIssues.sitemap.mockResolvedValue({ status: 'missing' });
        marketIssues.list.mockResolvedValue({ status: 'missing' });
        marketExpectations.load.mockResolvedValue({ status: 'missing' });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('ai 호스트 요청은 404이고 시장 콘텐츠를 읽지 않는다', async () => {
        const res = await GET(
            new Request('https://ai.siglens.io/api/sitemap/market', {
                headers: { host: 'ai.siglens.io' },
            })
        );

        expect(res.status).toBe(404);
        expect(marketArticles.load).not.toHaveBeenCalled();
        expect(mockToUrlSetXml).not.toHaveBeenCalled();
    });

    it('XML 콘텐츠 타입과 캐시 헤더로 답한다', async () => {
        const res = await GET(mainHostRequest());

        expect(res.headers.get('Content-Type')).toBe(
            'application/xml; charset=utf-8'
        );
        expect(res.headers.get('Cache-Control')).toContain(
            'stale-while-revalidate'
        );
    });

    describe('시장 글(/market/daily)', () => {
        it('허브, 시장 허브, 글 순서로 싣고 허브 lastmod는 가장 최근 글의 변경 시각이다', async () => {
            marketArticles.load.mockResolvedValue(found(US_ENTRIES));

            await GET(mainHostRequest());

            const entries = xmlEntries();
            expect(urlsOf(entries)).toEqual([
                'https://siglens.io/market/daily',
                'https://siglens.io/market/daily/us',
                'https://siglens.io/market/daily/us/2026-12-09',
                'https://siglens.io/market/daily/us/2026-12-08',
            ]);
            expect(entries[0]?.lastModified).toEqual(
                new Date('2026-12-09T21:41:07.500Z')
            );
            expect(entries[1]?.lastModified).toEqual(
                new Date('2026-12-09T21:41:07.500Z')
            );
        });

        it('장 시작 전 글은 /preopen 주소로, 한국 글은 /kr/ 주소로 싣고 시장 허브는 시장마다 한 줄이다', async () => {
            marketArticles.load.mockResolvedValue(found(US_ENTRIES));
            marketArticles.loadPreopen.mockResolvedValue(
                found([
                    {
                        kind: 'preopen',
                        slug: '2026-12-10',
                        sessionDate: '2026-12-10',
                        publishedAt: '2026-12-10T13:21:00.000Z',
                        updatedAt: '2026-12-10T13:21:30.000Z',
                    },
                ])
            );
            marketArticles.loadKr.mockResolvedValue(found([KR_ENTRY]));
            marketArticles.loadKrPreopen.mockResolvedValue(
                found([
                    {
                        ...KR_ENTRY,
                        kind: 'preopen',
                        publishedAt: '2026-12-10T23:06:00.000Z',
                        updatedAt: '2026-12-10T23:06:30.000Z',
                    },
                ])
            );

            await GET(mainHostRequest());

            const entries = xmlEntries();
            expect(urlsOf(entries)).toEqual([
                'https://siglens.io/market/daily',
                'https://siglens.io/market/daily/us',
                'https://siglens.io/market/daily/kr',
                'https://siglens.io/market/daily/us/2026-12-09',
                'https://siglens.io/market/daily/us/2026-12-08',
                'https://siglens.io/market/daily/us/2026-12-10/preopen',
                'https://siglens.io/market/daily/kr/2026-12-11',
                'https://siglens.io/market/daily/kr/2026-12-11/preopen',
            ]);
            expect(entries[0]?.lastModified).toEqual(
                new Date('2026-12-11T06:56:30.000Z')
            );
            // 미국 허브의 lastmod는 한국 글이 아니라 미국 글(개장 전 포함)의 가장 늦은 변경이다.
            expect(entries[1]?.lastModified).toEqual(
                new Date('2026-12-10T13:21:30.000Z')
            );
            expect(entries[2]?.lastModified).toEqual(
                new Date('2026-12-11T06:56:30.000Z')
            );
        });

        it('한국 글 목록만 못 읽어도 미국 글은 그대로 싣는다', async () => {
            marketArticles.load.mockResolvedValue(found(US_ENTRIES));
            marketArticles.loadKr.mockResolvedValue({ status: 'degraded' });

            await GET(mainHostRequest());

            expect(urlsOf(xmlEntries())).toEqual([
                'https://siglens.io/market/daily',
                'https://siglens.io/market/daily/us',
                'https://siglens.io/market/daily/us/2026-12-09',
                'https://siglens.io/market/daily/us/2026-12-08',
            ]);
        });

        it('최근 60일 창의 시작 날짜(UTC)로 목록을 읽는다', async () => {
            await GET(mainHostRequest());

            expect(marketArticles.load).toHaveBeenCalledWith('2026-10-12');
            expect(marketArticles.loadKrPreopen).toHaveBeenCalledWith(
                '2026-10-12'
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
        });
    });

    describe('월별 보관함(/market/daily/<시장>/<연>/<월>)', () => {
        it('색인 대상 글이 있는 달만 시장마다 싣고 lastmod는 그 달의 마지막 변경 시각이다', async () => {
            marketArticles.months.mockImplementation(async (market: string) =>
                found(
                    market === 'us'
                        ? [
                              {
                                  month: '2027-01',
                                  total: 2,
                                  indexable: 1,
                                  lastChangedAt: '2027-01-05T00:00:00.000Z',
                              },
                              {
                                  month: '2026-12',
                                  total: 3,
                                  indexable: 0,
                                  lastChangedAt: null,
                              },
                          ]
                        : [
                              {
                                  month: '2026-12',
                                  total: 3,
                                  indexable: 3,
                                  lastChangedAt: '2026-12-11T06:56:30.000Z',
                              },
                          ]
                )
            );

            await GET(mainHostRequest());

            const entries = xmlEntries();
            expect(
                entries.map(entry => [
                    entry.url,
                    entry.lastModified?.toISOString(),
                ])
            ).toEqual([
                [
                    'https://siglens.io/market/daily/us/2027/01',
                    '2027-01-05T00:00:00.000Z',
                ],
                [
                    'https://siglens.io/market/daily/kr/2026/12',
                    '2026-12-11T06:56:30.000Z',
                ],
            ]);
        });

        it('한 시장의 보관함 목록만 못 읽어도 다른 시장의 달은 싣는다', async () => {
            const usMonth = {
                month: '2026-12',
                total: 3,
                indexable: 3,
                lastChangedAt: '2026-12-11T06:56:30.000Z',
            };
            marketArticles.months.mockImplementation(async (market: string) =>
                market === 'kr' ? { status: 'degraded' } : found([usMonth])
            );

            await GET(mainHostRequest());

            expect(urlsOf(xmlEntries())).toEqual([
                'https://siglens.io/market/daily/us/2026/12',
            ]);
        });

        it('보관함 목록을 읽지 못하거나 던져도 sitemap은 나간다', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            marketArticles.months.mockRejectedValue(new Error('cache down'));

            const res = await GET(mainHostRequest());

            expect(res.status).toBe(200);
            expect(xmlEntries()).toEqual([]);
        });
    });

    describe('주요 이슈(/market/issues/*)', () => {
        it('색인 대상 이슈를 싣고 lastmod는 마지막 기사 시각이다', async () => {
            marketIssues.sitemap.mockImplementation(async (market: string) =>
                market === 'kr'
                    ? found([])
                    : found([
                          {
                              slug: 'us-ppi-2026-11-20261210',
                              lastSeen: '2026-12-10T15:40:00.000Z',
                              modifiedAt: '2026-12-10T15:40:00.000Z',
                          },
                          {
                              slug: 'fomc-20261209',
                              lastSeen: '2026-12-09T19:00:00.000Z',
                              modifiedAt: '2026-12-09T19:00:00.000Z',
                          },
                      ])
            );

            await GET(mainHostRequest());

            const entries = xmlEntries();
            expect(urlsOf(entries)).toEqual([
                'https://siglens.io/market/issues/us-ppi-2026-11-20261210',
                'https://siglens.io/market/issues/fomc-20261209',
            ]);
            expect(entries[0]?.lastModified).toEqual(
                new Date('2026-12-10T15:40:00.000Z')
            );
        });

        it('미국과 한국 이슈를 시장마다 읽어 마지막 기사가 늦은 순으로 합쳐 싣는다', async () => {
            marketIssues.sitemap.mockImplementation(async (market: string) =>
                found(
                    market === 'kr'
                        ? [
                              {
                                  slug: 'kr-bok-20261210',
                                  lastSeen: '2026-12-10T08:00:00.000Z',
                                  modifiedAt: '2026-12-10T08:00:00.000Z',
                              },
                          ]
                        : [
                              {
                                  slug: 'us-ppi-20261210',
                                  lastSeen: '2026-12-10T15:40:00.000Z',
                                  modifiedAt: '2026-12-10T15:40:00.000Z',
                              },
                              {
                                  slug: 'us-fomc-20261209',
                                  lastSeen: '2026-12-09T19:00:00.000Z',
                                  modifiedAt: '2026-12-09T19:00:00.000Z',
                              },
                          ]
                )
            );

            await GET(mainHostRequest());

            expect(urlsOf(xmlEntries())).toEqual([
                'https://siglens.io/market/issues/us-ppi-20261210',
                'https://siglens.io/market/issues/kr-bok-20261210',
                'https://siglens.io/market/issues/us-fomc-20261209',
            ]);
        });

        it('한 시장을 읽지 못해도 다른 시장의 이슈는 싣는다', async () => {
            marketIssues.sitemap.mockImplementation(async (market: string) =>
                market === 'kr'
                    ? { status: 'degraded' }
                    : found([
                          {
                              slug: 'us-ppi-20261210',
                              lastSeen: '2026-12-10T15:40:00.000Z',
                              modifiedAt: '2026-12-10T15:40:00.000Z',
                          },
                      ])
            );

            await GET(mainHostRequest());

            expect(urlsOf(xmlEntries())).toEqual([
                'https://siglens.io/market/issues/us-ppi-20261210',
            ]);
        });

        it('최근 90일 창의 시작 날짜(UTC)로 두 시장의 목록을 읽는다', async () => {
            await GET(mainHostRequest());

            expect(marketIssues.sitemap).toHaveBeenCalledWith(
                'us',
                '2026-09-12'
            );
            expect(marketIssues.sitemap).toHaveBeenCalledWith(
                'kr',
                '2026-09-12'
            );
        });

        it('인덱스(/market/issues)와 월별 보관함은 페이지가 읽는 두 시장 목록으로 싣는다(한국 이슈만 있어도 싣는다)', async () => {
            marketIssues.list.mockResolvedValue(
                found([
                    {
                        market: 'kr',
                        slug: 'kr-bok-20261210',
                        titleKo: '제목',
                        summaryKo: '요약이에요.',
                        firstSeen: '2026-12-10T13:20:00.000Z',
                        lastSeen: '2026-12-10T15:40:00.000Z',
                        modifiedAt: '2026-12-10T15:40:00.000Z',
                        publishedAt: '2026-12-10T14:00:00.000Z',
                        indexable: true,
                    },
                ])
            );

            await GET(mainHostRequest());

            const entries = xmlEntries();
            expect(
                entries.map(entry => [
                    entry.url,
                    entry.lastModified?.toISOString(),
                ])
            ).toEqual([
                [
                    'https://siglens.io/market/issues',
                    '2026-12-10T15:40:00.000Z',
                ],
                [
                    'https://siglens.io/market/issues/2026/12',
                    '2026-12-10T15:40:00.000Z',
                ],
            ]);
        });

        it('목록을 못 읽은 것(degraded)은 던져 잡힌 것이 아니라 정상 분기라 오류 로그 없이 비어 있다', async () => {
            const errorLog = vi
                .spyOn(console, 'error')
                .mockImplementation(() => undefined);
            marketIssues.list.mockResolvedValue({ status: 'degraded' });

            await GET(mainHostRequest());

            expect(xmlEntries()).toEqual([]);
            expect(errorLog).not.toHaveBeenCalled();
        });

        it('이슈가 없으면 아무것도 싣지 않고, 읽지 못하거나 던져도 sitemap은 나간다', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            await GET(mainHostRequest());
            expect(xmlEntries()).toEqual([]);

            mockToUrlSetXml.mockClear();
            marketIssues.sitemap.mockRejectedValueOnce(new Error('down'));
            marketIssues.list.mockRejectedValueOnce(new Error('down'));
            const thrown = await GET(mainHostRequest());
            expect(thrown.status).toBe(200);
            expect(xmlEntries()).toEqual([]);
        });
    });

    describe('시장 기대(/market/expectations)', () => {
        const display = (indexable: boolean, asOf: string | null) =>
            found({ indexable, asOf, sections: [] });

        it('색인 대상이면 lastmod가 값의 기준 시각인 항목을 싣는다', async () => {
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
            marketExpectations.load.mockResolvedValue(load);

            await GET(mainHostRequest());

            expect(xmlEntries()).toEqual([]);
        });

        it('로더가 던져도 sitemap은 나간다(이 항목만 빠진다)', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            marketExpectations.load.mockRejectedValueOnce(
                new Error('redis down')
            );

            const res = await GET(mainHostRequest());

            expect(res.status).toBe(200);
            expect(xmlEntries()).toEqual([]);
        });
    });

    describe('시장 용어 해설(/guide/macro)', () => {
        function macroSummary(slug: string, indexable = true) {
            return {
                slug,
                category: 'macro',
                order: 0,
                title: slug,
                aliases: [],
                summary: '요약',
                updatedAt: '2026-12-05T00:00:00.000Z',
                about: [],
                signals: [],
                demoFrom: null,
                indexable,
            };
        }

        it('색인 대상 해설과 3개 이상일 때의 분류 허브를 싣는다(차트 가이드는 싣지 않는다)', async () => {
            guide.catalog.mockResolvedValue({
                entries: [
                    macroSummary('cpi'),
                    macroSummary('ppi'),
                    macroSummary('fomc'),
                    macroSummary('thin', false),
                    { ...macroSummary('rsi'), category: 'indicators' },
                ],
            });

            await GET(mainHostRequest());

            expect(urlsOf(xmlEntries())).toEqual([
                'https://siglens.io/guide/macro',
                'https://siglens.io/guide/macro/cpi',
                'https://siglens.io/guide/macro/ppi',
                'https://siglens.io/guide/macro/fomc',
            ]);
        });

        it('카탈로그가 없으면 싣지 않는다', async () => {
            await GET(mainHostRequest());

            expect(xmlEntries()).toEqual([]);
        });
    });
});

describe('loadMarketChildEntries lastModified', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        guide.catalog.mockResolvedValue(null);
        marketArticles.load.mockResolvedValue({ status: 'missing' });
        marketArticles.loadPreopen.mockResolvedValue({ status: 'missing' });
        marketArticles.loadKr.mockResolvedValue({ status: 'missing' });
        marketArticles.loadKrPreopen.mockResolvedValue({ status: 'missing' });
        marketArticles.months.mockResolvedValue({ status: 'missing' });
        marketIssues.sitemap.mockResolvedValue({ status: 'missing' });
        marketIssues.list.mockResolvedValue({ status: 'missing' });
        marketExpectations.load.mockResolvedValue({ status: 'missing' });
    });

    const expectations = (asOf: string) =>
        found({ indexable: true, asOf, sections: [] });

    it('인덱스가 광고할 시각은 시장 기대가 아니라 발행·갱신 콘텐츠의 가장 늦은 시각이다', async () => {
        marketArticles.load.mockResolvedValue(found(US_ENTRIES));
        // 시장 기대는 시간마다 새로 받는 값이라 더 늦어도 이 시각을 끌어올리지 않는다.
        marketExpectations.load.mockResolvedValue(
            expectations('2026-12-11T11:00:00.000Z')
        );

        const { entries, lastModified } = await loadMarketChildEntries(NOW);

        expect(lastModified).toEqual(new Date('2026-12-09T21:41:07.500Z'));
        expect(urlsOf(entries)).toContain(
            'https://siglens.io/market/expectations'
        );
    });

    it('콘텐츠가 없고 시장 기대만 있으면 그 시각이다', async () => {
        marketExpectations.load.mockResolvedValue(
            expectations('2026-12-11T11:00:00.000Z')
        );

        await expect(loadMarketChildEntries(NOW)).resolves.toMatchObject({
            lastModified: new Date('2026-12-11T11:00:00.000Z'),
        });
    });

    it('엔트리가 하나도 없으면 lastModified는 null이다(인덱스가 싣지 않는다)', async () => {
        await expect(loadMarketChildEntries(NOW)).resolves.toEqual({
            entries: [],
            lastModified: null,
        });
    });
});
