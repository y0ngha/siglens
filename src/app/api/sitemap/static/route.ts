import { NextResponse } from 'next/server';
import { rejectAiHost } from '@/app/api/_shared/aiHostGuard';
import { loadStaticFileEntries } from '@/app/api/sitemap/_shared/childEntries';
import { SITEMAP_CACHE_CONTROL } from '@/app/api/sitemap/_shared/constants';
import { toUrlSetXml } from '@/entities/sitemap-entry/lib/xml';

// lastmod가 "직전 마감 세션"과 DB의 콘텐츠 갱신 시각에서 나오므로 빌드 시점
// prerender 불가. CDN max-age 1h + SWR 1h로 traffic 보호.
export const dynamic = 'force-dynamic';

/** 정적 페이지·차트 가이드·신호 허브 sitemap XML. 시장 콘텐츠는 `/sitemap-market.xml`이 맡는다. */
export async function GET(request: Request): Promise<Response> {
    const aiHostRejection = rejectAiHost(request);
    if (aiHostRejection) return aiHostRejection;
    const xml = toUrlSetXml(await loadStaticFileEntries(new Date()));
    return new NextResponse(xml, {
        headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': SITEMAP_CACHE_CONTROL,
        },
    });
}
