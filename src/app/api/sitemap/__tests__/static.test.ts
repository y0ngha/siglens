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

    describe('시장 콘텐츠는 시장 sitemap(/sitemap-market.xml)이 맡는다', () => {
        const xmlEntries = () =>
            mockToUrlSetXml.mock.calls.find(Boolean)?.[0] ?? [];

        it('시장 글·이슈·시장 기대가 있어도 정적 sitemap에는 싣지 않고 읽지도 않는다', async () => {
            mockBuildStaticEntries.mockReturnValue([]);
            marketArticles.load.mockResolvedValue({
                status: 'found',
                value: [
                    {
                        kind: 'close',
                        slug: '2026-12-09',
                        sessionDate: '2026-12-09',
                        publishedAt: '2026-12-09T21:41:07.123Z',
                        updatedAt: '2026-12-09T21:41:07.500Z',
                    },
                ],
            });
            marketIssues.load.mockResolvedValue({
                status: 'found',
                value: [
                    {
                        slug: 'us-ppi-2026-11-20261210',
                        lastSeen: '2026-12-10T15:40:00.000Z',
                    },
                ],
            });
            marketExpectations.load.mockResolvedValue({
                status: 'found',
                value: {
                    indexable: true,
                    asOf: '2026-12-10T11:00:00.000Z',
                    sections: [],
                },
            });

            await GET(mainHostRequest());

            expect(xmlEntries()).toEqual([]);
            expect(marketArticles.load).not.toHaveBeenCalled();
            expect(marketIssues.load).not.toHaveBeenCalled();
            expect(marketExpectations.load).not.toHaveBeenCalled();
        });
    });

    it('includes cache-control header', async () => {
        const res = await GET(mainHostRequest());

        expect(res.headers.get('Cache-Control')).toContain(
            'stale-while-revalidate'
        );
    });
});
