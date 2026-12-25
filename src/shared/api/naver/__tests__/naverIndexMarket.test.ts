vi.mock('server-only', () => ({}));

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    fetchNaverIndexClose,
    fetchNaverIndexInvestorFlow,
    fetchNaverKospi200Futures,
    type NaverIndexClose,
    parseNaverIndexInvestorFlow,
    parseNaverKospi200Futures,
} from '@/shared/api/naver/naverIndexMarket';

// 2026-12-11 장중에 `https://m.stock.naver.com/api/index/KOSPI/trend`와 `/FUT/basic`에서 받은 본문을 줄인 것이다.
const TREND_KOSPI = {
    bizdate: '20261211',
    personalValue: '+16,843',
    foreignValue: '-17,931',
    institutionalValue: '-4,418',
};

const FUT_BASIC = {
    stockEndType: 'futures',
    itemCode: 'FUT',
    stockName: '코스피 200 선물',
    closePrice: '773.80',
    compareToPreviousClosePrice: '-45.25',
    fluctuationsRatio: '-5.52',
    marketStatus: 'OPEN',
    localTradedAt: '2026-12-11T12:18:58+09:00',
};

// 2026-12-24 마감 뒤 `/KOSPI/basic`에서 받은 본문을 줄인 것이다.
const BASIC_KOSPI = {
    itemCode: 'KOSPI',
    closePrice: '5,246.43',
    compareToPreviousClosePrice: '22.99',
    fluctuationsRatio: '0.44',
    marketStatus: 'CLOSE',
    localTradedAt: '2026-12-24T20:15:00+09:00',
};

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('parseNaverIndexInvestorFlow', () => {
    it('억원 단위 부호 문자열을 숫자로 읽고 날짜를 ISO로 바꾼다', () => {
        expect(parseNaverIndexInvestorFlow('KOSPI', TREND_KOSPI)).toEqual({
            market: 'KOSPI',
            bizdate: '2026-12-11',
            foreignNet: -17_931,
            institutionNet: -4_418,
            individualNet: 16_843,
        });
    });

    it.each([
        ['본문이 객체가 아니다', []],
        [
            '날짜가 8자리 숫자가 아니다',
            { ...TREND_KOSPI, bizdate: '2026-12-11' },
        ],
        [
            '달력에 없는 날짜(13월 99일)다',
            { ...TREND_KOSPI, bizdate: '20261399' },
        ],
        [
            '달력에 없는 날짜(2월 30일)다',
            { ...TREND_KOSPI, bizdate: '20260230' },
        ],
        ['외국인 값을 못 읽는다', { ...TREND_KOSPI, foreignValue: 'N/A' }],
        ['기관 값이 없다', { ...TREND_KOSPI, institutionalValue: undefined }],
        ['개인 값이 숫자 타입이다', { ...TREND_KOSPI, personalValue: 16843 }],
    ])('%s: 일부만 싣지 않고 던진다', (_label, body) => {
        expect(() => parseNaverIndexInvestorFlow('KOSPI', body)).toThrow();
    });
});

describe('parseNaverIndexInvestorFlow: 던지는 이유', () => {
    it.each([
        ['배열', []],
        ['null', null],
    ])('본문이 %s이면 형태 오류로 던진다', (_label, body) => {
        expect(() => parseNaverIndexInvestorFlow('KOSPI', body)).toThrow(
            'naver index trend: bad body'
        );
    });

    it.each([
        ['숫자 타입이다', 20_261_211],
        ['8자리 뒤에 글자가 붙는다', '20261211x'],
        ['8자리 앞에 글자가 붙는다', 'x20261211'],
    ])('날짜가 %s: 필드 오류로 던진다', (_label, bizdate) => {
        expect(() =>
            parseNaverIndexInvestorFlow('KOSPI', { ...TREND_KOSPI, bizdate })
        ).toThrow('naver index trend: unreadable field');
    });
});

describe('parseNaverKospi200Futures', () => {
    it('현재가·등락률·체결 시각(UTC ISO)을 읽는다', () => {
        expect(parseNaverKospi200Futures(FUT_BASIC)).toEqual({
            price: 773.8,
            changePct: -5.52,
            tradedAt: '2026-12-11T03:18:58.000Z',
            marketStatus: 'OPEN',
        });
    });

    it('장 상태가 없으면 null이다', () => {
        expect(
            parseNaverKospi200Futures({ ...FUT_BASIC, marketStatus: undefined })
                .marketStatus
        ).toBeNull();
    });

    it.each([
        ['가격이 0이다', { ...FUT_BASIC, closePrice: '0.00' }],
        ['등락률을 못 읽는다', { ...FUT_BASIC, fluctuationsRatio: '' }],
        [
            '체결 시각을 못 읽는다',
            { ...FUT_BASIC, localTradedAt: 'not a date' },
        ],
        ['본문이 문자열이다', 'oops'],
    ])('%s: 던진다', (_label, body) => {
        expect(() => parseNaverKospi200Futures(body)).toThrow();
    });
});

