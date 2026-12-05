import 'server-only';
import { constants } from 'node:http2';
import { addWatchlistItem } from '@/entities/watchlist/server/addWatchlistItem';
import { localeFromRequestHeader } from '@/shared/lib/localeFromRequestHeader';
import { SITE_URL } from '@/shared/lib/seo';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store' } as const;

/** 관심종목 한 건 담기 본문 상한. 심볼과 표시명 두 필드뿐이라 넉넉하다. */
const MAX_BODY_BYTES = 2_048;

const SITE_HOST_FROM_CONFIG = new URL(SITE_URL).host;

/** URL 문자열의 호스트. 주소가 아니면 `null`. */
function hostOf(url: string): string | null {
    return URL.canParse(url) ? new URL(url).host : null;
}

/**
 * 같은 사이트의 화면이 보낸 요청인지 본다. 이 경로는 세션 쿠키로 회원을 식별하므로 다른 사이트가
 * 회원 몰래 담기를 보내지 못하게 막는다(Server Action은 Next가 같은 검사를 대신 해 준다).
 * 브라우저는 POST fetch에 `Origin`을 싣고, 최신 브라우저는 `Sec-Fetch-Site`도 싣는다.
 * `Origin`의 호스트는 요청의 `Host`나 설정된 사이트 주소(`SITE_URL`) 중 하나와 같아야 한다 — 프록시가
 * `Host`를 바꿔 넘기는 배포에서도 운영 출처는 통과한다. 세션 쿠키가 SameSite=Lax라 다른 사이트의 POST에는
 * 애초에 세션이 실리지 않고, 이 출처 검사가 두 번째 겹이다. `Sec-Fetch-Site`가 없는 오래된 브라우저는
 * `Origin` 검사만으로 판단한다.
 */
function isSameSiteRequest(request: Request): boolean {
    const fetchSite = request.headers.get('sec-fetch-site');
    if (fetchSite !== null && fetchSite !== 'same-origin') return false;
    const origin = request.headers.get('origin');
    const originHost = origin === null ? null : hostOf(origin);
    if (originHost === null) return false;
    return (
        originHost === request.headers.get('host') ||
        originHost === SITE_HOST_FROM_CONFIG
    );
}

const INVALID_BODY = Symbol('invalid_body');

/**
 * 본문을 바이트 수를 세며 읽어 JSON으로 푼다. `Content-Length`가 없거나(chunked) 거짓이어도 상한을 넘는 즉시
 * 끊는다. 상한을 넘거나, 읽지 못했거나, JSON이 아니면 `INVALID_BODY`.
 */
async function readJsonBody(
    request: Request
): Promise<unknown | typeof INVALID_BODY> {
    const reader = request.body?.getReader();
    if (reader === undefined) return INVALID_BODY;
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
        const step = await reader.read().catch(() => null);
        if (step === null) return INVALID_BODY;
        if (step.done) break;
        total += step.value.byteLength;
        if (total > MAX_BODY_BYTES) {
            await reader.cancel().catch(() => undefined);
            return INVALID_BODY;
        }
        chunks.push(step.value);
    }
    const decoder = new TextDecoder();
    const text =
        chunks.map(chunk => decoder.decode(chunk, { stream: true })).join('') +
        decoder.decode();
    try {
        return JSON.parse(text) as unknown;
    } catch {
        return INVALID_BODY;
    }
}

/**
 * 관심종목 한 건 담기. ☆ 담기를 Server Action 순번 대기에서 빼려고 둔 경로다 — 종목 화면은 열릴 때
 * 여러 Server Action을 보내고 Next는 그것을 한 줄로 보내므로, 담기가 그 뒤에 서 있는 동안 주소창 이동·탭
 * 닫기가 일어나면 담기가 아예 나가지 않는다. 클라이언트는 `keepalive` fetch로 보내 페이지를 떠나도
 * 요청이 끝까지 간다. 결과 모양은 `AddWatchlistResult`다.
 */
export async function POST(request: Request): Promise<Response> {
    if (!isSameSiteRequest(request)) {
        return Response.json(
            { error: 'forbidden' },
            { status: constants.HTTP_STATUS_FORBIDDEN, headers: NO_STORE }
        );
    }
    const declared = Number(request.headers.get('content-length') ?? '0');
    if (!Number.isFinite(declared) || declared > MAX_BODY_BYTES) {
        return Response.json(
            { error: 'too_large' },
            {
                status: constants.HTTP_STATUS_PAYLOAD_TOO_LARGE,
                headers: NO_STORE,
            }
        );
    }
    const input = await readJsonBody(request);
    if (input === INVALID_BODY) {
        return Response.json(
            { error: 'invalid_body' },
            { status: constants.HTTP_STATUS_BAD_REQUEST, headers: NO_STORE }
        );
    }
    // 형태 검증은 `addWatchlistItem`이 한다(`isRawWatchlistInput`). 잘못된 입력은 invalid_symbol 결과다.
    const result = await addWatchlistItem(
        input,
        localeFromRequestHeader(request)
    );
    return Response.json(result, { headers: NO_STORE });
}
