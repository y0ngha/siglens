const { fmpGet } = vi.hoisted(() => ({ fmpGet: vi.fn() }));
vi.mock('@/shared/api/fmp/httpClient', () => ({ fmpGet }));
vi.mock('server-only', () => ({}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    fetchDividendsCalendar,
    fetchEarningsCalendar,
    fetchIposCalendar,
    normalizeDividendsCalendar,
    normalizeEarningsCalendar,
    normalizeIposCalendar,
} from '@/shared/api/fmp/marketCalendarClient';
import dividendsFixture from './fixtures/dividendsCalendar.2026-12-10.json';
import earningsFixture from './fixtures/earningsCalendar.2026-12-10.json';

/** 2026-12-10 FMP 실제 응답에서 추린 행이다. 키·null·빈 문자열·소수 모양이 와이어 그대로다. */

beforeEach(() => {
    fmpGet.mockReset();
});

describe('normalizeEarningsCalendar (실제 응답 픽스처)', () => {
    it('모든 행을 매핑하고 발표 전 값은 null로 둔다', () => {
        const rows = normalizeEarningsCalendar(earningsFixture);
        expect(rows).toHaveLength(earningsFixture.length);
        expect(rows[0]).toEqual({
            symbol: 'COST',
            date: '2026-12-10',
            epsActual: null,
            epsEstimated: 4.95,
            revenueActual: null,
            revenueEstimated: 74897050000,
        });
    });

    it('추정치가 비어 있는 행도 버리지 않는다', () => {
        const rows = normalizeEarningsCalendar(earningsFixture);
        const empty = rows.find(row => row.symbol === 'DGNX');
        expect(empty).toMatchObject({
            epsEstimated: null,
            revenueEstimated: null,
        });
    });

    it('소수 추정치(4자리)를 그대로 보존한다', () => {
        const rows = normalizeEarningsCalendar(earningsFixture);
        expect(rows.find(row => row.symbol === 'ESOA')?.epsEstimated).toBe(
            0.1833
        );
    });

    it('FMP 표기(BRK-B)를 앱 정식 표기(BRK.B)로 바꾼다', () => {
        expect(
            normalizeEarningsCalendar([
                { ...earningsFixture[0], symbol: 'BRK-B' },
            ])[0]?.symbol
        ).toBe('BRK.B');
    });

    it('일부 행만 깨졌으면 깨진 행만 버린다', () => {
        const rows = normalizeEarningsCalendar([
            { ...earningsFixture[0], date: 'bad' },
            { ...earningsFixture[1], symbol: '' },
            null,
            earningsFixture[2],
        ]);
        expect(rows.map(row => row.symbol)).toEqual(['CIEN']);
    });

    it('진짜 빈 배열만 일정 없음([])이다', () => {
        expect(normalizeEarningsCalendar([])).toEqual([]);
    });

    it('배열이 아닌 본문과 전부 깨진 응답은 throw한다', () => {
        expect(() =>
            normalizeEarningsCalendar({ 'Error Message': 'Limit Reach' })
        ).toThrow('not an array');
        expect(() => normalizeEarningsCalendar([{ foo: 1 }])).toThrow(
            'every row is malformed'
        );
    });
});

describe('normalizeDividendsCalendar (실제 응답 픽스처)', () => {
    it('원 금액(dividend)과 날짜를 매핑하고 빈 문자열 날짜는 null이다', () => {
        const rows = normalizeDividendsCalendar(dividendsFixture);
        expect(rows).toHaveLength(dividendsFixture.length);
        const blank = rows.find(row => row.symbol === 'AKO-B');
        expect(blank).toEqual({
            symbol: 'AKO-B',
            exDate: '2026-12-11',
            recordDate: '2026-12-11',
            paymentDate: null,
            declarationDate: null,
            amount: 0.32484,
            adjAmount: 0.32484,
            yieldPct: 6.176787030213707,
            frequency: 'Irregular',
        });
    });

    it('지급일이 있는 행은 날짜를 그대로 둔다', () => {
        const rows = normalizeDividendsCalendar(dividendsFixture);
        expect(rows.find(row => row.symbol === 'IVTJY')).toMatchObject({
            paymentDate: '2027-01-15',
            frequency: 'Semi-Annual',
        });
    });

    it('금액이 없거나 날짜가 깨진 행은 버린다', () => {
        const rows = normalizeDividendsCalendar([
            { ...dividendsFixture[0], dividend: null },
            { ...dividendsFixture[1], date: '' },
            dividendsFixture[2],
        ]);
        expect(rows).toHaveLength(1);
        expect(rows[0]?.symbol).toBe(dividendsFixture[2]?.symbol);
    });

    it('배열이 아닌 본문과 전부 깨진 응답은 throw한다', () => {
        expect(() => normalizeDividendsCalendar('x')).toThrow('not an array');
        expect(() => normalizeDividendsCalendar([{}])).toThrow(
            'every row is malformed'
        );
    });
});

/** 실제 응답의 키 그대로다. 실제 행은 주식 수부터 시가총액까지가 비어 오는 일이 많아 여기서는 값을 채웠다. */
const IPO_ROW = {
    symbol: 'NWCO',
    date: '2027-01-14',
    daa: '2027-01-14T05:00:00.000Z',
    company: 'Newco Robotics, Inc.',
    exchange: 'NASDAQ Global',
    actions: 'Expected',
    shares: 12_500_000,
    priceRange: '14.00 - 16.00',
    dealSize: 187_500_000,
    marketCap: 230_000_000,
};

describe('normalizeIposCalendar', () => {
    it('실제 응답처럼 뒤쪽 값이 비어 온 행을 매핑한다', () => {
        expect(
            normalizeIposCalendar([
                {
                    symbol: 'LGCY',
                    date: '2026-12-31',
                    daa: '2026-12-31T05:00:00.000Z',
                    company: 'Legacy Education Inc.',
                    exchange: 'NASDAQ',
                    actions: 'Priced',
                    shares: null,
                    priceRange: null,
                    dealSize: null,
                    marketCap: null,
                },
            ])
        ).toEqual([
            {
                symbol: 'LGCY',
                date: '2026-12-31',
                company: 'Legacy Education Inc.',
                exchange: 'NASDAQ',
                status: 'Priced',
                priceRange: null,
                shares: null,
            },
        ]);
    });

    it('값이 모두 찬 행을 매핑한다', () => {
        expect(normalizeIposCalendar([IPO_ROW])).toEqual([
            {
                symbol: 'NWCO',
                date: '2027-01-14',
                company: 'Newco Robotics, Inc.',
                exchange: 'NASDAQ Global',
                status: 'Expected',
                priceRange: '14.00 - 16.00',
                shares: 12_500_000,
            },
        ]);
    });

    it('심볼과 날짜 말고는 없어도 null로 남기고, 그 둘이 없으면 버린다', () => {
        expect(
            normalizeIposCalendar([
                { symbol: 'ABC', date: '2027-01-15', priceRange: null },
                { ...IPO_ROW, symbol: '' },
                { ...IPO_ROW, date: 'TBD' },
                null,
            ])
        ).toEqual([
            {
                symbol: 'ABC',
                date: '2027-01-15',
                company: null,
                exchange: null,
                status: null,
                priceRange: null,
                shares: null,
            },
        ]);
    });

    it('빈 배열은 일정 없음이고, 배열이 아니거나 전부 깨졌으면 던진다', () => {
        expect(normalizeIposCalendar([])).toEqual([]);
        expect(() => normalizeIposCalendar({})).toThrow('not an array');
        expect(() => normalizeIposCalendar([{}])).toThrow(
            'every row is malformed'
        );
    });
});

describe('fetchEarningsCalendar / fetchDividendsCalendar / fetchIposCalendar', () => {
    it('earnings-calendar에 from·to를 그대로 넘기고 매핑한 행을 돌려준다', async () => {
        fmpGet.mockResolvedValue(earningsFixture);
        const rows = await fetchEarningsCalendar('2026-12-10', '2026-12-11');
        expect(fmpGet).toHaveBeenCalledWith('earnings-calendar', {
            from: '2026-12-10',
            to: '2026-12-11',
        });
        expect(rows).toHaveLength(earningsFixture.length);
    });

    it('dividends-calendar에 from·to를 그대로 넘기고 매핑한 행을 돌려준다', async () => {
        fmpGet.mockResolvedValue(dividendsFixture);
        const rows = await fetchDividendsCalendar('2026-12-10', '2026-12-11');
        expect(fmpGet).toHaveBeenCalledWith('dividends-calendar', {
            from: '2026-12-10',
            to: '2026-12-11',
        });
        expect(rows.map(row => row.exDate)).toContain('2026-12-10');
    });

    it('ipos-calendar에 from·to를 그대로 넘기고 매핑한 행을 돌려준다', async () => {
        fmpGet.mockResolvedValue([IPO_ROW]);
        const rows = await fetchIposCalendar('2027-01-11', '2027-01-17');
        expect(fmpGet).toHaveBeenCalledWith('ipos-calendar', {
            from: '2027-01-11',
            to: '2027-01-17',
        });
        expect(rows.map(row => row.symbol)).toEqual(['NWCO']);
    });

    it('FMP 오류는 삼키지 않고 던진다(빈 일정으로 캐시되지 않게)', async () => {
        fmpGet.mockRejectedValue(new Error('FMP 429'));
        await expect(fetchEarningsCalendar('a', 'b')).rejects.toThrow(
            'FMP 429'
        );
        await expect(fetchDividendsCalendar('a', 'b')).rejects.toThrow(
            'FMP 429'
        );
    });
});
