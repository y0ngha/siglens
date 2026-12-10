vi.mock('server-only', () => ({}));

import {
    fetchOfficialSource,
    OFFICIAL_FETCH_MAX_BYTES,
    OFFICIAL_FETCH_MAX_REDIRECTS,
    SIGLENS_EXPLAINER_USER_AGENT,
} from '../api/fetchOfficialSource';
import { BLS_CPI_PAGE as PAGE } from './fixtures/blsCpiPage';
/** 본문이 최소 길이(400자)를 넘는 페이지. */
const LONG_PAGE = `<html><head><title>Long</title></head><body><main>${'<p>The official statistic is described here in plain words.</p>'.repeat(20)}</main></body></html>`;

function htmlResponse(body: string, init: ResponseInit = {}): Response {
    return new Response(body, {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
        ...init,
    });
}

/** 호출 기록을 남기는 가짜 fetch. 응답은 호출 순서대로 꺼낸다. */
function fakeFetch(responses: (Response | Error)[]) {
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    const fetchImpl = vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
            calls.push({ url: String(input), init });
            const next = responses.shift();
            if (next === undefined) throw new Error('unexpected extra fetch');
            if (next instanceof Error) throw next;
            return next;
        }
    ) as unknown as typeof fetch;
    return { fetchImpl, calls };
}

/** "한국"의 EUC-KR 바이트. */
const EUC_KR_HANGUK = [0xc7, 0xd1, 0xb1, 0xb9];

/** EUC-KR로 인코딩된 본문(한국 발행처가 이렇게 응답한다). 본문 문자 수는 최소 길이를 넘는다. */
function eucKrPage(metaCharset: boolean): Uint8Array {
    const encoder = new TextEncoder();
    const head = encoder.encode(
        `<html><head>${metaCharset ? '<meta charset="euc-kr">' : ''}<title>T</title></head><body><main><p>`
    );
    const body = Uint8Array.from(
        Array.from({ length: 300 }, () => EUC_KR_HANGUK).flat()
    );
    const tail = encoder.encode('</p></main></body></html>');
    return Uint8Array.from([...head, ...body, ...tail]);
}

