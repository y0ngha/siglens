vi.mock('server-only', () => ({}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MS_PER_DAY } from '@/shared/config/time';
import { fetchDvol, mapDvol } from '../dvol';
import dvolBtc from './fixtures/dvolBtc.json';
import dvolInvalidCurrency from './fixtures/dvolInvalidCurrency.json';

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

describe('mapDvol (2026-12-10 실응답)', () => {
    it('행 [ts, open, high, low, close]을 오래된 순 캔들과 최신 값으로 바꾼다', () => {
        const result = mapDvol('BTC', dvolBtc);
        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);

        expect(result.data.currency).toBe('BTC');
        expect(result.data.candles).toHaveLength(6);
        expect(result.data.candles[0]).toEqual({
            timestamp: 1796882400000,
            open: 72.08,
            high: 72.13,
            low: 71.76,
            close: 71.76,
        });
        expect(result.data.latest).toEqual({
            timestamp: 1796900400000,
            open: 70.35,
            high: 70.46,
            low: 70.35,
            close: 70.45,
        });
    });

    it('응답 순서가 뒤섞여도 시각순으로 정렬한다', () => {
        const reversed = {
            ...dvolBtc,
            result: {
                ...dvolBtc.result,
                data: dvolBtc.result.data.toReversed(),
            },
        };
        const result = mapDvol('BTC', reversed);
        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);

        expect(result.data.latest.timestamp).toBe(1796900400000);
    });

    it('JSON-RPC 오류 본문(잘못된 통화)은 parse다', () => {
        expect(mapDvol('BTC', dvolInvalidCurrency)).toEqual({
            ok: false,
            reason: 'parse',
        });
    });

    it('데이터가 비면 empty, 행이 깨지면 parse다', () => {
        expect(mapDvol('ETH', { result: { data: [] } })).toEqual({
            ok: false,
            reason: 'empty',
        });
        expect(mapDvol('ETH', { result: { data: [[1, 2, 3]] } })).toEqual({
            ok: false,
            reason: 'parse',
        });
    });
});

describe('fetchDvol', () => {
    it('통화·7일 창·1시간 해상도로 요청한다', async () => {
        fetchSpy.mockResolvedValueOnce(
            new Response(JSON.stringify(dvolBtc), { status: 200 })
        );
        const nowMs = 1796901000000;

        const result = await fetchDvol('ETH', nowMs);

        expect(result.ok).toBe(true);
        expect(fetchSpy).toHaveBeenCalledWith(
            `https://www.deribit.com/api/v2/public/get_volatility_index_data?currency=ETH&start_timestamp=${nowMs - 7 * MS_PER_DAY}&end_timestamp=${nowMs}&resolution=3600`,
            expect.anything()
        );
    });

    it('HTTP 오류는 던지지 않고 http다', async () => {
        fetchSpy.mockResolvedValueOnce(new Response('', { status: 503 }));

        expect(await fetchDvol('BTC')).toEqual({
            ok: false,
            reason: 'http',
            status: 503,
        });
    });
});
