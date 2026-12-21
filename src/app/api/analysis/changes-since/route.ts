import { NextResponse } from 'next/server';
import type { ChangesSinceLastAnalysisResponse } from '@/entities/chat-conversation/lib/changesSinceLastAnalysis';
import { peekChangesSinceForCaller } from '@/entities/chat-conversation/server/peekChangesSinceForCaller';

// 세션(tier)을 읽으므로 요청마다 돈다.
export const dynamic = 'force-dynamic';

/**
 * 호출자 tier에 따라 비교에 쓰는 가격대가 달라지므로 공유 캐시에 두지 않는다. 같은 화면 안의 반복 호출은 클라이언트
 * React Query가 막는다.
 */
const CACHE_CONTROL = 'private, no-store';

/**
 * `GET /api/analysis/changes-since?symbol=&analyzedAt=` — 분석 카드의 "지난 분석 이후 달라진 점". 서버 액션이 아니라 GET인
 * 이유: 첫 사람 입력(대개 탭 누르기)에 불리는 서버 액션은 Next 라우터 액션 큐를 타서 그 사이 시작한 화면 이동을 되돌릴 수
 * 있다. 검증 실패·기준 없음·항목 없음·오류·시간 초과는 모두 `{ result: null }`이다(`peekChangesSinceForCaller`).
 */
export async function GET(request: Request): Promise<Response> {
    const params = new URL(request.url).searchParams;
    const body: ChangesSinceLastAnalysisResponse = {
        result: await peekChangesSinceForCaller({
            symbol: params.get('symbol'),
            analyzedAt: params.get('analyzedAt'),
        }),
    };
    return NextResponse.json(body, {
        headers: { 'Cache-Control': CACHE_CONTROL },
    });
}
