const mocks = vi.hoisted(() => ({
    chart: vi.fn(),
    isE2EFakeMode: vi.fn(() => false),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/api/e2eEnv', () => ({
    isE2EFakeMode: mocks.isE2EFakeMode,
}));
vi.mock('@/shared/api/yahoo/createYahooClient', () => ({
    getYahooClient: () => ({ chart: mocks.chart }),
}));

import { getYahooChartQuotes } from '@/shared/api/yahoo/yahooChartQuote';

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
        expect(result.get('A')).toBeNull();
    });
});
