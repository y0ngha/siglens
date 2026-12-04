import { NextResponse } from 'next/server';
import type { OverallPeekResponse } from '@/entities/analysis/lib/overallPeek';
import { peekOverallForCaller } from '@/entities/analysis/server/peekOverallForCaller';

// 세션(tier)을 읽으므로 요청마다 돈다.
export const dynamic = 'force-dynamic';

/**
 * 호출자 tier에 따라 결과가 달라(회원만 분봉을 엿본다) 공유 캐시에 두지 않는다. 같은 세션 안의 반복
 * 호출은 클라이언트 React Query가 막는다(미스도 세션 동안 기억).
 */
const CACHE_CONTROL = 'private, no-store';

/**
 * `GET /api/analysis/overall-peek?symbol=&tf=&model=&reasoning=1&locale=` — 저장된 최근 종합 분석.
 * Redis GET 한 번이고 생성·입력 조회는 없다. 검증 실패·미스·오류는 모두 `{ result: null }`이다
 * (`peekOverallForCaller`).
 */
export async function GET(request: Request): Promise<Response> {
    const params = new URL(request.url).searchParams;
    const body: OverallPeekResponse = {
        result: await peekOverallForCaller({
            symbol: params.get('symbol'),
            timeframe: params.get('tf'),
            modelId: params.get('model'),
            reasoning: params.get('reasoning') === '1',
            locale: params.get('locale'),
        }),
    };
    return NextResponse.json(body, {
        headers: { 'Cache-Control': CACHE_CONTROL },
    });
}
