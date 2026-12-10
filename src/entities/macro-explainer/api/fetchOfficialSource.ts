import 'server-only';
import { isE2EFakeMode } from '@/shared/api/e2eEnv';
import { MS_PER_SECOND } from '@/shared/config/time';
import {
    BoundedBodyTooLargeError,
    readBoundedBody,
} from '@/shared/lib/readBoundedBody';
import { htmlToText } from '../lib/htmlToText';
import { resolveOfficialPublisher } from '../lib/officialPublishers';
import type { OfficialDocument } from '../model';

/** 문서 한 건을 받는 전체 시간 상한(리다이렉트 포함). */
export const OFFICIAL_FETCH_TIMEOUT_MS = 15 * MS_PER_SECOND;

/** 본문 상한. 공식 설명 페이지는 수백 KB 안쪽이고, 코어는 어차피 2만 자에서 자른다. */
export const OFFICIAL_FETCH_MAX_BYTES = 2 * 1024 * 1024;

/** 따라갈 리다이렉트 상한. 매 단계마다 허용 목록을 다시 확인한다. */
export const OFFICIAL_FETCH_MAX_REDIRECTS = 3;

/** 이보다 짧으면 본문이 아니라 메뉴·오류 페이지로 보고 버린다(문서에 근거할 문장이 없다). */
export const OFFICIAL_MIN_TEXT_LENGTH = 400;

/**
 * 공식 발행처에 보내는 이 기능 전용 User-Agent. 연락처(이메일)를 싣지 않는다. 설정으로 바꾸지 않는 상수다 —
 * SEC EDGAR용 `SEC_USER_AGENT`(연락처가 필수인 약속)를 다른 발행처 요청에 재사용하지 않기 위해 분리했다.
 */
export const SIGLENS_EXPLAINER_USER_AGENT =
    'SiglensBot/1.0 (+https://siglens.io)';

const ACCEPTED_TYPES = ['text/html', 'application/xhtml+xml', 'text/plain'];

const REDIRECT_STATUSES: readonly number[] = [301, 302, 303, 307, 308];

export type OfficialFetchFailure =
    | 'not_official'
    | 'blocked'
    | 'http'
    | 'timeout'
    | 'too_large'
    | 'unsupported_type'
    | 'too_many_redirects'
    | 'empty';

export type OfficialFetchResult =
    | { readonly ok: true; readonly document: OfficialDocument }
    | { readonly ok: false; readonly reason: OfficialFetchFailure };

export interface OfficialFetchDeps {
    /** 테스트가 가짜 응답을 넣는다. 기본은 전역 `fetch`. */
    readonly fetchImpl?: typeof fetch;
}

function failure(reason: OfficialFetchFailure): OfficialFetchResult {
    return { ok: false, reason };
}

function isTimeout(error: unknown): boolean {
    return (
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
    );
}

/** `Content-Type`의 charset, 없으면 HTML 앞부분의 `<meta charset>`·`http-equiv` 선언. 모르면 utf-8. */
function detectCharset(contentType: string | null, bytes: Uint8Array): string {
    const fromHeader = /charset\s*=\s*["']?([\w-]+)/i.exec(contentType ?? '');
    if (fromHeader?.[1] !== undefined) return fromHeader[1];
    const head = new TextDecoder('latin1').decode(bytes.subarray(0, 2048));
    return /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1] ?? 'utf-8';
}

/** 선언된 charset으로 디코드한다. 런타임이 모르는 이름이면 utf-8로 읽는다. */
function decodeBody(contentType: string | null, bytes: Uint8Array): string {
    try {
        return new TextDecoder(detectCharset(contentType, bytes)).decode(bytes);
    } catch {
        return new TextDecoder('utf-8').decode(bytes);
    }
}

