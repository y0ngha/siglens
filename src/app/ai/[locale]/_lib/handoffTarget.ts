import { localePath, type Locale } from '@/shared/i18n/locales';

/**
 * 핸드오프 왕복에서 살려 보낼 쿼리. `q`는 siglens.io의 질문 진입 링크, `ask`는 그 질문을 도착하자마자
 * 보내라는 표시(`aiAskUrl`의 `sendOnArrival`)다 — 메인 사이트에만 로그인한 회원의 첫 방문은 이 왕복을
 * 거치므로, 버리면 그 회원만 방금 누른 질문이 입력창에 남는다.
 *
 * 왕복 뒤에도 도착 화면의 출처 판정(`document.referrer`가 메인 사이트 출처인가)은 그대로다. 리다이렉트는
 * 요청의 referrer(메인 사이트에서 누른 페이지)를 바꾸지 않고 referrer 정책만 리다이렉트 응답의
 * `Referrer-Policy` 헤더로 갱신하며, 헤더가 없는 홉은 정책을 바꾸지 않는다(Fetch Standard "HTTP-redirect
 * fetch"이 부르는 W3C Referrer Policy의 "Set request's referrer policy on redirect"). 두 호스트는 같은 앱이라
 * 메인 사이트 페이지와 왕복의 모든 홉(이 페이지의 `redirect()`, `/api/auth/handoff*` 라우트)이
 * `next.config.ts` `headers()`의 `source: '/(.*)'` 규칙으로 `strict-origin-when-cross-origin`을 보낸다.
 * 그래서 교차 출처인 마지막 홉에서 referrer는 메인 사이트 출처(`https://siglens.io/`)로 남는다.
 * 이 규칙을 `no-referrer`·`same-origin`처럼 교차 출처에서 지우는 정책으로 바꾸면 도착해도 보내지 않고
 * 입력창에 채우기만 한다(안전한 쪽으로 멈춘다).
 *
 * 나머지는 광고 클릭 식별자와 캠페인 태그다 — 버리면 광고에서 온 방문의 전환이 광고와 연결되지 않는다.
 * 목록 밖 파라미터는 버린다.
 */
const CARRIED_PARAMS = [
    'q',
    'ask',
    'gclid',
    'gbraid',
    'wbraid',
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_term',
    'utm_content',
] as const;

/**
 * 핸드오프 후 돌아올 로케일 포함 경로(`next`) — `maybeHandoffRedirect`의 순수 부분.
 *
 * `CARRIED_PARAMS`만 인코딩해 실어 `?q=`와 광고 클릭 식별자를 지킨다.
 */
export function buildHandoffNext(
    locale: Locale,
    path: string,
    searchParams: Record<string, string | string[] | undefined>
): string {
    const query = CARRIED_PARAMS.flatMap(key => {
        const value = searchParams[key];
        return typeof value === 'string' && value
            ? [`${key}=${encodeURIComponent(value)}`]
            : [];
    }).join('&');
    return `${localePath(locale, path)}${query ? `?${query}` : ''}`;
}
