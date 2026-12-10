vi.mock('server-only', () => ({}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    fetchFundingRates,
    mapBinanceFunding,
    mapOkxFunding,
} from '../fundingRates';
import binanceBtc from './fixtures/binancePremiumIndexBtc.json';
import okxBtc from './fixtures/okxFundingRateBtc.json';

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

describe('mapBinanceFunding (premiumIndex 실응답)', () => {
    it('문자열 펀딩비를 숫자로 바꾼다', () => {
        expect(mapBinanceFunding('BTC', binanceBtc)).toEqual({
            asset: 'BTC',
            source: 'binance',
            symbol: 'BTCUSDT',
            rate: 0.000026,
            nextFundingTime: 1796918400000,
            asOf: 1796901389002,
        });
    });

    it('펀딩비가 없거나 객체가 아니면 null이다', () => {
        expect(
            mapBinanceFunding('BTC', { ...binanceBtc, lastFundingRate: '' })
        ).toBeNull();
        expect(mapBinanceFunding('BTC', [])).toBeNull();
    });
});

describe('mapOkxFunding (public/funding-rate 실응답)', () => {
    it('data[0]의 문자열 값을 숫자로 바꾼다', () => {
        expect(mapOkxFunding('BTC', okxBtc)).toEqual({
            asset: 'BTC',
            source: 'okx',
            symbol: 'BTC-USDT-SWAP',
            rate: 0.0000109265041419,
            nextFundingTime: 1796947200000,
            asOf: 1796901364841,
        });
    });

    it('code가 0이 아니거나 data가 비면 null이다', () => {
        expect(mapOkxFunding('BTC', { ...okxBtc, code: '51001' })).toBeNull();
        expect(mapOkxFunding('BTC', { ...okxBtc, data: [] })).toBeNull();
    });
});

describe('fetchFundingRates', () => {
    it('Binance가 되면 OKX는 부르지 않는다', async () => {
        fetchSpy.mockResolvedValueOnce(jsonOk(binanceBtc));

        const result = await fetchFundingRates(['BTC']);

        expect(result.ok && result.data.rates.map(r => r.source)).toEqual([
            'binance',
        ]);
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(fetchSpy).toHaveBeenCalledWith(
            'https://fapi.binance.com/fapi/v1/premiumIndex?symbol=BTCUSDT',
            expect.anything()
        );
    });

    it('Binance가 막히면(451) OKX로 내려간다', async () => {
        fetchSpy.mockResolvedValueOnce(new Response('', { status: 451 }));
        fetchSpy.mockResolvedValueOnce(jsonOk(okxBtc));

        const result = await fetchFundingRates(['BTC']);

        expect(result.ok && result.data.rates).toEqual([
            expect.objectContaining({ source: 'okx', asset: 'BTC' }),
        ]);
        expect(fetchSpy).toHaveBeenCalledWith(
            'https://www.okx.com/api/v5/public/funding-rate?instId=BTC-USDT-SWAP',
            expect.anything()
        );
    });

    it('Binance가 200이어도 깨진 본문이면 OKX로 내려간다', async () => {
        fetchSpy.mockResolvedValueOnce(
            jsonOk({ code: -1121, msg: 'Invalid symbol.' })
        );
        fetchSpy.mockResolvedValueOnce(jsonOk(okxBtc));

        const result = await fetchFundingRates(['BTC']);

        expect(result.ok && result.data.rates[0]?.source).toBe('okx');
    });

    it('일부 자산만 받으면 성공이고 못 받은 자산을 missing에 남긴다', async () => {
        fetchSpy.mockImplementation(async (input: unknown) => {
            const url = String(input);
            if (url.includes('BTCUSDT') && url.includes('binance'))
                return jsonOk(binanceBtc);
            return new Response('', { status: 500 });
        });

        const result = await fetchFundingRates(['BTC', 'ETH']);

        expect(result.ok && result.data.missing).toEqual(['ETH']);
        expect(result.ok && result.data.rates.map(r => r.asset)).toEqual([
            'BTC',
        ]);
    });

    it('두 거래소 모두 실패하면 던지지 않고 http다', async () => {
        fetchSpy.mockImplementation(
            async () => new Response('', { status: 500 })
        );

        expect(await fetchFundingRates(['BTC'])).toEqual({
            ok: false,
            reason: 'http',
        });
    });

    it('자산 이름이 허용 형식이 아니면 요청 없이 parse다', async () => {
        expect(await fetchFundingRates(['BTC&x=1'])).toEqual({
            ok: false,
            reason: 'parse',
        });
        expect(await fetchFundingRates([])).toEqual({
            ok: false,
            reason: 'parse',
        });
        expect(fetchSpy).not.toHaveBeenCalled();
    });
});
