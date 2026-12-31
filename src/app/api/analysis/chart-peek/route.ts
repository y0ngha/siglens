import { NextResponse } from 'next/server';
import type { ChartConclusionPeekResponse } from '@/entities/analysis/lib/chartConclusionPeek';
import { peekChartConclusionForCaller } from '@/entities/analysis/server/peekChartConclusionForCaller';

// 세션(tier)을 읽으므로 요청마다 돈다.
export const dynamic = 'force-dynamic';

/**
 * 호출자 tier에 따라 가격이 가려지거나 보이므로 공유 캐시에 두지 않는다. 같은 세션 안의 반복 호출은 클라이언트
 * React Query가 막는다.
 */
const CACHE_CONTROL = 'private, no-store';

/**
 * `GET /api/analysis/chart-peek?symbol=&locale=&profile=&kind=` — 탭 화면 결론 띠가 읽는 캐시된 차트 분석 요약. Redis 읽기뿐이고
 * 생성·미터·평이화는 없다. 검증 실패·미스·오류·시간 초과는 모두 `{ result: null }`이다(`peekChartConclusionForCaller`).
 */
export async function GET(request: Request): Promise<Response> {
    const params = new URL(request.url).searchParams;
    const body: ChartConclusionPeekResponse = {
        result: await peekChartConclusionForCaller({
            symbol: params.get('symbol'),
            locale: params.get('locale'),
            marketProfile: params.get('profile'),
            instrumentKind: params.get('kind'),
        }),
    };
    return NextResponse.json(body, {
        headers: { 'Cache-Control': CACHE_CONTROL },
    });
}
