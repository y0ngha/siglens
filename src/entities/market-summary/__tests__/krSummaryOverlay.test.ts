const mocks = vi.hoisted(() => ({
    getYahooPriceAt: vi.fn(),
    fetchNaverIndexClose: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/api/yahoo/yahooPriceAt', () => ({
    getYahooPriceAt: mocks.getYahooPriceAt,
}));
vi.mock('@/shared/api/naver/naverIndexMarket', () => ({
    fetchNaverIndexClose: mocks.fetchNaverIndexClose,
}));

import type { MarketSummaryData } from '@y0ngha/siglens-core';
import { overlayKrSummary } from '../api/krSummaryOverlay';

const KOSPI = {
    symbol: 'KS11',
    fmpSymbol: '^KS11',
    displayName: 'KOSPI',
    koreanName: '코스피',
    price: 4000,
    changesPercentage: -2.38,
};
/** Yahoo가 준 값: 런던 하루 기준 +1.25%. */
const FX = {
    symbol: 'USDKRW',
    fmpSymbol: 'KRW=X',
    displayName: 'USD/KRW',
    koreanName: '원/달러 환율',
    price: 1340.68,
    changesPercentage: 1.25,
};
const summaryWith = (
    ...indices: MarketSummaryData['indices']
): MarketSummaryData => ({ indices, sectors: [] });

/** 마감 시각(ISO) → 그 시각의 원/달러. */
function pricesAt(table: Record<string, number>): void {
    mocks.getYahooPriceAt.mockImplementation(
        async (_symbol: string, at: Date) => table[at.toISOString()] ?? null
    );
}

