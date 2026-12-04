/**
 * 넛지를 띄우지 않고, 들어오면 "수신이 꺼져 있음" 기억도 버리는 경로 — 설정·인증·수신거부 화면 자체에서는
 * 권할 게 없거나 방해만 되고, 이 화면들에서 수신을 켤 수 있어 기억이 낡는다.
 * 로케일 접두사를 뗀 경로(`useAppPathname`) 기준이다.
 */
export const NUDGE_EXCLUDED_PATH_PREFIXES = [
    '/account',
    '/login',
    '/signup',
    '/forgot-password',
    '/reset-password',
    '/email-report',
] as const;

/**
 * 넛지만 띄우지 않는 작업 화면. `/portfolio`·`/watchlist`는 종목을 담고 고치러 온 화면이라 도착하자마자
 * 모달이 그 일을 가린다(주 버튼 "종목 추가하기"를 덮었다). 담은 뒤 다른 화면으로 가면 그때 권한다. 여기서는
 * 수신을 켤 수 없으므로 "꺼져 있음" 기억은 그대로 둔다.
 */
export const NUDGE_TASK_PATH_PREFIXES = ['/portfolio', '/watchlist'] as const;

function matchesPrefix(pathname: string, prefixes: readonly string[]): boolean {
    return prefixes.some(
        prefix => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
}

/**
 * 메일 리포트 넛지를 띄우지 않는 경로인지. 앞부분을 세그먼트 단위로 맞춘다 — 하위 경로
 * (`/account/delete`)는 포함하고, 이름만 겹치는 경로(`/accounting`)는 제외하지 않는다.
 */
export function isNudgeExcludedPath(pathname: string): boolean {
    return (
        matchesPrefix(pathname, NUDGE_EXCLUDED_PATH_PREFIXES) ||
        matchesPrefix(pathname, NUDGE_TASK_PATH_PREFIXES)
    );
}

/** 들어오면 "수신이 꺼져 있음" 기억을 버리는 경로인지(설정·인증 화면). 작업 화면은 아니다. */
export function isNudgeResetPath(pathname: string): boolean {
    return matchesPrefix(pathname, NUDGE_EXCLUDED_PATH_PREFIXES);
}
