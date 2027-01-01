const mocks = vi.hoisted(() => ({
    chart: vi.fn(),
    getYahooMacroQuotes: vi.fn(),
    isE2EFakeMode: vi.fn(() => false),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/api/e2eEnv', () => ({
    isE2EFakeMode: mocks.isE2EFakeMode,
}));
vi.mock('@/shared/api/yahoo/createYahooClient', () => ({
    getYahooClient: () => ({ chart: mocks.chart }),
}));
vi.mock('@/shared/api/yahoo/yahooMacroSource', () => ({
    getYahooMacroQuotes: mocks.getYahooMacroQuotes,
}));

import { getYahooChartQuotes } from '@/shared/api/yahoo/yahooChartQuote';
import type { YahooMacroQuote } from '@/shared/api/yahoo/yahooMacroSource';
import esChartCmeFuture from './fixtures/esChartCmeFuture.json';
import kcChartIceFuture from './fixtures/kcChartIceFuture.json';

const bar = (iso: string, close: number | null) => ({ date: iso, close });

// 공개 진입점(`getYahooChartQuotes`)으로 응답 하나를 매핑한다.
const mapChartQuote = async (raw: unknown) => {
    mocks.chart.mockResolvedValueOnce(raw);
    const result = await getYahooChartQuotes(
        ['SYM'],
        new Date('2026-12-10T12:00:00Z')
    );
    return result.get('SYM') ?? null;
};

describe('mapChartQuote', () => {
    const warn = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(console, 'warn').mockImplementation(warn);
        mocks.isE2EFakeMode.mockReturnValue(false);
    });

    afterEach(() => vi.restoreAllMocks());

    const meta = (price: number, changePct?: number) => ({
        regularMarketPrice: price,
        regularMarketTime: '2026-12-09T15:00:00.000Z',
        regularMarketChangePercent: changePct,
    });

    it.each([
        [
            // 2026-12 NG=F 실측: 가격은 2월물, 일봉은 1월물(3.543)이라 일봉으로 재면 -11.8%다.
            '월물이 넘어간 선물',
            3.125,
            -1.76,
            [
                bar('2026-12-07T00:00:00.000Z', 3.579),
                bar('2026-12-08T00:00:00.000Z', 3.543),
                bar('2026-12-09T00:00:00.000Z', 3.125),
            ],
        ],
        [
            // 직전 일봉 종가가 null이라 그 앞 날짜로 재면 -0.12%다.
            '직전 일봉이 빈 지수',
            25000,
            1.22,
            [
                bar('2026-12-07T00:00:00.000Z', 25030),
                bar('2026-12-08T00:00:00.000Z', null),
            ],
        ],
        [
            // 일봉 경계가 하루 끝과 달라 일봉으로 재면 이틀 변화(-0.86%)다.
            'FX',
            1437.6,
            0.2,
            [
                bar('2026-12-07T00:00:00.000Z', 1450),
                bar('2026-12-08T00:00:00.000Z', 1450),
            ],
        ],
    ])(
        '%s: 일봉이 아니라 Yahoo의 당일 등락률을 쓴다',
        async (_, price, changePct, quotes) => {
            const quote = await mapChartQuote({
                meta: meta(price, changePct),
                quotes,
            });

            expect(quote).toEqual({
                price,
                changePct,
                timeIso: '2026-12-09T15:00:00.000Z',
            });
            expect(warn).not.toHaveBeenCalled();
        }
    );

    it('당일 등락률이 없으면 일봉으로 대신하지 않고 null이며 경고를 남긴다', async () => {
        const quote = await mapChartQuote({
            meta: meta(110),
            quotes: [bar('2026-12-08T00:00:00.000Z', 100)],
        });

        expect(quote?.price).toBe(110);
        expect(quote?.changePct).toBeNull();
        expect(warn).toHaveBeenCalledExactlyOnceWith(
            '[yahooChartQuote] no day change',
            'SYM'
        );
        // 선물이 아니면 quote로 채우지 않는다.
        expect(mocks.getYahooMacroQuotes).not.toHaveBeenCalled();
    });

    it('meta가 없으면 종가가 있는 마지막 봉을 가격으로 쓰고 등락률은 null이다', async () => {
        const quote = await mapChartQuote({
            quotes: [
                bar('2026-12-07T00:00:00.000Z', 98),
                bar('2026-12-08T00:00:00.000Z', 100),
                bar('2026-12-09T00:00:00.000Z', 105),
                bar('2026-12-10T00:00:00.000Z', null),
            ],
        });

        expect(quote).toEqual({ price: 105, changePct: null, timeIso: null });
    });

    it.each([null, 'x', {}, { meta: {}, quotes: [] }])(
        '가격을 찾을 수 없는 응답(%j)은 null이다',
        async raw => {
            expect(await mapChartQuote(raw)).toBeNull();
        }
    );
});

