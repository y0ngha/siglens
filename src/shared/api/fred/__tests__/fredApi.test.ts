vi.mock('server-only', () => ({}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FRED_RETRY_BACKOFF_MS } from '@/shared/config/marketExpectations';
import { fetchFredApiSeries, parseFredApiJson } from '../fredApi';
import { T10YIE_API_JSON } from './fixtures/fredApi';

const KEY = 'abcdefghijklmnopqrstuvwxyz012345';

/** Deny-by-default fetch: any request not stubbed by the test fails it. */
const fetchSpy = vi.fn(
    async (input: unknown, _init?: RequestInit): Promise<Response> => {
        throw new Error(`unexpected fetch: ${String(input)}`);
    }
);

const jsonOk = (body: unknown): Response =>
    new Response(JSON.stringify(body), { status: 200 });

beforeEach(() => {
    fetchSpy.mockClear();
    vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('parseFredApiJson', () => {
    it('관측을 오래된 순으로 읽고 "."은 결측으로 둔 채 마지막 유효 값을 고른다', () => {
        const result = parseFredApiJson('T10YIE', T10YIE_API_JSON);
        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);

        expect(result.data.observations.at(-1)).toEqual({
            date: '2026-12-19',
            value: null,
        });
        expect(result.data.latest).toEqual({ date: '2026-12-18', value: 2.14 });
    });

    it('observations가 배열이 아니면 parse다(오류 본문)', () => {
        expect(
            parseFredApiJson('T10YIE', {
                error_code: 400,
                error_message: 'Bad Request.',
            })
        ).toEqual({ ok: false, reason: 'parse' });
    });

    it('행 하나라도 날짜나 값의 모양이 다르면 parse다', () => {
        expect(
            parseFredApiJson('T10YIE', {
                observations: [
                    { date: '2026-12-18', value: '2.14' },
                    { date: '2026/12/19', value: '2.15' },
                ],
            })
        ).toEqual({ ok: false, reason: 'parse' });
        expect(
            parseFredApiJson('T10YIE', {
                observations: [{ date: '2026-12-18', value: 2.14 }],
            })
        ).toEqual({ ok: false, reason: 'parse' });
    });

    it('값이 모두 결측이면 empty다', () => {
        expect(
            parseFredApiJson('T10YIE', {
                observations: [{ date: '2026-12-19', value: '.' }],
            })
        ).toEqual({ ok: false, reason: 'empty' });
    });
});

describe('fetchFredApiSeries', () => {
    it('시리즈·키·시작일을 쿼리로 실어 JSON으로 요청한다', async () => {
        fetchSpy.mockResolvedValueOnce(jsonOk(T10YIE_API_JSON));

        const result = await fetchFredApiSeries('T10YIE', '2026-12-15', KEY);

        expect(result.ok && result.data.latest.value).toBe(2.14);
        const [url, init] =
            fetchSpy.mock.calls.find(([input]) =>
                String(input).startsWith('https://api.stlouisfed.org/')
            ) ?? [];
        const requested = new URL(String(url));
        expect(requested.origin + requested.pathname).toBe(
            'https://api.stlouisfed.org/fred/series/observations'
        );
        expect(Object.fromEntries(requested.searchParams)).toEqual({
            series_id: 'T10YIE',
            api_key: KEY,
            file_type: 'json',
            observation_start: '2026-12-15',
        });
        expect(init).toEqual(
            expect.objectContaining({ redirect: 'error', cache: 'no-store' })
        );
    });

    it('403은 다시 부르지 않고 상태 코드를 실은 http다', async () => {
        fetchSpy.mockResolvedValueOnce(new Response('', { status: 403 }));

        expect(await fetchFredApiSeries('T10YIE', '2026-12-15', KEY)).toEqual({
            ok: false,
            reason: 'http',
            status: 403,
        });
        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('ID·날짜 형식이 틀리면 요청 없이 parse다', async () => {
        expect(
            await fetchFredApiSeries('T10YIE&x=1', '2026-12-15', KEY)
        ).toEqual({ ok: false, reason: 'parse' });
        expect(await fetchFredApiSeries('T10YIE', '20261215', KEY)).toEqual({
            ok: false,
            reason: 'parse',
        });
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    describe('429는 기다렸다가 한 번만 다시 부른다', () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });
        afterEach(() => {
            vi.useRealTimers();
        });

        it('429 다음 성공이면 두 번째 응답을 쓴다', async () => {
            fetchSpy.mockResolvedValueOnce(new Response('', { status: 429 }));
            fetchSpy.mockResolvedValueOnce(jsonOk(T10YIE_API_JSON));

            const pending = fetchFredApiSeries('T10YIE', '2026-12-15', KEY);
            await vi.advanceTimersByTimeAsync(FRED_RETRY_BACKOFF_MS);

            expect((await pending).ok).toBe(true);
            expect(fetchSpy).toHaveBeenCalledTimes(2);
        });
    });
});
