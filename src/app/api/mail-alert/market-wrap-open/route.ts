import { NextResponse } from 'next/server';
import { isMailAlertLaunched } from '@/entities/mail-alert/lib/mailAlertConstants';
import {
    isMarketWrapMailEnabled,
    isMarketWrapMailOpen,
} from '@/shared/api/marketWrapMailEnabled';

// 런타임 env와 현재 시각을 읽으므로 빌드 시점에 굳으면 안 된다. 캐시는 아래 `Cache-Control`로 CDN이 맡는다.
export const dynamic = 'force-dynamic';

/**
 * 전 방문자 공통 값(쿠키·세션 무관)이라 공유 캐시가 가능하다. 시행 시각이 지나 열림으로 바뀌는 지연은 최대 1분이다.
 *
 * ⚠️ 현재 Cloudflare 캐시 규칙은 `/api`를 제외한다(`/api/notices`와 같다). `s-maxage`는 지금은 엣지에서 효과가 없고,
 * 이 경로용 CDN 규칙이 추가될 때 동작하도록 헤더만 올바르게 둔 것이다. 이 값은 env와 시각만 읽는 연산이라 오리진 부하는 없다.
 */
const CACHE_CONTROL = 'public, s-maxage=60, stale-while-revalidate=60';

/**
 * `GET /api/mail-alert/market-wrap-open` — 아침 시장 요약 카드를 보여도 되는가.
 *
 * 신청 흐름(`createMailAlertDeps`의 `marketWrapOpen`)과 발송기가 보는 것과 같은 두 함수
 * (`isMarketWrapMailEnabled() && isMarketWrapMailOpen(now)`)에 알림 공개 여부를 더한 값이다.
 *
 * 마감 글 페이지는 정적(ISR)이라 렌더 시점의 시각이 굳는다. 닫힘이 캐시에 박히면 시행일이 지나도 카드가 안 뜨므로,
 * 열림 여부는 렌더 때 읽지 않고 하이드레이션 뒤에 이 라우트로 묻는다. Server Action(POST)이 아니라 GET이라
 * 캐시할 수 있고 크롤러 렌더가 쏘지 않는다.
 */
export function GET(): Response {
    const open =
        isMailAlertLaunched() &&
        isMarketWrapMailEnabled() &&
        isMarketWrapMailOpen(new Date());
    return NextResponse.json(
        { open },
        { headers: { 'Cache-Control': CACHE_CONTROL } }
    );
}
