vi.mock('server-only', () => ({}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    classifyExternalError,
    EXTERNAL_MAX_BODY_BYTES,
    EXTERNAL_REQUEST_TIMEOUT_MS,
    fetchExternalJson,
    fetchExternalText,
    isExternalCallBlocked,
} from '../externalFetch';
import {
    __resetOfflineBuildWarningsForTests,
    OFFLINE_BUILD_SERVICE,
} from '../offlineBuild';

/** Deny-by-default fetch: any request not stubbed by the test fails it. */
const fetchSpy = vi.fn(
    async (input: unknown, _init?: RequestInit): Promise<Response> => {
        throw new Error(`unexpected fetch: ${String(input)}`);
    }
);

const REQUEST = {
    service: OFFLINE_BUILD_SERVICE.KALSHI,
    url: 'https://example.test/api?x=1',
} as const;

beforeEach(() => {
    fetchSpy.mockClear();
    vi.stubGlobal('fetch', fetchSpy);
    __resetOfflineBuildWarningsForTests();
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('fetchExternalText', () => {
    it('본문을 캐시 없이, 8초 시간 제한과 accept 헤더를 걸어 읽는다', async () => {
        const timeout = vi.spyOn(AbortSignal, 'timeout');
        fetchSpy.mockResolvedValueOnce(new Response('a,b', { status: 200 }));

        const result = await fetchExternalText({
            ...REQUEST,
            accept: 'text/csv',
        });

        expect(result).toEqual({ ok: true, data: 'a,b' });
        expect(fetchSpy).toHaveBeenCalledWith(
            REQUEST.url,
            expect.objectContaining({
                cache: 'no-store',
                headers: { accept: 'text/csv' },
                signal: expect.any(AbortSignal),
            })
        );
        expect(timeout).toHaveBeenCalledWith(EXTERNAL_REQUEST_TIMEOUT_MS);
        expect(EXTERNAL_REQUEST_TIMEOUT_MS).toBe(8_000);
    });

    it('2xx가 아니면 상태 코드를 실은 http이고 본문을 놓는다', async () => {
        const cancel = vi.fn(async () => undefined);
        const res = new Response('nope', { status: 503 });
        Object.defineProperty(res, 'body', { value: { cancel } });
        fetchSpy.mockResolvedValueOnce(res);

        expect(await fetchExternalText({ ...REQUEST, accept: '*/*' })).toEqual({
            ok: false,
            reason: 'http',
            status: 503,
        });
        expect(cancel).toHaveBeenCalledTimes(1);
    });

    it('리다이렉트를 따라가지 않고(redirect: error) 거부되면 http다', async () => {
        fetchSpy.mockRejectedValueOnce(
            new TypeError('redirect mode is set to error')
        );

        expect(await fetchExternalText({ ...REQUEST, accept: '*/*' })).toEqual({
            ok: false,
            reason: 'http',
        });
        expect(fetchSpy).toHaveBeenCalledWith(
            REQUEST.url,
            expect.objectContaining({ redirect: 'error' })
        );
    });

    it('네트워크 오류는 던지지 않고 http다', async () => {
        fetchSpy.mockRejectedValueOnce(new TypeError('fetch failed'));

        expect(await fetchExternalText({ ...REQUEST, accept: '*/*' })).toEqual({
            ok: false,
            reason: 'http',
        });
    });

    it('시간 제한 초과(TimeoutError)는 timeout이다', async () => {
        fetchSpy.mockRejectedValueOnce(
            new DOMException(
                'The operation was aborted due to timeout',
                'TimeoutError'
            )
        );

        expect(await fetchExternalText({ ...REQUEST, accept: '*/*' })).toEqual({
            ok: false,
            reason: 'timeout',
        });
    });

    it('본문이 상한을 넘으면 parse다', async () => {
        fetchSpy.mockResolvedValueOnce(
            new Response('x', {
                status: 200,
                headers: {
                    'content-length': String(EXTERNAL_MAX_BODY_BYTES + 1),
                },
            })
        );

        expect(await fetchExternalText({ ...REQUEST, accept: '*/*' })).toEqual({
            ok: false,
            reason: 'parse',
        });
    });
});

describe('fetchExternalJson', () => {
    it('JSON 본문을 json accept로 읽는다', async () => {
        fetchSpy.mockResolvedValueOnce(
            new Response('{"a":1}', { status: 200 })
        );

        expect(await fetchExternalJson(REQUEST)).toEqual({
            ok: true,
            data: { a: 1 },
        });
        expect(fetchSpy).toHaveBeenCalledWith(
            REQUEST.url,
            expect.objectContaining({ headers: { accept: 'application/json' } })
        );
    });

    it('JSON이 아니면(점검 HTML) parse다', async () => {
        fetchSpy.mockResolvedValueOnce(
            new Response('<html>maintenance</html>', { status: 200 })
        );

        expect(await fetchExternalJson(REQUEST)).toEqual({
            ok: false,
            reason: 'parse',
        });
    });

    it('http 실패는 사유를 그대로 올린다', async () => {
        fetchSpy.mockResolvedValueOnce(new Response('', { status: 429 }));

        expect(await fetchExternalJson(REQUEST)).toEqual({
            ok: false,
            reason: 'http',
            status: 429,
        });
        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it.each([499, 500, 502])(
        'retryOnceAfterMs: 상태 %i은 다시 부른다는 경계를 지킨다',
        async status => {
            fetchSpy.mockResolvedValueOnce(new Response('', { status }));
            if (status !== 499) {
                fetchSpy.mockResolvedValueOnce(
                    new Response('{"a":1}', { status: 200 })
                );
            }

            const result = await fetchExternalJson({
                ...REQUEST,
                retryOnceAfterMs: 1,
            });

            expect(fetchSpy).toHaveBeenCalledTimes(status === 499 ? 1 : 2);
            expect(result.ok).toBe(status !== 499);
        }
    );

    it('정확히 500이어도 한 번 다시 부르고 두 번째 응답을 쓴다', async () => {
        fetchSpy.mockResolvedValueOnce(new Response('', { status: 500 }));
        fetchSpy.mockResolvedValueOnce(
            new Response('{"a":2}', { status: 200 })
        );

        expect(
            await fetchExternalJson({ ...REQUEST, retryOnceAfterMs: 1 })
        ).toEqual({ ok: true, data: { a: 2 } });
        expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    it('다시 부르기 전에 실패 응답의 본문을 놓아 준다', async () => {
        const cancel = vi.fn(async () => undefined);
        const failed = new Response('', { status: 503 });
        vi.spyOn(
            failed.body ?? new ReadableStream(),
            'cancel'
        ).mockImplementation(cancel);
        fetchSpy.mockResolvedValueOnce(failed);
        fetchSpy.mockResolvedValueOnce(
            new Response('{"a":1}', { status: 200 })
        );

        await fetchExternalJson({ ...REQUEST, retryOnceAfterMs: 1 });

        expect(cancel).toHaveBeenCalledTimes(1);
    });

    it('retryOnceAfterMs를 주면 429에서 한 번만 다시 부르고 4xx는 다시 부르지 않는다', async () => {
        fetchSpy.mockResolvedValueOnce(new Response('', { status: 429 }));
        fetchSpy.mockResolvedValueOnce(
            new Response('{"a":1}', { status: 200 })
        );

        expect(
            await fetchExternalJson({ ...REQUEST, retryOnceAfterMs: 1 })
        ).toEqual({ ok: true, data: { a: 1 } });
        expect(fetchSpy).toHaveBeenCalledTimes(2);

        fetchSpy.mockClear();
        fetchSpy.mockResolvedValueOnce(new Response('', { status: 404 }));
        expect(
            await fetchExternalJson({ ...REQUEST, retryOnceAfterMs: 1 })
        ).toEqual({ ok: false, reason: 'http', status: 404 });
        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
});

describe('외부 호출 게이트', () => {
    it('offline 빌드면 요청 없이 http다', async () => {
        vi.stubEnv('SIGLENS_OFFLINE_BUILD', '1');
        vi.spyOn(console, 'warn').mockImplementation(() => {});

        expect(await fetchExternalJson(REQUEST)).toEqual({
            ok: false,
            reason: 'http',
        });
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('E2E 가짜 모드면 요청 없이 http다', async () => {
        vi.stubEnv('E2E_TEST', '1');

        expect(await fetchExternalJson(REQUEST)).toEqual({
            ok: false,
            reason: 'http',
        });
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('E2E라도 AGENT_REAL_PROVIDER=1이면 실제로 부른다', async () => {
        vi.stubEnv('E2E_TEST', '1');
        vi.stubEnv('AGENT_REAL_PROVIDER', '1');
        fetchSpy.mockResolvedValueOnce(new Response('{}', { status: 200 }));

        expect((await fetchExternalJson(REQUEST)).ok).toBe(true);
    });

    it('차단 경고에는 서비스 이름만 싣고 URL은 싣지 않는다', () => {
        vi.stubEnv('SIGLENS_OFFLINE_BUILD', '1');
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        expect(isExternalCallBlocked({ ...REQUEST, accept: '*/*' })).toBe(true);
        expect(warn).toHaveBeenCalledWith(
            '[offline-build] blocking Kalshi request'
        );
        expect(JSON.stringify(warn.mock.calls)).not.toContain('x=1');
    });

    it('게이트가 열려 있으면 막지 않는다', () => {
        expect(isExternalCallBlocked({ ...REQUEST, accept: '*/*' })).toBe(
            false
        );
    });
});

describe('classifyExternalError', () => {
    it('cause에 실린 TimeoutError도 timeout이다', () => {
        const error = new TypeError('terminated', {
            cause: new DOMException('t', 'TimeoutError'),
        });

        expect(classifyExternalError(error)).toBe('timeout');
    });

    it('AbortError는 timeout, 그 밖은 http다', () => {
        expect(classifyExternalError(new DOMException('a', 'AbortError'))).toBe(
            'timeout'
        );
        expect(classifyExternalError(new Error('boom'))).toBe('http');
        expect(classifyExternalError('string')).toBe('http');
    });
});
