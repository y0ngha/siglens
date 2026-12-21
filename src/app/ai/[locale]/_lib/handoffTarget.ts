import { localePath, type Locale } from '@/shared/i18n/locales';

/**
 * 핸드오프 왕복에서 살려 보낼 쿼리. `q`는 siglens.io의 질문 진입 링크, `ask`는 그 질문을 도착하자마자
 * 보내라는 표시(`aiAskUrl`의 `sendOnArrival`)다 — 메인 사이트에만 로그인한 회원의 첫 방문은 이 왕복을
 * 거치므로, 버리면 그 회원만 방금 누른 질문이 입력창에 남는다. 302 왕복은 원래 페이지의 referrer를
 * 그대로 두므로 도착 화면의 출처 판정도 그대로다. 나머지는 광고 클릭 식별자와 캠페인 태그다 — 버리면
 * 광고에서 온 방문의 전환이 광고와 연결되지 않는다. 목록 밖 파라미터는 버린다.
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
