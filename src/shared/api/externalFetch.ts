import 'server-only';
import { isE2EFakeMode } from '@/shared/api/e2eEnv';
import {
    externalFail,
    externalOk,
    type ExternalFailureReason,
    type ExternalResult,
} from '@/shared/api/externalResult';
import {
    assertOnline,
    type OfflineBuildService,
} from '@/shared/api/offlineBuild';
import { MS_PER_SECOND } from '@/shared/config/time';
import {
    BoundedBodyTooLargeError,
    readBoundedBody,
} from '@/shared/lib/readBoundedBody';

/** 시도 1회 상한. 재시도는 하지 않는다 — 호출부가 다음 틱에 다시 부른다. */
export const EXTERNAL_REQUEST_TIMEOUT_MS = 8 * MS_PER_SECOND;

/** 본문 상한(SERVER.md#SA-7). Kalshi 한 시리즈(이벤트 13개, 시장 190개)가 실측 약 1MB다. */
export const EXTERNAL_MAX_BODY_BYTES = 8 * 1024 * 1024;

export interface ExternalRequest {
    readonly service: OfflineBuildService;
    readonly url: string;
    readonly accept: string;
}

/**
 * offline 빌드(`SIGLENS_OFFLINE_BUILD=1`)와 E2E 가짜 모드에서는 요청을 보내지 않는다.
 * E2E는 외부 공급자에 닿지 않아야 하므로(결정적 fake/stub 규칙, `e2eEnv.ts`) 어댑터는 `http` 실패를 돌려주고,
 * 호출부는 그 소스가 비어 있는 상태로 degrade한다.
 */
export function isExternalCallBlocked(request: ExternalRequest): boolean {
    if (isE2EFakeMode()) return true;
    try {
        assertOnline(request.service, new URL(request.url).host);
        return false;
    } catch {
        return true;
    }
}

function nameOf(value: unknown): string | null {
    return typeof value === 'object' &&
        value !== null &&
        'name' in value &&
        typeof value.name === 'string'
        ? value.name
        : null;
}

/** 시간 초과(`AbortSignal.timeout`)는 fetch 본체에서도 본문 읽기에서도 올 수 있고 `cause`에 실려 오기도 한다. */
export function classifyExternalError(error: unknown): ExternalFailureReason {
    if (error instanceof BoundedBodyTooLargeError) return 'parse';
    const cause =
        typeof error === 'object' && error !== null && 'cause' in error
            ? error.cause
            : null;
    const names = [nameOf(error), nameOf(cause)];
    return names.includes('TimeoutError') || names.includes('AbortError')
        ? 'timeout'
        : 'http';
}

export async function fetchExternalText(
    request: ExternalRequest
): Promise<ExternalResult<string>> {
    if (isExternalCallBlocked(request)) return externalFail('http');
    try {
        const res = await fetch(request.url, {
            cache: 'no-store',
            // 호스트는 고정이라 리다이렉트는 예상 밖이다 — 따라가지 않고 실패로 본다.
            redirect: 'error',
            headers: { accept: request.accept },
            signal: AbortSignal.timeout(EXTERNAL_REQUEST_TIMEOUT_MS),
        });
        if (!res.ok) {
            // 읽지 않은 본문이 keep-alive 소켓을 붙잡지 않게 놓는다.
            await res.body?.cancel().catch(() => undefined);
            return externalFail('http');
        }
        const bytes = await readBoundedBody(res, EXTERNAL_MAX_BODY_BYTES);
        return externalOk(new TextDecoder('utf-8').decode(bytes));
    } catch (error) {
        return externalFail(classifyExternalError(error));
    }
}

/** 본문이 JSON이 아니면 `parse`. 모양 검증은 호출부(어댑터)가 한다. */
export async function fetchExternalJson(
    request: Omit<ExternalRequest, 'accept'>
): Promise<ExternalResult<unknown>> {
    const text = await fetchExternalText({
        ...request,
        accept: 'application/json',
    });
    if (!text.ok) return text;
    try {
        return externalOk(JSON.parse(text.data) as unknown);
    } catch {
        return externalFail('parse');
    }
}