describe('overlayKrSummary: 원/달러', () => {
    beforeEach(() => {
        mocks.getYahooPriceAt.mockReset();
        mocks.fetchNaverIndexClose.mockReset();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('장중에는 지금 가격을 직전 거래일 15:30 가격과 견준다', async () => {
        pricesAt({ '2026-12-14T06:30:00.000Z': 1322.18 });

        const result = await overlayKrSummary(
            summaryWith(KOSPI, FX),
            new Date('2026-12-15T02:00:00Z')
        );

        expect(result.settled).toBe(true);
        expect(result.summary.indices[0]).toBe(KOSPI);
        expect(result.summary.indices[1].price).toBe(1340.68);
        expect(result.summary.indices[1].changesPercentage).toBeCloseTo(
            1.399,
            3
        );
        expect(mocks.getYahooPriceAt).toHaveBeenCalledTimes(1);
        expect(mocks.fetchNaverIndexClose).not.toHaveBeenCalled();
    });

    it.each([
        ['장이 끝난 저녁', '2026-12-15T11:00:00Z'],
        ['다음 날 개장 전', '2026-12-15T23:00:00Z'],
    ])(
        '%s에는 마지막 세션 15:30 가격을 그 전 거래일과 견준다',
        async (_label, now) => {
            pricesAt({
                '2026-12-15T06:30:00.000Z': 1344.38,
                '2026-12-14T06:30:00.000Z': 1322.18,
            });

            const { summary } = await overlayKrSummary(
                summaryWith(FX),
                new Date(now)
            );

            expect(summary.indices[0].price).toBe(1344.38);
            expect(summary.indices[0].changesPercentage).toBeCloseTo(1.679, 3);
        }
    );

    it('주말에는 금요일 마감을 목요일 마감과 견준다', async () => {
        pricesAt({
            '2026-12-18T06:30:00.000Z': 1337.68,
            '2026-12-17T06:30:00.000Z': 1344.48,
        });

        const { summary } = await overlayKrSummary(
            summaryWith(FX),
            new Date('2026-12-19T03:00:00Z')
        );

        expect(summary.indices[0].changesPercentage).toBeCloseTo(-0.506, 3);
    });

    it.each([
        [
            '직전 마감을 못 읽으면',
            '2026-12-15T02:00:00Z',
            { '2026-12-15T06:30:00.000Z': 1344.38 },
        ],
        [
            '장이 끝났는데 그날 마감을 못 읽으면',
            '2026-12-15T11:00:00Z',
            { '2026-12-14T06:30:00.000Z': 1322.18 },
        ],
    ])('%s 공급자 값을 두고 미확정이다', async (_label, now, table) => {
        pricesAt(table);
        const summary = summaryWith(FX);

        expect(await overlayKrSummary(summary, new Date(now))).toEqual({
            summary,
            settled: false,
        });
    });

    it('4초 안에 답이 없으면 기다리지 않는다', async () => {
        vi.useFakeTimers();
        mocks.getYahooPriceAt.mockReturnValue(new Promise(() => {}));
        const summary = summaryWith(FX);

        const pending = overlayKrSummary(
            summary,
            new Date('2026-12-15T02:00:00Z')
        );
        await vi.advanceTimersByTimeAsync(4_000);

        await expect(pending).resolves.toEqual({ summary, settled: false });
    });

    it.each([
        ['원/달러 줄이 없으면', summaryWith()],
        ['원/달러 시세가 비었으면', summaryWith({ ...FX, price: 0 })],
    ])('%s 아무것도 읽지 않는다', async (_label, summary) => {
        expect(
            await overlayKrSummary(summary, new Date('2026-12-15T02:00:00Z'))
        ).toEqual({ summary, settled: true });
        expect(mocks.getYahooPriceAt).not.toHaveBeenCalled();
    });
});

describe('overlayKrSummary: 코스피·코스닥의 공식 종가', () => {
    const KOSDAQ = {
        symbol: 'KQ11',
        fmpSymbol: '^KQ11',
        displayName: 'KOSDAQ',
        koreanName: '코스닥',
        price: 737.5,
        changesPercentage: -0.41,
    };
    /** 2026-12-15(화) 20:15 KST에 네이버가 알려 주는 값. */
    const CLOSES: Record<string, { price: number; changePct: number }> = {
        KOSPI: { price: 4001.5, changePct: -2.36 },
        KOSDAQ: { price: 737.23, changePct: -0.45 },
    };
    const EVENING = new Date('2026-12-15T11:30:00Z');

    function naverAnswers(
        tradedAt = '2026-12-15T11:15:00.000Z',
        missing: string[] = []
    ): void {
        mocks.fetchNaverIndexClose.mockImplementation(
            async (market: string) => {
                if (missing.includes(market)) throw new Error('naver down');
                return { market, ...CLOSES[market], tradedAt };
            }
        );
    }

    /** 끊길 때까지 답하지 않는 네이버. `answered` 시장은 바로 답한다. */
    function naverHangs(answered: string[] = []): void {
        mocks.fetchNaverIndexClose.mockImplementation(
            (market: string, signal?: AbortSignal) =>
                answered.includes(market)
                    ? Promise.resolve({
                          market,
                          ...CLOSES[market],
                          tradedAt: '2026-12-15T11:15:00.000Z',
                      })
                    : new Promise((_, reject) => {
                          signal?.addEventListener('abort', () =>
                              reject(signal.reason)
                          );
                      })
        );
    }

    /** `AbortSignal.timeout`은 가짜 타이머를 따르지 않아, 같은 일을 하는 `setTimeout` 판으로 바꾼다. */
    function fakeClock(): void {
        vi.useFakeTimers();
        vi.spyOn(AbortSignal, 'timeout').mockImplementation(ms => {
            const controller = new AbortController();
            setTimeout(() => controller.abort(new Error('timeout')), ms);
            return controller.signal;
        });
    }

    beforeEach(() => {
        mocks.getYahooPriceAt.mockReset();
        mocks.fetchNaverIndexClose.mockReset();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it.each([
        ['저녁', '2026-12-15T11:30:00Z'],
        ['다음 날 개장 전', '2026-12-15T23:00:00Z'],
    ])('%s에는 두 지수를 네이버 값으로 바꾼다', async (_label, now) => {
        naverAnswers();

        const result = await overlayKrSummary(
            summaryWith(KOSPI, KOSDAQ),
            new Date(now)
        );

        expect(result).toEqual({
            summary: summaryWith(
                { ...KOSPI, price: 4001.5, changesPercentage: -2.36 },
                { ...KOSDAQ, price: 737.23, changesPercentage: -0.45 }
            ),
            settled: true,
        });
        expect(console.warn).not.toHaveBeenCalled();
    });

    it('주말에는 금요일 종가를 쓴다', async () => {
        naverAnswers('2026-12-18T11:15:00.000Z');

        const result = await overlayKrSummary(
            summaryWith(KOSPI),
            new Date('2026-12-19T03:00:00Z')
        );

        expect(result.summary.indices[0].price).toBe(4001.5);
        expect(result.settled).toBe(true);
    });

    it('장중에는 네이버를 읽지 않고 지수를 그대로 둔다', async () => {
        naverAnswers();

        const result = await overlayKrSummary(
            summaryWith(KOSPI, KOSDAQ),
            new Date('2026-12-15T06:29:00Z')
        );

        expect(result).toEqual({
            summary: summaryWith(KOSPI, KOSDAQ),
            settled: true,
        });
        expect(mocks.fetchNaverIndexClose).not.toHaveBeenCalled();
    });

    it('한 지수를 못 읽으면 나머지만 바꾸고 미확정이다', async () => {
        naverAnswers(undefined, ['KOSDAQ']);

        const result = await overlayKrSummary(
            summaryWith(KOSPI, KOSDAQ),
            EVENING
        );

        expect(result.summary.indices.map(row => row.price)).toEqual([
            4001.5, 737.5,
        ]);
        expect(result.settled).toBe(false);
        expect(console.warn).toHaveBeenCalledWith(
            '[market-summary] official close not applied, keeping Yahoo: KQ11 unconfirmed yahoo 737.5 naver none'
        );
    });

    it('1% 넘게 어긋난 지수는 Yahoo 값을 두고 미확정이다', async () => {
        naverAnswers();

        const result = await overlayKrSummary(
            summaryWith({ ...KOSPI, price: 4100 }),
            EVENING
        );

        expect(result).toEqual({
            summary: summaryWith({ ...KOSPI, price: 4100 }),
            settled: false,
        });
        expect(console.warn).toHaveBeenCalledWith(
            '[market-summary] official close not applied, keeping Yahoo: KS11 mismatch yahoo 4100 naver 4001.5'
        );
    });

    it('가격이 빈 지수 행은 판정하지 않고 읽지도 않는다', async () => {
        naverAnswers();
        const summary = summaryWith({ ...KOSPI, price: 0 });

        expect(await overlayKrSummary(summary, EVENING)).toEqual({
            summary,
            settled: true,
        });
        expect(mocks.fetchNaverIndexClose).not.toHaveBeenCalled();
    });

    it('한 지수만 4초 안에 답하지 않으면 답한 지수는 바꾸고 미확정이다', async () => {
        fakeClock();
        naverHangs(['KOSPI']);

        const pending = overlayKrSummary(summaryWith(KOSPI, KOSDAQ), EVENING);
        await vi.advanceTimersByTimeAsync(4_000);
        const result = await pending;

        expect(result.summary.indices.map(row => row.price)).toEqual([
            4001.5, 737.5,
        ]);
        expect(result.settled).toBe(false);
    });

    it('네이버가 4초 안에 답하지 않으면 지수는 두고 원/달러는 바꾼다', async () => {
        fakeClock();
        naverHangs();
        pricesAt({
            '2026-12-15T06:30:00.000Z': 1344.38,
            '2026-12-14T06:30:00.000Z': 1322.18,
        });

        const pending = overlayKrSummary(summaryWith(KOSPI, FX), EVENING);
        await vi.advanceTimersByTimeAsync(4_000);
        const result = await pending;

        expect(result.settled).toBe(false);
        expect(result.summary.indices[0]).toBe(KOSPI);
        expect(result.summary.indices[1].price).toBe(1344.38);
    });

    it('둘 다 답이 없어도 상한은 한 번(4초)이다', async () => {
        fakeClock();
        naverHangs();
        mocks.getYahooPriceAt.mockReturnValue(new Promise(() => {}));
        const summary = summaryWith(KOSPI, FX);
        const settled = vi.fn();

        void overlayKrSummary(summary, EVENING).then(settled);
        await vi.advanceTimersByTimeAsync(4_000);

        expect(settled).toHaveBeenCalledWith({ summary, settled: false });
    });

    it('원/달러를 못 읽어도 지수는 바꾸고 미확정이다', async () => {
        naverAnswers();
        mocks.getYahooPriceAt.mockResolvedValue(null);

        const result = await overlayKrSummary(summaryWith(KOSPI, FX), EVENING);

        expect(result.summary.indices[0].price).toBe(4001.5);
        expect(result.summary.indices[1]).toBe(FX);
        expect(result.settled).toBe(false);
    });
});
