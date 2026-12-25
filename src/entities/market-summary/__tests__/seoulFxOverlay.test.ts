const mocks = vi.hoisted(() => ({ getYahooPriceAt: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/api/yahoo/yahooPriceAt', () => ({
    getYahooPriceAt: mocks.getYahooPriceAt,
}));

import type { MarketSummaryData } from '@y0ngha/siglens-core';
import { overlaySeoulFx } from '../api/seoulFxOverlay';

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

describe('overlaySeoulFx', () => {
    beforeEach(() => {
        mocks.getYahooPriceAt.mockReset();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('장중에는 지금 가격을 직전 거래일 15:30 가격과 견준다', async () => {
        pricesAt({ '2026-12-14T06:30:00.000Z': 1322.18 });

        const result = await overlaySeoulFx(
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

            const { summary } = await overlaySeoulFx(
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

        const { summary } = await overlaySeoulFx(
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
        const summary = summaryWith(KOSPI, FX);

        expect(await overlaySeoulFx(summary, new Date(now))).toEqual({
            summary,
            settled: false,
        });
    });

    it('4초 안에 답이 없으면 기다리지 않는다', async () => {
        vi.useFakeTimers();
        mocks.getYahooPriceAt.mockReturnValue(new Promise(() => {}));
        const summary = summaryWith(FX);

        const pending = overlaySeoulFx(
            summary,
            new Date('2026-12-15T02:00:00Z')
        );
        await vi.advanceTimersByTimeAsync(4_000);

        await expect(pending).resolves.toEqual({ summary, settled: false });
    });

    it.each([
        ['원/달러 줄이 없으면', summaryWith(KOSPI)],
        ['원/달러 시세가 비었으면', summaryWith({ ...FX, price: 0 })],
    ])('%s 아무것도 읽지 않는다', async (_label, summary) => {
        expect(
            await overlaySeoulFx(summary, new Date('2026-12-15T02:00:00Z'))
        ).toEqual({ summary, settled: true });
        expect(mocks.getYahooPriceAt).not.toHaveBeenCalled();
    });
});
