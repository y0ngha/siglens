import { NextResponse } from 'next/server';
import { rejectAiHost } from '@/app/api/_shared/aiHostGuard';
import { loadMarketChildEntries } from '@/app/api/sitemap/_shared/childEntries';
import { SITEMAP_CACHE_CONTROL } from '@/app/api/sitemap/_shared/constants';
import { toUrlSetXml } from '@/entities/sitemap-entry/lib/xml';

// 시장 글·이슈의 목록은 DB에 있어 빌드 시점 prerender 불가. CDN max-age 1h + SWR 1h로 traffic 보호.
export const dynamic = 'force-dynamic';

/**
 * 시장 콘텐츠 sitemap XML: 시장 글(허브, 시장별 허브, 월별 보관함, 글), 주요 이슈, 시장 기대, 시장 용어 해설. 발행으로 늘고
 * 바뀌는 주소를 정적 sitemap(`/sitemap-static.xml`)과 따로 둬 정적 sitemap의 날짜가 이 콘텐츠를 따라 움직이지 않는다.
 */
export async function GET(request: Request): Promise<Response> {
    const aiHostRejection = rejectAiHost(request);
    if (aiHostRejection) return aiHostRejection;
    const { entries } = await loadMarketChildEntries(new Date());
    return new NextResponse(toUrlSetXml(entries), {
        headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': SITEMAP_CACHE_CONTROL,
        },
    });
}
