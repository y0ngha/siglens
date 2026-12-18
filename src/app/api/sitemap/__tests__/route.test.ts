// XML 직렬화만 스텁하고 나머지(빌더 3종·maxLastModified)는 실제 구현을 쓴다 —
// 인덱스 lastmod가 "자식 sitemap 안의 최댓값"인지 검증하려면 진짜 빌더가 필요하다.
vi.mock('@/entities/sitemap-entry/lib/xml', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/entities/sitemap-entry/lib/xml')
    >()),
    toSitemapIndexXml: vi
        .fn()
        .mockReturnValue('<?xml version="1.0"?><sitemapindex/>'),
}));
// SITE_URL만 고정하고 나머지(SITE_BUILD_DATE, SITE_NAME 등)는 실제 값을 쓴다 —
// 실제 buildStaticEntries와 legal.ts가 같은 모듈의 다른 심볼을 필요로 한다.
vi.mock('@/shared/lib/seo', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/lib/seo')>()),
    SITE_URL: 'https://siglens.io',
}));

// 자식 라우트가 실제로 쓰는 입력을 고정한다 — 산문 게이트는 "산문 있는 탭 없음"(빈 Set)으로
// 두어 `/news`(최신 lastmod) 엔트리가 자식에서 빠지게 한다. 인덱스가 게이트 없이 빌드하면
// 이 입력에서 인덱스 lastmod가 자식 파일의 최댓값보다 늦어진다(회귀 조건).
vi.mock('@/entities/guide/api', () => ({
    loadGuideCatalog: vi.fn().mockResolvedValue(null),
}));
vi.mock('@/entities/sitemap-entry/server', () => ({
    loadStaticSitemapInputs: vi.fn(async () => ({})),
    loadPopularSitemapInputs: vi.fn(async () => ({
        snapshotGeneratedAt: new Map<string, Date>(),
    })),
}));

import type { MockedFunction } from 'vitest';
import { GET as getCryptoChild } from '@/app/api/sitemap/crypto/route';
import { GET as getPopularChild } from '@/app/api/sitemap/popular/route';
import { GET } from '@/app/api/sitemap/route';
import { GET as getStaticChild } from '@/app/api/sitemap/static/route';
import { buildCryptoPopularEntries } from '@/entities/sitemap-entry/lib/buildCryptoPopularEntries';
import { buildPopularEntries } from '@/entities/sitemap-entry/lib/buildPopularEntries';
import { buildStaticEntries } from '@/entities/sitemap-entry/lib/buildStaticEntries';
import { maxLastModified } from '@/entities/sitemap-entry/lib/maxLastModified';
import { toSitemapIndexXml } from '@/entities/sitemap-entry/lib/xml';
import { loadPopularSitemapInputs } from '@/entities/sitemap-entry/server';
import nextConfig from '../../../../../next.config';

const mockToSitemapIndexXml = toSitemapIndexXml as MockedFunction<
    typeof toSitemapIndexXml
>;
const mockLoadPopularSitemapInputs = loadPopularSitemapInputs as MockedFunction<
    typeof loadPopularSitemapInputs
>;

function mainHostRequest(): Request {
    return new Request('https://siglens.io/api/sitemap');
}

describe('GET /api/sitemap (index)', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('when the permanent sitemap index is requested', () => {
        it('returns XML with correct content-type and cache headers', async () => {
            const res = await GET(mainHostRequest());

            expect(res.headers.get('Content-Type')).toBe(
                'application/xml; charset=utf-8'
            );
            expect(res.headers.get('Cache-Control')).toContain('max-age=3600');
        });

        it('passes only static, popular, and crypto sitemap entries', async () => {
            await GET(mainHostRequest());

            const entries = mockToSitemapIndexXml.mock.calls[0][0];
            expect(entries).toHaveLength(3);
            expect(entries[0].url).toBe(
                'https://siglens.io/sitemap-static.xml'
            );
            expect(entries[1].url).toBe(
                'https://siglens.io/sitemap-popular.xml'
            );
            expect(entries[2].url).toBe(
                'https://siglens.io/sitemap-crypto.xml'
            );
            expect(entries.map(entry => entry.url).join('\n')).not.toContain(
                'sitemap-longtail'
            );
            expect(entries.map(entry => entry.url).join('\n')).not.toContain(
                'sitemap-removal'
            );
        });

        /**
         * 회귀 가드: 예전에는 자식 셋 모두 `lastModified: now`였다. 이 라우트가
         * `force-dynamic`이라 크롤러가 가져갈 때마다 "자식 셋이 방금 전부 바뀌었다"고
         * 말하게 되고, 인덱스 lastmod의 유일한 용도("이 자식 다시 열어볼 가치 있나")가
         * 무력화된다. 각 자식은 자기가 담은 엔트리의 최댓값을 써야 한다.
         */
        it('각 자식 lastmod는 그 sitemap 안 엔트리의 최댓값이다 (요청 시각이 아니라)', async () => {
            const now = new Date('2026-01-01T00:00:00Z');
            await GET(mainHostRequest());

            const entries = mockToSitemapIndexXml.mock.calls[0][0];
            const popularInputs = {
                snapshotGeneratedAt: new Map<string, Date>(),
            };
            const expected = [
                maxLastModified(buildStaticEntries(now), now),
                maxLastModified(buildPopularEntries(now, popularInputs), now),
                maxLastModified(
                    buildCryptoPopularEntries(now, popularInputs),
                    now
                ),
            ];

            entries.forEach((entry, i) => {
                expect(entry.lastModified.getTime()).toBe(
                    expected[i].getTime()
                );
            });
            // 셋 중 최소 하나는 요청 시각보다 과거여야 한다 — 전부 now면 회귀다.
            expect(
                entries.some(e => e.lastModified.getTime() < now.getTime())
            ).toBe(true);
        });
    });
});