function isAcceptedType(contentType: string | null): boolean {
    const base = (contentType ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
    return ACCEPTED_TYPES.includes(base);
}

type HopResult =
    | { readonly kind: 'redirect'; readonly next: string }
    | { readonly kind: 'failure'; readonly reason: OfficialFetchFailure }
    | {
          readonly kind: 'page';
          readonly contentType: string | null;
          readonly bytes: Uint8Array;
      };

async function discardBody(response: Response): Promise<void> {
    await response.body?.cancel().catch(() => undefined);
}

/** 한 홉: 요청을 보내고 리다이렉트·실패·본문 중 하나로 정리한다. 매 홉이 앞 응답에 이어지므로 호출부가 순차로 부른다. */
async function fetchHop(
    url: string,
    doFetch: typeof fetch,
    signal: AbortSignal
): Promise<HopResult> {
    const response = await doFetch(url, {
        cache: 'no-store',
        redirect: 'manual',
        headers: {
            accept: 'text/html,application/xhtml+xml,text/plain',
            'user-agent': SIGLENS_EXPLAINER_USER_AGENT,
        },
        signal,
    });
    if (REDIRECT_STATUSES.includes(response.status)) {
        const location = response.headers.get('location');
        await discardBody(response);
        if (location === null) return { kind: 'failure', reason: 'http' };
        try {
            return {
                kind: 'redirect',
                next: new URL(location, url).toString(),
            };
        } catch {
            return { kind: 'failure', reason: 'http' };
        }
    }
    if (!response.ok) {
        await discardBody(response);
        return { kind: 'failure', reason: 'http' };
    }
    const contentType = response.headers.get('content-type');
    if (!isAcceptedType(contentType)) {
        await discardBody(response);
        return { kind: 'failure', reason: 'unsupported_type' };
    }
    const bytes = await readBoundedBody(response, OFFICIAL_FETCH_MAX_BYTES);
    return { kind: 'page', contentType, bytes };
}

/**
 * 공식 발행처 허용 목록(`OFFICIAL_PUBLISHERS`)의 문서 한 건을 받아 평문으로 돌려준다. 서버 전용.
 *
 * 허용 목록 밖 주소는 요청을 보내지 않는다. 리다이렉트는 직접 따라가며 매 단계의 주소를 같은 목록으로 다시 확인한다
 * (공식 사이트가 다른 호스트로 보내도 목록 밖이면 멈춘다). 시간 상한은 리다이렉트를 합쳐 한 번,
 * 본문은 스트림으로 읽으며 상한을 넘으면 끊는다. 던지지 않고 사유를 돌려준다 — 호출부가 근거가 모자란 주제를
 * 건너뛴다. E2E 가짜 모드는 외부에 나가지 않는다.
 */
export async function fetchOfficialSource(
    rawUrl: string,
    deps: OfficialFetchDeps = {}
): Promise<OfficialFetchResult> {
    if (isE2EFakeMode()) return failure('blocked');
    const doFetch = deps.fetchImpl ?? fetch;
    const signal = AbortSignal.timeout(OFFICIAL_FETCH_TIMEOUT_MS);
    let current = rawUrl;
    try {
        for (let hop = 0; hop <= OFFICIAL_FETCH_MAX_REDIRECTS; hop += 1) {
            const publisher = resolveOfficialPublisher(current);
            if (publisher === null) return failure('not_official');
            // 홉은 서로 이어져 있다(앞 응답의 `Location`이 다음 요청) — 병렬로 만들 수 없다.
            // react-doctor-disable-next-line react-doctor/async-await-in-loop
            const result = await fetchHop(current, doFetch, signal);
            if (result.kind === 'redirect') {
                current = result.next;
                continue;
            }
            if (result.kind === 'failure') return failure(result.reason);
            const extracted = htmlToText(
                decodeBody(result.contentType, result.bytes)
            );
            if (extracted.text.length < OFFICIAL_MIN_TEXT_LENGTH)
                return failure('empty');
            return {
                ok: true,
                document: {
                    url: current,
                    publisher: publisher.name,
                    title:
                        extracted.title === ''
                            ? publisher.name
                            : extracted.title,
                    text: extracted.text,
                },
            };
        }
        return failure('too_many_redirects');
    } catch (error) {
        if (error instanceof BoundedBodyTooLargeError)
            return failure('too_large');
        return failure(isTimeout(error) ? 'timeout' : 'http');
    }
}
