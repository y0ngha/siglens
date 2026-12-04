/**
 * 공지의 외부 링크(`linkUrl`·`linkLabel`)를 렌더 가능한 형태로 정리하는 순수 헬퍼.
 */
import { toSafeHttpUrl } from '@/shared/lib/safeUrl';

/**
 * 렌더할 공지 링크 — `href`는 http(s) 또는 같은 사이트 경로(`/market`), `label`은 비어 있지 않은 문구다.
 * `external`이면 새 탭으로, 같은 사이트 경로면 지금 탭에서 연다.
 */
export interface NoticeLink {
    href: string;
    label: string;
    external: boolean;
}

/** `/`로 시작하는 같은 사이트 경로. `//host`(프로토콜 상대 URL)와 `/\host`는 외부라 받지 않는다. */
const SAME_SITE_PATH = /^\/(?![/\\])/;

const DEL_CODE = 0x7f;
const LAST_C0_CODE = 0x1f;

/**
 * 제어 문자(C0·DEL)나 공백이 어디든 있는가. 브라우저는 URL에서 탭·줄바꿈을 지우므로 `/\t/evil.example`이
 * `//evil.example`(다른 호스트)로 풀린다. 그래서 경로 판정 **전에** 거른다.
 */
function hasControlOrSpace(value: string): boolean {
    return [...value].some(char => {
        const code = char.charCodeAt(0);
        return code <= LAST_C0_CODE || code === DEL_CODE || /\s/.test(char);
    });
}

/** 판정용 기준 출처. 실제 호스트와 무관하게 "경로가 같은 출처로 풀리는가"만 본다. */
const PROBE_ORIGIN = 'https://same-site.invalid';

/** 같은 출처로 풀리는 경로만 통과시킨다(정규식과 URL 파서 두 번 확인). */
function isSameSitePath(path: string): boolean {
    if (hasControlOrSpace(path) || !SAME_SITE_PATH.test(path)) return false;
    try {
        return new URL(path, PROBE_ORIGIN).origin === PROBE_ORIGIN;
    } catch {
        return false;
    }
}

/**
 * http(s)가 아닌 URL(`javascript:` 등)이면 링크를 아예 그리지 않는다(`null`).
 *
 * 라벨이 없거나 공백뿐이면 URL을 라벨로 쓴다 — 빈 문자열을 그대로 쓰면 이름 없는 빈
 * 버튼이 되어 보이지도, 스크린 리더로 읽히지도 않는다. 운영자가 SQL로 넣는 컬럼이라
 * `NULL` 대신 `''`가 들어올 수 있다.
 */
export function resolveNoticeLink(
    linkUrl: string | null,
    linkLabel: string | null
): NoticeLink | null {
    const trimmedLabel = linkLabel?.trim() ?? '';
    // 앞뒤 공백만 걷는다 — 안쪽 공백·제어 문자는 `isSameSitePath`가 거른다.
    const path = linkUrl?.trim() ?? '';
    // 운영자는 사이트 안 경로(`/market`)를 넣기도 한다.
    if (isSameSitePath(path)) {
        return {
            href: path,
            label: trimmedLabel === '' ? path : trimmedLabel,
            external: false,
        };
    }
    const href = toSafeHttpUrl(linkUrl);
    if (href === null) return null;
    return {
        href,
        label: trimmedLabel === '' ? href : trimmedLabel,
        external: true,
    };
}