/** 자식 sitemap XML 안 `<lastmod>`의 최댓값. */
async function maxChildLastmod(res: Response): Promise<number> {
    const xml = await res.text();
    const stamps = [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map(m =>
        new Date(m[1]).getTime()
    );
    expect(stamps.length).toBeGreaterThan(0);
    return Math.max(...stamps);
}

describe('GET /api/sitemap — index lastmod ↔ child sitemap 일치', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    /**
     * 회귀 가드: 인덱스가 자식과 다른 입력(산문 게이트·백테스팅 데이터일 누락)으로
     * lastmod를 계산해, 자식 파일에 없는 엔트리의 시각을 광고하던 버그.
     */
    it('인덱스가 광고하는 각 자식 lastmod는 자식 라우트 XML의 최댓값과 같다', async () => {
        await GET(mainHostRequest());
        const entries = mockToSitemapIndexXml.mock.calls[0][0];

        const childMax = [
            await maxChildLastmod(await getStaticChild(mainHostRequest())),
            await maxChildLastmod(await getPopularChild(mainHostRequest())),
            await maxChildLastmod(await getCryptoChild(mainHostRequest())),
        ];

        entries.forEach((entry, i) => {
            expect(entry.lastModified.getTime()).toBe(childMax[i]);
        });
    });
});

describe('GET /api/sitemap — 스냅샷 시각이 lastmod 최댓값일 때', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        // 크립토 공포탐욕 탭(UTC 자정)과 크립토 차트(6시간 경계 06:00)보다 늦은
        // 스냅샷을 만들 수 있도록 06:30으로 둔다.
        vi.setSystemTime(new Date('2026-01-01T06:30:00Z'));
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.useRealTimers();
        mockLoadPopularSitemapInputs.mockImplementation(async () => ({
            snapshotGeneratedAt: new Map<string, Date>(),
        }));
    });

    /**
     * 2026-10-04 lastmod 2차 정직화: 뉴스 탭은 뉴스 스냅샷 시각이다(차트 탭은 2026-12-17
     * technical 프리웜 중단 뒤 세션 마감만 쓴다). 스냅샷이 모든 세션 마감보다 늦으면 그 시각이
     * 자식 파일의 최댓값이 되고, 인덱스도 같은 값을 광고해야 한다 — 인덱스가 스냅샷
     * 입력을 무시하면 여기서 어긋난다.
     */
    it('인덱스의 popular·crypto lastmod는 자식 최댓값이고, 그 값이 스냅샷 시각이다', async () => {
        const stockNewsAt = new Date('2026-01-01T06:10:00Z');
        const cryptoNewsAt = new Date('2026-01-01T06:20:00Z');
        mockLoadPopularSitemapInputs.mockImplementation(async () => ({
            snapshotGeneratedAt: new Map<string, Date>([
                ['AAPL:news', stockNewsAt],
                ['BTCUSD:news', cryptoNewsAt],
            ]),
        }));

        await GET(mainHostRequest());
        const entries = mockToSitemapIndexXml.mock.calls[0][0];
        const popularIndex = entries.find(e =>
            e.url.endsWith('/sitemap-popular.xml')
        );
        const cryptoIndex = entries.find(e =>
            e.url.endsWith('/sitemap-crypto.xml')
        );

        const popularChildMax = await maxChildLastmod(
            await getPopularChild(mainHostRequest())
        );
        const cryptoChildMax = await maxChildLastmod(
            await getCryptoChild(mainHostRequest())
        );

        expect(popularChildMax).toBe(stockNewsAt.getTime());
        expect(popularIndex?.lastModified.getTime()).toBe(popularChildMax);
        expect(cryptoChildMax).toBe(cryptoNewsAt.getTime());
        expect(cryptoIndex?.lastModified.getTime()).toBe(cryptoChildMax);
    });
});

describe('nextConfig sitemap rewrites', () => {
    describe('when temporary removal sitemaps are requested', () => {
        it('rewrites the public XML path to the removal endpoint', async () => {
            const rewrites = await nextConfig.rewrites?.();

            expect(rewrites).toContainEqual({
                source: '/sitemap-removal-:kind.xml',
                destination: '/api/sitemap/removal/:kind',
            });
        });
    });
});
