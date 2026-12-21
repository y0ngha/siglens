vi.mock('server-only', () => ({}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FRED_RETRY_BACKOFF_MS } from '@/shared/config/marketExpectations';
import { fetchFredCsvSeries, parseFredCsv } from '../fredCsv';
import { EFFR_CSV, T10Y2Y_CSV } from './fixtures/fredgraph';

/** Deny-by-default fetch: any request not stubbed by the test fails it. */
const fetchSpy = vi.fn(
    async (input: unknown, _init?: RequestInit): Promise<Response> => {
        throw new Error(`unexpected fetch: ${String(input)}`);
    }
);

beforeEach(() => {
    fetchSpy.mockClear();
    vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('parseFredCsv', () => {
    it('실응답을 오래된 순 관측과 마지막 유효 값으로 바꾼다', () => {
        const result = parseFredCsv('T10Y2Y', T10Y2Y_CSV);
        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);

        expect(result.data.id).toBe('T10Y2Y');
        expect(result.data.observations[0]).toEqual({
            date: '2026-11-20',
            value: 0.29,
        });
        expect(result.data.latest).toEqual({ date: '2026-12-09', value: 0.14 });
    });

    it('추수감사절(2026-11-26)의 빈 칸은 0이 아니라 결측(null)이다', () => {
        const result = parseFredCsv('T10Y2Y', T10Y2Y_CSV);
        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);

        const holiday = result.data.observations.find(
            o => o.date === '2026-11-26'
        );
        expect(holiday).toEqual({ date: '2026-11-26', value: null });
    });

    it('옛 표기 `.`도 결측이다', () => {
        const csv = 'observation_date,EFFR\n2026-12-01,3.88\n2026-12-02,.\n';
        const result = parseFredCsv('EFFR', csv);
        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);

        expect(result.data.observations[1]).toEqual({
            date: '2026-12-02',
            value: null,
        });
        expect(result.data.latest).toEqual({ date: '2026-12-01', value: 3.88 });
    });

    it('헤더가 다르면(다른 시리즈·HTML) parse다', () => {
        expect(parseFredCsv('EFFR', T10Y2Y_CSV)).toEqual({
            ok: false,
            reason: 'parse',
        });
        expect(parseFredCsv('EFFR', '<html>404</html>')).toEqual({
            ok: false,
            reason: 'parse',
        });
    });

    it('날짜 형식이 아닌 행이 있으면 parse다', () => {
        expect(
            parseFredCsv('EFFR', 'observation_date,EFFR\nDec 1,3.88')
        ).toEqual({ ok: false, reason: 'parse' });
    });

    it('값이 전부 결측이거나 행이 없으면 empty다', () => {
        expect(
            parseFredCsv('EFFR', 'observation_date,EFFR\n2026-12-01,.\n')
        ).toEqual({ ok: false, reason: 'empty' });
        expect(parseFredCsv('EFFR', 'observation_date,EFFR\n')).toEqual({
            ok: false,
            reason: 'empty',
        });
    });
});

describe('fetchFredCsvSeries', () => {
    it('시리즈 하나를 기준일 이후로 요청한다', async () => {
        fetchSpy.mockResolvedValueOnce(new Response(EFFR_CSV, { status: 200 }));

        const result = await fetchFredCsvSeries('EFFR', '2026-11-20');

        expect(result.ok && result.data.latest).toEqual({
            date: '2026-12-08',
            value: 3.89,
        });
        expect(fetchSpy).toHaveBeenCalledWith(
            'https://fred.stlouisfed.org/graph/fredgraph.csv?id=EFFR&cosd=2026-11-20',
            expect.objectContaining({ cache: 'no-store' })
        );
    });

    it('없는 시리즈(404 HTML)는 http다', async () => {
        fetchSpy.mockResolvedValueOnce(
            new Response('<html>Not Found</html>', { status: 404 })
        );

        expect(await fetchFredCsvSeries('BOGUS', '2026-11-20')).toEqual({
            ok: false,
            reason: 'http',
            status: 404,
        });
        // 404는 요청 제한이 아니라 다시 부르지 않는다.
        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    describe('429·5xx는 기다렸다가 한 번만 다시 부른다', () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });
        afterEach(() => {
            vi.useRealTimers();
        });

        it('429 다음 성공이면 두 번째 응답을 쓴다', async () => {
            fetchSpy.mockResolvedValueOnce(new Response('', { status: 429 }));
            fetchSpy.mockResolvedValueOnce(
                new Response(EFFR_CSV, { status: 200 })
            );

            const pending = fetchFredCsvSeries('EFFR', '2026-11-20');
            await vi.advanceTimersByTimeAsync(FRED_RETRY_BACKOFF_MS);

            expect((await pending).ok).toBe(true);
            expect(fetchSpy).toHaveBeenCalledTimes(2);
        });

        it('다시 불러도 429면 세 번째는 없이 상태 코드를 실은 http로 끝난다', async () => {
            fetchSpy.mockResolvedValue(new Response('', { status: 429 }));

            const pending = fetchFredCsvSeries('EFFR', '2026-11-20');
            await vi.advanceTimersByTimeAsync(FRED_RETRY_BACKOFF_MS * 3);

            expect(await pending).toEqual({
                ok: false,
                reason: 'http',
                status: 429,
            });
            expect(fetchSpy).toHaveBeenCalledTimes(2);
        });
    });

    it('ID·날짜 형식이 틀리면 요청 없이 parse다', async () => {
        expect(await fetchFredCsvSeries('EFFR,T10YIE', '2026-11-20')).toEqual({
            ok: false,
            reason: 'parse',
        });
        expect(await fetchFredCsvSeries('EFFR', '2026/11/20')).toEqual({
            ok: false,
            reason: 'parse',
        });
        expect(fetchSpy).not.toHaveBeenCalled();
    });
});
