import { NextResponse } from 'next/server';
import { rejectAiHost } from '@/app/api/_shared/aiHostGuard';
import {
    loadCryptoChildEntries,
    loadMarketChildEntries,
    loadPopularChildEntries,
    loadStaticFileEntries,
} from '@/app/api/sitemap/_shared/childEntries';
import { SITEMAP_CACHE_CONTROL } from '@/app/api/sitemap/_shared/constants';
import { maxLastModified } from '@/entities/sitemap-entry/lib/maxLastModified';
import { toSitemapIndexXml } from '@/entities/sitemap-entry/lib/xml';
import { type SitemapIndexEntry } from '@/entities/sitemap-entry/model';
import { SITE_URL } from '@/shared/lib/seo';

export const dynamic = 'force-dynamic';

/**
 * Sitemap index.
 *
 * 시장 콘텐츠 sitemap(`/sitemap-market.xml`)은 시장 글·이슈·시장 기대·시장 용어 해설을 담는다. 그 lastmod는 **발행으로 바뀌는**
 * 콘텐츠의 가장 늦은 시각이고(시간마다 갱신되는 시장 기대는 뺀다), 담을 주소가 없으면 인덱스에서도 뺀다.
 *
 * 각 자식 sitemap의 `lastmod`는 **그 sitemap이 실제로 담고 있는 엔트리 중 가장 최근
 * lastmod**다. 예전에는 셋 다 요청 시각(`now`)을 썼는데, 이 라우트가 `force-dynamic`
 * 이라 크롤러가 가져갈 때마다 "자식 셋이 방금 전부 바뀌었다"고 말하게 된다.
 * 인덱스 lastmod의 유일한 용도가 "이 자식을 다시 열어볼 가치가 있나" 판단인데
 * 그 신호를 무력화하는 셈이라, 자식을 실제로 만들어서 최댓값을 취한다.
 *
 * 자식 엔트리는 자식 라우트와 **같은 함수**(`_shared/childEntries`)로 만든다 — 입력
 * (DB 신선도·산문 게이트·백테스팅 데이터일)까지 같아야 인덱스가 광고하는 lastmod가
 * 자식 파일의 최댓값과 어긋나지 않는다. 입력 로더는 `unstable_cache`라 자식 라우트와
 * 같은 캐시 항목을 재사용하고, 빌더는 순수 함수라 최댓값만 뽑고 버린다.
 */
export async function GET(request: Request): Promise<Response> {
    const aiHostRejection = rejectAiHost(request);
    if (aiHostRejection) return aiHostRejection;
    const now = new Date();
    const [staticEntries, popularEntries, cryptoEntries, market] =
        await Promise.all([
            loadStaticFileEntries(now),
            loadPopularChildEntries(now),
            loadCryptoChildEntries(now),
            loadMarketChildEntries(now),
        ]);

    const entries: SitemapIndexEntry[] = [
        {
            url: `${SITE_URL}/sitemap-static.xml`,
            lastModified: maxLastModified(staticEntries, now),
        },
        {
            url: `${SITE_URL}/sitemap-popular.xml`,
            lastModified: maxLastModified(popularEntries, now),
        },
        {
            url: `${SITE_URL}/sitemap-crypto.xml`,
            lastModified: maxLastModified(cryptoEntries, now),
        },
        // 시장 콘텐츠 sitemap은 싣을 주소가 하나도 없으면(발행 전·스위치 꺼짐) 인덱스에도 싣지 않는다 — 빈 urlset을 광고하지 않는다.
        // 시각은 **발행·갱신 콘텐츠**의 가장 늦은 시각이다(`MarketChildSitemap.lastModified`): 시간마다 새로 받는 시장 기대는 빠진다.
        ...(market.lastModified === null
            ? []
            : [
                  {
                      url: `${SITE_URL}/sitemap-market.xml`,
                      lastModified: market.lastModified,
                  },
              ]),
    ];

    const xml = toSitemapIndexXml(entries);
    return new NextResponse(xml, {
        headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': SITEMAP_CACHE_CONTROL,
        },
    });
}
