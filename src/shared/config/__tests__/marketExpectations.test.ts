vi.mock('server-only', () => ({}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchTff, fetchDisaggregated } from '@/shared/api/cftc/cftcClient';
import { fetchFredCsvSeries } from '@/shared/api/fred/fredCsv';
import { fetchSeriesEvents } from '@/shared/api/kalshi/kalshiClient';
import { fetchEventsByTag } from '@/shared/api/polymarket/gammaClient';
import {
    CFTC_DISAGGREGATED_CONTRACTS,
    CFTC_TFF_CONTRACTS,
    CRYPTO_DERIVS_DISPLAY_SOURCES,
    CRYPTO_DERIVS_ENABLED,
    CRYPTO_DERIVS_PUBLIC_DISPLAY,
    EXPECTATIONS_DISPLAY_SOURCES,
    EXPECTATION_SOURCES,
    FRED_SERIES,
    KALSHI_SERIES,
    POLYMARKET_TAGS,
} from '../marketExpectations';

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

const tickers = KALSHI_SERIES.map(series => series.ticker);

describe('KALSHI_SERIES', () => {
    it('요청한 시리즈와 확인한 가격 범위 시리즈를 포함한다', () => {
        expect(tickers).toEqual(
            expect.arrayContaining([
                'KXFEDDECISION',
                'KXCPI',
                'KXCPIYOY',
                'KXPAYROLLS',
                'KXGDP',
                'KXU3',
                'KXINXWD',
                'KXINXME',
                'KXNASDAQ100M',
                'KXUST10AM',
                'KXGOLD',
                'KXBTCY',
            ])
        );
    });

    it('티커와 subject 접두사는 중복이 없다', () => {
        expect(new Set(tickers).size).toBe(tickers.length);
        const prefixes = KALSHI_SERIES.map(series => series.subjectPrefix);
        expect(new Set(prefixes).size).toBe(prefixes.length);
    });

    it('모든 티커를 어댑터가 받아들인다(요청 형식 검증에 걸리지 않는다)', async () => {
        fetchSpy.mockImplementation(
            async () => new Response('{"events":[]}', { status: 200 })
        );

        const results = await Promise.all(tickers.map(fetchSeriesEvents));

        expect(results.map(result => !result.ok && result.reason)).toEqual(
            tickers.map(() => 'empty')
        );
        expect(fetchSpy).toHaveBeenCalledTimes(tickers.length);
    });
});

describe('다른 출처 설정', () => {
    it('FRED 시리즈 ID는 요청 형식을 통과하고 중복이 없다', async () => {
        fetchSpy.mockImplementation(
            async () => new Response('', { status: 404 })
        );
        const ids = FRED_SERIES.map(series => series.id);

        const results = await Promise.all(
            ids.map(id => fetchFredCsvSeries(id, '2026-11-20'))
        );

        expect(new Set(ids).size).toBe(ids.length);
        expect(ids).toEqual([
            'EFFR',
            'DFEDTARU',
            'DFEDTARL',
            'T10YIE',
            'T5YIFR',
            'T10Y2Y',
            'T10Y3M',
        ]);
        expect(results.map(result => !result.ok && result.reason)).toEqual(
            ids.map(() => 'http')
        );
    });

    it('CFTC 코드는 요청 형식을 통과하고 요청한 계약을 모두 담는다', async () => {
        fetchSpy.mockImplementation(
            async () => new Response('[]', { status: 200 })
        );

        const tff = await fetchTff(
            CFTC_TFF_CONTRACTS.map(c => c.code),
            '2026-11-10'
        );
        const disaggregated = await fetchDisaggregated(
            CFTC_DISAGGREGATED_CONTRACTS.map(c => c.code),
            '2026-11-10'
        );

        expect(CFTC_TFF_CONTRACTS.map(c => c.code)).toEqual([
            '13874A',
            '209742',
            '043602',
            '098662',
        ]);
        expect(CFTC_DISAGGREGATED_CONTRACTS.map(c => c.code)).toEqual([
            '088691',
            '067651',
        ]);
        expect(tff).toEqual({ ok: false, reason: 'empty' });
        expect(disaggregated).toEqual({ ok: false, reason: 'empty' });
    });

    it('Polymarket 태그는 요청 형식을 통과한다', async () => {
        fetchSpy.mockImplementation(
            async () => new Response('[]', { status: 200 })
        );

        const results = await Promise.all(
            POLYMARKET_TAGS.map(({ tag }) => fetchEventsByTag(tag))
        );

        expect(results.map(result => !result.ok && result.reason)).toEqual(
            POLYMARKET_TAGS.map(() => 'empty')
        );
    });
});

describe('표시 출처', () => {
    it('기본 표시 출처는 zq, fred, cftc, kalshi, polymarket 순이다', () => {
        expect(EXPECTATIONS_DISPLAY_SOURCES).toEqual([
            'zq',
            'fred',
            'cftc',
            'kalshi',
            'polymarket',
        ]);
        EXPECTATIONS_DISPLAY_SOURCES.forEach(source =>
            expect(EXPECTATION_SOURCES).toContain(source)
        );
    });
});

describe('코인 파생 게이트', () => {
    it('약관상 상업 사이트가 게시할 수 없어 꺼져 있고, 공개 표시가 이 게이트를 따른다', () => {
        expect(CRYPTO_DERIVS_ENABLED).toBe(false);
        expect(CRYPTO_DERIVS_PUBLIC_DISPLAY).toBe(CRYPTO_DERIVS_ENABLED);
    });
});

describe('코인 파생 공개 표시', () => {
    it('약관 검토가 끝나기 전에는 꺼져 있고 출처 목록은 수집 출처의 부분집합이다', () => {
        expect(CRYPTO_DERIVS_PUBLIC_DISPLAY).toBe(false);
        expect(CRYPTO_DERIVS_DISPLAY_SOURCES).toEqual([
            'deribit',
            'binance',
            'okx',
        ]);
        CRYPTO_DERIVS_DISPLAY_SOURCES.forEach(source =>
            expect(EXPECTATION_SOURCES).toContain(source)
        );
    });
});