describe('fetchOfficialSource', () => {
    it('Content-Type의 charset(euc-kr)대로 본문을 읽는다', async () => {
        const { fetchImpl } = fakeFetch([
            new Response(Buffer.from(eucKrPage(false)), {
                status: 200,
                headers: { 'content-type': 'text/html; charset=EUC-KR' },
            }),
        ]);

        const result = await fetchOfficialSource('https://www.bok.or.kr/a', {
            fetchImpl,
        });

        expect(result.ok).toBe(true);
        if (result.ok) expect(result.document.text).toContain('한국한국');
    });

    it('헤더에 charset이 없으면 <meta charset>을 따른다', async () => {
        const { fetchImpl } = fakeFetch([
            new Response(Buffer.from(eucKrPage(true)), {
                status: 200,
                headers: { 'content-type': 'text/html' },
            }),
        ]);

        const result = await fetchOfficialSource('https://www.bok.or.kr/a', {
            fetchImpl,
        });

        expect(result.ok).toBe(true);
        if (result.ok) expect(result.document.text).toContain('한국한국');
    });

    it('허용 발행처의 문서를 평문으로 읽고 발행처 이름·제목·주소를 돌려준다', async () => {
        const { fetchImpl, calls } = fakeFetch([htmlResponse(LONG_PAGE)]);

        const result = await fetchOfficialSource('https://www.bls.gov/cpi/', {
            fetchImpl,
        });

        expect(result).toEqual({
            ok: true,
            document: {
                url: 'https://www.bls.gov/cpi/',
                publisher: '미국 노동통계국',
                title: 'Long',
                text: expect.stringContaining('The official statistic'),
            },
        });
        expect(calls).toHaveLength(1);
        expect(calls[0]?.init?.redirect).toBe('manual');
    });

    it('이 기능 전용 User-Agent를 보낸다(연락처 이메일·SEC 약속을 싣지 않는다)', async () => {
        vi.stubEnv('SEC_USER_AGENT', 'Someone someone@example.com');
        const { fetchImpl, calls } = fakeFetch([htmlResponse(LONG_PAGE)]);

        await fetchOfficialSource('https://www.bls.gov/cpi/', { fetchImpl });

        const headers = calls[0]?.init?.headers as Record<string, string>;
        expect(headers['user-agent']).toBe(SIGLENS_EXPLAINER_USER_AGENT);
        expect(SIGLENS_EXPLAINER_USER_AGENT).toBe(
            'SiglensBot/1.0 (+https://siglens.io)'
        );
        expect(SIGLENS_EXPLAINER_USER_AGENT).not.toContain('@');
    });

    it('허용 목록 밖 주소는 요청을 보내지 않는다', async () => {
        const { fetchImpl } = fakeFetch([]);

        await expect(
            fetchOfficialSource('https://www.reuters.com/markets/', {
                fetchImpl,
            })
        ).resolves.toEqual({ ok: false, reason: 'not_official' });
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it('공식 사이트가 허용 목록 밖으로 보내면 그 주소로는 요청하지 않는다', async () => {
        const { fetchImpl, calls } = fakeFetch([
            new Response(null, {
                status: 302,
                headers: { location: 'https://evil.example.com/cpi' },
            }),
        ]);

        const result = await fetchOfficialSource('https://www.bls.gov/cpi/', {
            fetchImpl,
        });

        expect(result).toEqual({ ok: false, reason: 'not_official' });
        expect(calls.map(call => call.url)).toEqual([
            'https://www.bls.gov/cpi/',
        ]);
    });

    it('상대 경로 리다이렉트는 현재 주소 기준으로 따라가고 최종 주소를 돌려준다', async () => {
        const { fetchImpl, calls } = fakeFetch([
            new Response(null, {
                status: 301,
                headers: { location: '/cpi/overview.htm' },
            }),
            htmlResponse(LONG_PAGE),
        ]);

        const result = await fetchOfficialSource('https://www.bls.gov/cpi/', {
            fetchImpl,
        });

        expect(calls.map(call => call.url)).toEqual([
            'https://www.bls.gov/cpi/',
            'https://www.bls.gov/cpi/overview.htm',
        ]);
        expect(result.ok && result.document.url).toBe(
            'https://www.bls.gov/cpi/overview.htm'
        );
    });

    it('리다이렉트가 상한을 넘으면 멈춘다', async () => {
        const hops = Array.from(
            { length: OFFICIAL_FETCH_MAX_REDIRECTS + 1 },
            () =>
                new Response(null, {
                    status: 302,
                    headers: { location: 'https://www.bls.gov/loop' },
                })
        );
        const { fetchImpl } = fakeFetch(hops);

        await expect(
            fetchOfficialSource('https://www.bls.gov/cpi/', { fetchImpl })
        ).resolves.toEqual({ ok: false, reason: 'too_many_redirects' });
        expect(fetchImpl).toHaveBeenCalledTimes(
            OFFICIAL_FETCH_MAX_REDIRECTS + 1
        );
    });

    it('Location이 없는 리다이렉트는 http 실패다', async () => {
        const { fetchImpl } = fakeFetch([new Response(null, { status: 302 })]);

        await expect(
            fetchOfficialSource('https://www.bls.gov/cpi/', { fetchImpl })
        ).resolves.toEqual({ ok: false, reason: 'http' });
    });

    it('200이 아니면 http 실패다', async () => {
        const { fetchImpl } = fakeFetch([
            htmlResponse('nope', { status: 404 }),
        ]);

        await expect(
            fetchOfficialSource('https://www.bls.gov/cpi/', { fetchImpl })
        ).resolves.toEqual({ ok: false, reason: 'http' });
    });

    it('HTML·텍스트가 아닌 내용(PDF 등)은 읽지 않는다', async () => {
        const { fetchImpl } = fakeFetch([
            new Response('%PDF-1.7', {
                status: 200,
                headers: { 'content-type': 'application/pdf' },
            }),
        ]);

        await expect(
            fetchOfficialSource('https://www.bls.gov/cpi/x.pdf', { fetchImpl })
        ).resolves.toEqual({ ok: false, reason: 'unsupported_type' });
    });

    it('선언된 길이가 상한을 넘으면 too_large다', async () => {
        const { fetchImpl } = fakeFetch([
            htmlResponse('x', {
                headers: {
                    'content-type': 'text/html',
                    'content-length': String(OFFICIAL_FETCH_MAX_BYTES + 1),
                },
            }),
        ]);

        await expect(
            fetchOfficialSource('https://www.bls.gov/cpi/', { fetchImpl })
        ).resolves.toEqual({ ok: false, reason: 'too_large' });
    });

    it('선언 없이 상한을 넘게 흘러도 too_large다', async () => {
        const chunk = new Uint8Array(1024 * 1024).fill(97);
        const stream = new ReadableStream<Uint8Array>({
            pull(controller) {
                controller.enqueue(chunk);
            },
        });
        const { fetchImpl } = fakeFetch([
            new Response(stream, {
                status: 200,
                headers: { 'content-type': 'text/html' },
            }),
        ]);

        await expect(
            fetchOfficialSource('https://www.bls.gov/cpi/', { fetchImpl })
        ).resolves.toEqual({ ok: false, reason: 'too_large' });
    });

    it('본문이 너무 짧으면(메뉴·오류 페이지) empty다', async () => {
        const { fetchImpl } = fakeFetch([
            htmlResponse('<html><body><main>Not found</main></body></html>'),
        ]);

        await expect(
            fetchOfficialSource('https://www.bls.gov/cpi/', { fetchImpl })
        ).resolves.toEqual({ ok: false, reason: 'empty' });
    });

    it('시간 초과는 timeout, 그 밖의 던짐은 http로 돌려주고 던지지 않는다', async () => {
        const timeout = new DOMException(
            'The operation timed out',
            'TimeoutError'
        );

        await expect(
            fetchOfficialSource('https://www.bls.gov/cpi/', {
                fetchImpl: fakeFetch([timeout]).fetchImpl,
            })
        ).resolves.toEqual({ ok: false, reason: 'timeout' });
        await expect(
            fetchOfficialSource('https://www.bls.gov/cpi/', {
                fetchImpl: fakeFetch([new TypeError('fetch failed')]).fetchImpl,
            })
        ).resolves.toEqual({ ok: false, reason: 'http' });
    });

    it('제목이 비면 발행처 이름을 제목으로 쓴다', async () => {
        const { fetchImpl } = fakeFetch([
            htmlResponse(
                `<html><body><main>${'<p>The official statistic is described here in plain words.</p>'.repeat(20)}</main></body></html>`
            ),
        ]);

        const result = await fetchOfficialSource('https://www.bls.gov/cpi/', {
            fetchImpl,
        });

        expect(result.ok && result.document.title).toBe('미국 노동통계국');
    });

    it('실제 모양의 페이지(픽스처)는 본문만 남기고 메뉴·푸터·스크립트는 뺀다', async () => {
        const { fetchImpl } = fakeFetch([htmlResponse(PAGE)]);

        const result = await fetchOfficialSource('https://www.bls.gov/cpi/', {
            fetchImpl,
        });

        expect(result.ok && result.document.text).toContain(
            'average change over time in the prices paid'
        );
        expect(result.ok && result.document.text).not.toContain('Footer links');
    });
});
