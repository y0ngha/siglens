'use client';

import { useAuthReturnHref } from '@/shared/hooks/useAuthReturnHref';
import { authNextQuery } from '@/shared/lib/auth/redirect';

/**
 * 로그인·회원가입 화면의 앱 경로(로케일 접두사 없음). 그 화면의 카드가 이미 같은 일을 하므로 헤더는 같은 링크를
 * 숨긴다(`HeaderUserMenu`).
 */
export const AUTH_PAGE_PATHS: ReadonlySet<string> = new Set([
    '/login',
    '/signup',
]);

const LOGIN_PATH = '/login';

/**
 * 헤더·드로어의 로그인·회원가입 href 뒤에 붙일 `?next=` 쿼리.
 *
 * - ai 호스트(`authNext`가 있을 때): 그 SSO handoff 경로를 그대로 싣는다(로그인 뒤 ai 호스트로 돌아간다).
 * - 메인 호스트: 분석 화면의 가입 유도와 같은 규칙(`useAuthReturnHref`)으로 지금 화면을 싣는다 — 하던 일 중간에
 *   가입·로그인해도 그 화면(쿼리·해시 포함)으로 돌아온다. 하이드레이션 전(서버 HTML)에는 싣지 않아 페이지마다 다른
 *   가입 URL이 크롤되지 않고, 홈과 게스트 전용 인증 화면(로그인·가입·비밀번호 찾기·재설정과 그 하위 경로)도 돌아갈
 *   곳으로 치지 않는다. 그 규칙을 여기 다시 적지 않으려고 로그인 href에서 경로를 떼어 쿼리만 쓴다(가입 링크도 같은
 *   `next`를 쓴다).
 *
 * `authNext` 자체는 바꾸지 않는다. `Header`는 `authNext`가 없다는 것으로 메인 호스트를 알아보고 내 종목 버튼과
 * "AI에게 묻기"를 그리므로, 메인 호스트의 돌아올 경로는 이 쿼리에만 싣는다.
 */
export function useAuthReturnQuery(authNext: string | undefined): string {
    const returnQuery = useAuthReturnHref(LOGIN_PATH).slice(LOGIN_PATH.length);
    return authNext === undefined ? returnQuery : authNextQuery(authNext);
}