describe('getYahooChartQuotes', () => {
    const NOW = new Date('2026-12-10T12:00:00Z');

    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        mocks.isE2EFakeMode.mockReturnValue(false);
    });

    afterEach(() => vi.restoreAllMocks());

    it('심볼마다 chart를 한 번씩 부르고 실패한 심볼만 null로 둔다', async () => {
        mocks.chart.mockImplementation(async (symbol: string) => {
            if (symbol === 'BAD') throw new Error('boom');
            return { meta: { regularMarketPrice: 7 }, quotes: [] };
        });

        const result = await getYahooChartQuotes(['A', 'BAD', 'A'], NOW);

        expect(mocks.chart).toHaveBeenCalledTimes(2);
        expect(result.get('A')?.price).toBe(7);
        expect(result.get('BAD')).toBeNull();
        expect([...result.keys()]).toEqual(['A', 'BAD']);
    });

    it('동시에 부르는 수가 상한을 넘지 않는다', async () => {
        let inFlight = 0;
        let peak = 0;
        mocks.chart.mockImplementation(async () => {
            inFlight += 1;
            peak = Math.max(peak, inFlight);
            await Promise.resolve();
            inFlight -= 1;
            return { meta: { regularMarketPrice: 1 }, quotes: [] };
        });

        await getYahooChartQuotes(
            Array.from({ length: 10 }, (_, i) => `S${i}`),
            NOW
        );

        expect(peak).toBe(3);
    });

    it('E2E 가짜 모드는 외부를 부르지 않는다', async () => {
        mocks.isE2EFakeMode.mockReturnValue(true);

        const result = await getYahooChartQuotes(['A'], NOW);

        expect(mocks.chart).not.toHaveBeenCalled();
        expect(mocks.getYahooMacroQuotes).not.toHaveBeenCalled();
        expect(result.get('A')).toBeNull();
    });

    it('최근 14일 일봉을 요청한다', async () => {
        mocks.chart.mockResolvedValue(kcChartIceFuture);

        await getYahooChartQuotes(['KC=F'], NOW);

        expect(mocks.chart).toHaveBeenCalledExactlyOnceWith(
            'KC=F',
            {
                period1: new Date('2026-11-26T12:00:00Z'),
                period2: NOW,
                interval: '1d',
            },
            { validateResult: false }
        );
    });
});

