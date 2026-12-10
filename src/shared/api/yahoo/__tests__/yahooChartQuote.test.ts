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
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.isE2EFakeMode.mockReturnValue(false);
    });

    it('meta 가격을 쓰고 시세 시각보다 앞선 마지막 일봉 종가로 등락률을 낸다', async () => {
        const quote = await mapChartQuote({
            meta: {
                regularMarketPrice: 110,
                regularMarketTime: '2026-12-10T15:00:00.000Z',
            },
            quotes: [
                bar('2026-12-08T00:00:00.000Z', 90),
                bar('2026-12-09T00:00:00.000Z', 100),
                bar('2026-12-10T00:00:00.000Z', 109),
            ],
        });

        expect(quote).toEqual({
            price: 110,
            changePct: 10,
            timeIso: '2026-12-10T15:00:00.000Z',
        });
    });

    it('선물이 다음 거래일 봉을 연 22:30 UTC에는 방금 끝난 세션까지 두 세션 변화로 잡는다(문서화된 한계)', async () => {
        // CME Globex는 다음 거래일 봉을 전날 22:00~23:00 UTC에 연다. 시세 시각의 UTC 날짜가 아직 12-10이라
        // 기준은 12-09 종가(102)이고, 12-10 세션 종가(105)와 새로 연 12-11 봉은 기준이 되지 못한다.
        const quote = await mapChartQuote({
            meta: {
                regularMarketPrice: 106,
                regularMarketTime: '2026-12-10T22:30:00.000Z',
            },
            quotes: [
                bar('2026-12-09T00:00:00.000Z', 102),
                bar('2026-12-10T00:00:00.000Z', 105),
                bar('2026-12-11T00:00:00.000Z', 105.5),
            ],
        });

        expect(quote?.changePct).toBeCloseTo(((106 - 102) / 102) * 100, 10);
        // 직전 세션 종가(105) 기준이었다면 약 0.95%였을 값과 다르다.
        expect(quote?.changePct).not.toBeCloseTo(((106 - 105) / 105) * 100, 2);
    });

    it('meta 가격이 없으면 마지막 종가를 가격으로 쓴다', async () => {
        const quote = await mapChartQuote({
            quotes: [
                bar('2026-12-09T00:00:00.000Z', 100),
                bar('2026-12-10T00:00:00.000Z', 105),
            ],
        });

        expect(quote).toEqual({ price: 105, changePct: 5, timeIso: null });
    });

    it('종가가 null인 봉은 건너뛴다', async () => {
        const quote = await mapChartQuote({
            meta: {
                regularMarketPrice: 50,
                regularMarketTime: '2026-12-10T15:00:00.000Z',
            },
            quotes: [
                bar('2026-12-08T00:00:00.000Z', 40),
                bar('2026-12-09T00:00:00.000Z', null),
            ],
        });

        expect(quote?.changePct).toBe(25);
    });

    it('직전 종가가 없으면 등락률은 null이다', async () => {
        const quote = await mapChartQuote({
            meta: {
                regularMarketPrice: 50,
                regularMarketTime: '2026-12-10T15:00:00.000Z',
            },
            quotes: [bar('2026-12-10T00:00:00.000Z', 49)],
        });

        expect(quote).toEqual({
            price: 50,
            changePct: null,
            timeIso: '2026-12-10T15:00:00.000Z',
        });
    });

    it('직전 종가가 0이면 0으로 나누지 않고 null이다', async () => {
        const quote = await mapChartQuote({
            meta: {
                regularMarketPrice: 5,
                regularMarketTime: '2026-12-10T15:00:00.000Z',
            },
            quotes: [bar('2026-12-09T00:00:00.000Z', 0)],
        });

        expect(quote?.changePct).toBeNull();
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
