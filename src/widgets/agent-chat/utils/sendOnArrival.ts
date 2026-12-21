import { withoutQueryParams } from './withoutSsoParam';

/** 질문 진입 링크의 두 파라미터 — 질문(`q`)과 "도착하면 보내기" 표시(`ask=1`, `aiAskUrl`의 `sendOnArrival`). */
const ARRIVAL_PARAMS: ReadonlySet<string> = new Set(['q', 'ask']);

/**
 * `ask=1`이 붙은 진입 주소면 `q`와 `ask`를 지운 주소(`pathname + search + hash`), 아니면 `null`.
 *
 * 보냈든 입력창에 채우기만 했든 한 번 정한 뒤에는 둘 다 지운다. 남겨 두면 새로고침·공유·북마크가 같은
 * 질문을 다시 들고 오고, 이 화면을 다시 그리는 일이 "보낼지"를 다시 묻게 된다. `ask`가 없는 링크(`?q=`만)는
 * 지금처럼 주소를 건드리지 않는다. 다른 파라미터(광고 식별자 등)와 해시는 원문 그대로 남긴다.
 */
export function withoutArrivalAsk(href: string): string | null {
    const url = new URL(href, 'http://placeholder.invalid');
    if (url.searchParams.get('ask') !== '1') return null;
    return withoutQueryParams(href, ARRIVAL_PARAMS);
}

/** `referrer`의 출처가 `siteUrl`의 출처와 같은가. 비었거나 주소가 아닌 값은 아니다. */
export function isReferredFrom(referrer: string, siteUrl: string): boolean {
    try {
        return new URL(referrer).origin === new URL(siteUrl).origin;
    } catch {
        return false;
    }
}