describe('parseNaverKospi200Futures: 던지는 이유', () => {
    it.each([
        ['배열', []],
        ['null', null],
    ])('본문이 %s이면 형태 오류로 던진다', (_label, body) => {
        expect(() => parseNaverKospi200Futures(body)).toThrow(
            'naver futures: bad body'
        );
    });

    it('체결 시각이 숫자 타입이면 Date가 문자열로 바꿔 읽더라도 던진다', () => {
        expect(() =>
            parseNaverKospi200Futures({ ...FUT_BASIC, localTradedAt: 2026 })
        ).toThrow('naver futures: unreadable field');
    });

    it('가격이 읽히지 않으면(null) 던진다', () => {
        expect(() =>
            parseNaverKospi200Futures({ ...FUT_BASIC, closePrice: 'N/A' })
        ).toThrow('naver futures: unreadable field');
    });
});

describe('fetchNaverIndexInvestorFlow', () => {
    it('시장별 trend 주소를 부르고 파싱한다', async () => {
        const fetchSpy = vi
            .spyOn(globalThis, 'fetch')
            .mockResolvedValue(jsonResponse(TREND_KOSPI));

        const result = await fetchNaverIndexInvestorFlow('KOSDAQ');

        expect(result.market).toBe('KOSDAQ');
        expect(fetchSpy.mock.calls.map(call => String(call[0]))).toEqual([
            'https://m.stock.naver.com/api/index/KOSDAQ/trend',
        ]);
    });

    it('거래일을 주면 bizdate 질의로 그날 값을 요청한다', async () => {
        const fetchSpy = vi
            .spyOn(globalThis, 'fetch')
            .mockResolvedValue(jsonResponse(TREND_KOSPI));

        await fetchNaverIndexInvestorFlow('KOSPI', '2026-12-10');

        expect(fetchSpy.mock.calls.map(call => String(call[0]))).toEqual([
            'https://m.stock.naver.com/api/index/KOSPI/trend?bizdate=20261210',
        ]);
    });

    it('형식이 틀린 거래일은 요청 없이 던진다', async () => {
        const fetchSpy = vi
            .spyOn(globalThis, 'fetch')
            .mockResolvedValue(jsonResponse(TREND_KOSPI));

        await expect(
            fetchNaverIndexInvestorFlow('KOSPI', '20261210')
        ).rejects.toThrow('invalid bizdate');
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('HTTP 오류는 던진다', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({}, 503));

        await expect(fetchNaverIndexInvestorFlow('KOSPI')).rejects.toThrow(
            'HTTP 503'
        );
    });
});

describe('fetchNaverKospi200Futures', () => {
    it('FUT/basic을 부르고 파싱한다', async () => {
        const fetchSpy = vi
            .spyOn(globalThis, 'fetch')
            .mockResolvedValue(jsonResponse(FUT_BASIC));

        const result = await fetchNaverKospi200Futures();

        expect(result.price).toBe(773.8);
        expect(fetchSpy.mock.calls.map(call => String(call[0]))).toEqual([
            'https://m.stock.naver.com/api/index/FUT/basic',
        ]);
    });

    it('형태가 틀린 본문은 던진다', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([]));

        await expect(fetchNaverKospi200Futures()).rejects.toThrow();
    });
});

describe('fetchNaverIndexClose', () => {
    /** 네이버가 `body`를 주었을 때 읽은 값. */
    function readClose(body: unknown): Promise<NaverIndexClose> {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(body));
        return fetchNaverIndexClose('KOSPI');
    }

    it('쉼표가 든 지수와 등락률을 읽고 시각을 UTC ISO로 바꾼다', async () => {
        expect(await readClose(BASIC_KOSPI)).toEqual({
            market: 'KOSPI',
            price: 5246.43,
            changePct: 0.44,
            tradedAt: '2026-12-24T11:15:00.000Z',
        });
    });

    it('하락한 날의 등락률은 음수다', async () => {
        const close = await readClose({
            ...BASIC_KOSPI,
            closePrice: '737.23',
            fluctuationsRatio: '-0.45',
        });

        expect(close.changePct).toBe(-0.45);
    });

    it.each([
        ['본문이 배열이다', []],
        ['본문이 null이다', null],
    ])('%s: 형태 오류로 던진다', async (_label, body) => {
        await expect(readClose(body)).rejects.toThrow(
            'naver index close: bad body'
        );
    });

    it.each([
        ['가격이 없다', { ...BASIC_KOSPI, closePrice: undefined }],
        ['가격이 0이다', { ...BASIC_KOSPI, closePrice: '0.00' }],
        ['등락률을 못 읽는다', { ...BASIC_KOSPI, fluctuationsRatio: '-' }],
        ['시각이 없다', { ...BASIC_KOSPI, localTradedAt: undefined }],
        [
            '달력에 없는 시각이다',
            { ...BASIC_KOSPI, localTradedAt: '2026-13-24T20:15:00+09:00' },
        ],
    ])('%s: 필드 오류로 던진다', async (_label, body) => {
        await expect(readClose(body)).rejects.toThrow(
            'naver index close: unreadable field'
        );
    });

    it('시장별 basic 주소를 부른다', async () => {
        const fetchSpy = vi
            .spyOn(globalThis, 'fetch')
            .mockResolvedValue(jsonResponse(BASIC_KOSPI));

        const result = await fetchNaverIndexClose('KOSDAQ');

        expect(result.market).toBe('KOSDAQ');
        expect(fetchSpy).toHaveBeenCalledWith(
            'https://m.stock.naver.com/api/index/KOSDAQ/basic',
            expect.objectContaining({ cache: 'no-store' })
        );
    });

    it('HTTP 오류는 던진다', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({}, 502));

        await expect(fetchNaverIndexClose('KOSPI')).rejects.toThrow('HTTP 502');
    });
});
