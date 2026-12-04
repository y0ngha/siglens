import { X_HANDLE_CHARS } from '@/shared/api/x/xHandle';

/** `x.com/<이름>` 꼴이지만 계정이 아닌 경로. */
const RESERVED_PATHS: ReadonlySet<string> = new Set([
    'about',
    'compose',
    'download',
    'explore',
    'hashtag',
    'help',
    'home',
    'i',
    'intent',
    'login',
    'messages',
    'notifications',
    'oembed',
    'privacy',
    'search',
    'settings',
    'share',
    'signup',
    'tos',
    'web',
    'widgets',
]);

const X_HOSTS: ReadonlySet<string> = new Set([
    'x.com',
    'www.x.com',
    'mobile.x.com',
    'twitter.com',
    'www.twitter.com',
    'mobile.twitter.com',
]);

const PROFILE_PATH = new RegExp(`^/@?(${X_HANDLE_CHARS})/?$`);

/**
 * X 프로필 주소에서 핸들을 얻는다(`https://x.com/Rigetti?lang=en` → `Rigetti`). 프로필 주소가 아니면 `null`:
 * 글 주소(`/handle/status/…`)나 그 밖의 하위 경로, 예약 경로(`/search`, `/i/…`), 다른 호스트.
 */
export function xProfileHandleOfUrl(url: string): string | null {
    if (!URL.canParse(url)) return null;
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
        return null;
    if (!X_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    const handle = PROFILE_PATH.exec(parsed.pathname)?.[1];
    if (handle === undefined) return null;
    return RESERVED_PATHS.has(handle.toLowerCase()) ? null : handle;
}

/** 주소 목록에서 X 프로필 핸들을 순서대로, 대소문자 무시하고 한 번씩, `max`개까지 얻는다. */
export function xProfileHandlesOfUrls(
    urls: readonly string[],
    max: number
): string[] {
    const seen = new Set<string>();
    return urls
        .flatMap(url => {
            const handle = xProfileHandleOfUrl(url);
            if (handle === null || seen.has(handle.toLowerCase())) return [];
            seen.add(handle.toLowerCase());
            return [handle];
        })
        .slice(0, max);
}

/**
 * HTML 안의 X 링크. `//` 바로 뒤에 X 호스트가 와야 한다(`netflix.com/…`의 `x.com`은 아니다). JSON-LD처럼 슬래시를
 * 이스케이프한 표기(`https:\/\/x.com\/handle`)도 받는다.
 */
const X_LINK_IN_HTML = new RegExp(
    `\\\\?/\\\\?/(?:www\\.|mobile\\.)?(?:x|twitter)\\.com\\\\?/(?:#!\\\\?/)?@?(${X_HANDLE_CHARS})(?![A-Za-z0-9_])`,
    'gi'
);
/** HTML 주석. 닫히지 않은 주석은 입력 끝까지다(브라우저가 그렇게 읽는다) — 그 뒤의 링크는 화면에 없다. */
const HTML_COMMENT = /<!--[\s\S]*?(?:-->|$)/g;

/**
 * 페이지가 링크를 건 X 핸들(소문자, 한 번씩). HTML 주석 안의 링크는 세지 않는다 — 주석 처리된 링크는 사이트가 내린
 * 링크다. 글 주소(`x.com/handle/status/…`)도 그 핸들로 센다: 회사 페이지가 자기 글을 건 것이다. 어느 핸들이 그 회사의
 * 계정인지는 이 목록만으로 정하지 않는다(호출부가 X의 프로필 정보와 함께 본다).
 */
export function xProfileHandlesInHtml(html: string): string[] {
    const handles = [
        ...html.replace(HTML_COMMENT, '').matchAll(X_LINK_IN_HTML),
    ].flatMap(match => {
        const handle = match[1]?.toLowerCase();
        return handle !== undefined && !RESERVED_PATHS.has(handle)
            ? [handle]
            : [];
    });
    return [...new Set(handles)];
}