describe('getYahooChartQuotes 선물 등락률 (2027-01-01 실응답)', () => {
    const NOW = new Date('2027-01-01T12:00:00Z');
    const warn = vi.fn();
    /** quote의 가격·시각·등락률은 chart와 다르게 두어 전 거래일 종가만 가져오는지 본다. */
    const macroQuote = (previousClose: number | null): YahooMacroQuote => ({
        name: 'E-Mini S&P 500 Mar 27',
        price: 7306,
        changePct: 99,
        previousClose,
        currency: 'USD',
        delayMinutes: 10,
        timeIso: '2020-01-01T00:00:00.000Z',
        quoteType: 'FUTURE',
        contractExpiryIso: null,
        contractSymbol: 'ESH27.CME',
    });
    const chartPricedAt = (price: number) => ({
        ...esChartCmeFuture,
        meta: { ...esChartCmeFuture.meta, regularMarketPrice: price },
    });

    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(console, 'warn').mockImplementation(warn);
        mocks.isE2EFakeMode.mockReturnValue(false);
        mocks.getYahooMacroQuotes.mockReset();
        mocks.chart.mockImplementation(async (symbol: string) =>
            symbol === 'KC=F' ? kcChartIceFuture : esChartCmeFuture
        );
    });

    afterEach(() => vi.restoreAllMocks());

    it('등락률이 없는 선물만 모아 quote를 한 번 부르고 전 거래일 종가만 가져온다', async () => {
        mocks.getYahooMacroQuotes.mockResolvedValue(
            new Map([
                ['ES=F', macroQuote(7391.5)],
                ['NQ=F', macroQuote(7306)],
            ])
        );

        const result = await getYahooChartQuotes(['ES=F', 'KC=F', 'NQ=F'], NOW);

        expect(mocks.getYahooMacroQuotes).toHaveBeenCalledExactlyOnceWith([
            'ES=F',
            'NQ=F',
        ]);
        expect([...result]).toEqual([
            [
                'ES=F',
                {
                    price: 7306,
                    changePct: expect.closeTo(-1.156734, 6),
                    timeIso: '2026-12-31T21:59:58.000Z',
                },
            ],
            [
                'KC=F',
                {
                    price: 281.45,
                    changePct: -0.195,
                    timeIso: '2026-12-31T18:29:55.000Z',
                },
            ],
            [
                'NQ=F',
                {
                    price: 7306,
                    changePct: 0,
                    timeIso: '2026-12-31T21:59:58.000Z',
                },
            ],
        ]);
        expect(warn).not.toHaveBeenCalled();
    });

    it('quote의 가격이 달라도 chart 가격을 전 거래일 종가와 견준다', async () => {
        mocks.chart.mockResolvedValue(chartPricedAt(7310));
        mocks.getYahooMacroQuotes.mockResolvedValue(
            new Map([['ES=F', macroQuote(7391.5)]])
        );

        const quote = (await getYahooChartQuotes(['ES=F'], NOW)).get('ES=F');

        if (!quote || quote.changePct === null)
            throw new Error('expected a day change');
        expect(quote.price).toBe(7310);
        expect(quote.changePct).toBeCloseTo(-1.102618, 6);
        // 장 시작 전 글의 검산이 역산하는 전 거래일 종가와 같다.
        expect(quote.price / (1 + quote.changePct / 100)).toBeCloseTo(
            7391.5,
            6
        );
    });

    it('Yahoo가 등락률을 준 선물은 quote를 부르지 않는다', async () => {
        const result = await getYahooChartQuotes(['KC=F'], NOW);

        expect(result.get('KC=F')?.changePct).toBe(-0.195);
        expect(mocks.getYahooMacroQuotes).not.toHaveBeenCalled();
    });

    it.each([
        ['시세가 없으면(읽기 실패)', null],
        ['전 거래일 종가가 없으면', macroQuote(null)],
    ])('quote에 %s 등락률은 null이고 경고를 남긴다', async (_, quote) => {
        mocks.getYahooMacroQuotes.mockResolvedValue(new Map([['ES=F', quote]]));

        const result = await getYahooChartQuotes(['ES=F'], NOW);

        expect(result.get('ES=F')).toEqual({
            price: 7306,
            changePct: null,
            timeIso: '2026-12-31T21:59:58.000Z',
        });
        expect(warn).toHaveBeenCalledExactlyOnceWith(
            '[yahooChartQuote] no day change',
            'ES=F'
        );
    });

    it('chart와 quote의 이름이 다르면(다른 월물) 채우지 않고 경고를 남긴다', async () => {
        mocks.getYahooMacroQuotes.mockResolvedValue(
            new Map([
                [
                    'ES=F',
                    { ...macroQuote(7391.5), name: 'E-Mini S&P 500 Jun 27' },
                ],
            ])
        );

        const result = await getYahooChartQuotes(['ES=F'], NOW);

        expect(result.get('ES=F')?.changePct).toBeNull();
        expect(warn).toHaveBeenCalledExactlyOnceWith(
            '[yahooChartQuote] no day change',
            'ES=F'
        );
    });

    it.each([
        ['quote', esChartCmeFuture.meta.shortName, null],
        ['chart', undefined, 'E-Mini S&P 500 Mar 27'],
        ['chart(빈 문자열)', '', 'E-Mini S&P 500 Mar 27'],
    ])(
        '%s에 이름이 없으면 월물을 가릴 수 없어 그대로 채운다',
        async (_, shortName, name) => {
            mocks.chart.mockResolvedValue({
                ...esChartCmeFuture,
                meta: { ...esChartCmeFuture.meta, shortName },
            });
            mocks.getYahooMacroQuotes.mockResolvedValue(
                new Map([['ES=F', { ...macroQuote(7391.5), name }]])
            );

            const result = await getYahooChartQuotes(['ES=F'], NOW);

            expect(result.get('ES=F')?.changePct).toBeCloseTo(-1.156734, 6);
        }
    );
});
