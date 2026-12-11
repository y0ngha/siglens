// 인덱스 라우트가 시장 콘텐츠 sitemap을 언제 어떤 시각으로 싣는지만 본다. 자식 엔트리 로더는 이 파일에서 고정한다.
const market = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('@/app/api/sitemap/_shared/childEntries', () => ({
    loadStaticFileEntries: vi.fn(async () => []),
    loadPopularChildEntries: vi.fn(async () => []),
    loadCryptoChildEntries: vi.fn(async () => []),
    loadMarketChildEntries: market.load,
}));
vi.mock('@/entities/sitemap-entry/lib/xml', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/entities/sitemap-entry/lib/xml')
    >()),
    toSitemapIndexXml: vi
        .fn()
        .mockReturnValue('<?xml version="1.0"?><sitemapindex/>'),
}));

import type { MockedFunction } from 'vitest';
import { GET } from '@/app/api/sitemap/route';
import { toSitemapIndexXml } from '@/entities/sitemap-entry/lib/xml';
import nextConfig from '../../../../../next.config';

const mockToSitemapIndexXml = toSitemapIndexXml as MockedFunction<
    typeof toSitemapIndexXml
>;

function indexEntries() {
    return mockToSitemapIndexXml.mock.calls.find(Boolean)?.[0] ?? [];
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe('GET /api/sitemap — 시장 콘텐츠 sitemap', () => {
    it('시장 콘텐츠가 있으면 /sitemap-market.xml을 마지막에 싣고 시각은 콘텐츠의 가장 늦은 시각이다', async () => {
        market.load.mockResolvedValue({
            entries: [{}],
            lastModified: new Date('2026-12-09T21:41:07.500Z'),
        });

        await GET(new Request('https://siglens.io/api/sitemap'));

        const entries = indexEntries();
        expect(entries.map(entry => entry.url)).toEqual([
            'https://siglens.io/sitemap-static.xml',
            'https://siglens.io/sitemap-popular.xml',
            'https://siglens.io/sitemap-crypto.xml',
            'https://siglens.io/sitemap-market.xml',
        ]);
        expect(entries[3]?.lastModified).toEqual(
            new Date('2026-12-09T21:41:07.500Z')
        );
    });

    it('싣을 주소가 하나도 없으면(lastModified null) 빈 sitemap을 광고하지 않는다', async () => {
        market.load.mockResolvedValue({ entries: [], lastModified: null });

        await GET(new Request('https://siglens.io/api/sitemap'));

        expect(indexEntries().map(entry => entry.url)).not.toContain(
            'https://siglens.io/sitemap-market.xml'
        );
    });
});

describe('nextConfig 시장 sitemap rewrite', () => {
    it('/sitemap-market.xml을 시장 콘텐츠 sitemap 라우트로 보낸다', async () => {
        await expect(nextConfig.rewrites?.()).resolves.toContainEqual({
            source: '/sitemap-market.xml',
            destination: '/api/sitemap/market',
        });
    });
});
