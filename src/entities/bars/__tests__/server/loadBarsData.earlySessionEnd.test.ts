const { mockGetCachedBarsWithIndicators, mockDetect } = vi.hoisted(() => ({
    mockGetCachedBarsWithIndicators: vi.fn(),
    mockDetect: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next-intl/server', () => ({ getTranslations: vi.fn() }));
vi.mock('@/entities/bars/server/barsDataCache', () => ({
    getCachedBarsWithIndicators: mockGetCachedBarsWithIndicators,
}));
vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: vi.fn(() => ({})),
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => {
    const actual =
        await importOriginal<typeof import('@y0ngha/siglens-core')>();
    mockDetect.mockImplementation(actual.detectEarlySessionEnd);
    return { ...actual, detectEarlySessionEnd: mockDetect };
});

import {
    EMPTY_INDICATOR_RESULT,
    type Bar,
    type BarsData,
    type Timeframe,
} from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toSeedBarsData } from '@/entities/bars/lib/seedBars';
import { loadBarsData } from '@/entities/bars/server/loadBarsData';
import fixture30m from '@/shared/api/yahoo/__tests__/fixtures/krIntraday30mAfterClose.json';
import { alignLiveTail } from '@/shared/api/yahoo/yahooLiveTail';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { MS_PER_SECOND, SECONDS_PER_MINUTE } from '@/shared/config/time';
import { zonedWallClockToUtc } from '@/shared/lib/marketSessionDate';

const HALF_HOUR_SECONDS = 30 * SECONDS_PER_MINUTE;
/** 공급자가 실제로 준 한국 30분봉 다섯 세션을 `YahooMarketProvider`와 같은 정리로 맞춘 봉. */
const KR_RECORDED: Bar[] = [
    ...alignLiveTail(
        fixture30m.quotes.map(({ date, ...ohlcv }) => ({
            time: Date.parse(date) / MS_PER_SECOND,
            ...ohlcv,
        })),
        HALF_HOUR_SECONDS
    ),
];
const DATES = ['2026-12-22', '2026-12-23', '2026-12-28', '2026-12-29'];

/** 네 세션의 30분봉. `closeMinute`에서 끝난다. */
const sessions = (
    openMinute: number,
    closeMinute: number,
    timeZone: string
): Bar[] =>
    DATES.flatMap(date =>
        Array.from({ length: (closeMinute - openMinute) / 30 }, (_, i) => ({
            time:
                zonedWallClockToUtc(
                    date,
                    openMinute + i * 30,
                    timeZone
                ).getTime() / MS_PER_SECOND,
            open: 180_100,
            high: 181_300,
            low: 179_400,
            close: 180_650,
            volume: 719_214,
        }))
    );

const dataOf = (bars: Bar[]): BarsData => ({
    bars,
    indicators: EMPTY_INDICATOR_RESULT,
});
const load = (
    bars: Bar[] | BarsData,
    timeframe: Timeframe,
    profile: MarketProfileId
) => {
    mockGetCachedBarsWithIndicators.mockResolvedValue(
        Array.isArray(bars) ? dataOf(bars) : bars
    );
    return loadBarsData('005930.KS', timeframe, undefined, async () => profile);
};

describe('loadBarsData: 분봉이 마감 전에 끝나는가', () => {
    beforeEach(() => {
        mockDetect.mockClear();
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2027-01-02T00:00:00Z'));
    });
    afterEach(() => vi.useRealTimers());

    it('한국 30분봉 실제 응답은 15:00에 끝나고 마감은 15:30이라고 읽는다', async () => {
        const data = await load(KR_RECORDED, '30Min', 'kr-equity');
        expect(data.earlySessionEnd).toEqual({
            timeZone: 'Asia/Seoul',
            lastBarEndMinute: 900,
            lastBarEndTime: '15:00',
            closeMinute: 930,
            closeTime: '15:30',
            closesDiffer: false,
            sessions: 5,
            finishedSessions: 5,
            closingPointLoaded: false,
        });
        expect(data.bars).toBe(KR_RECORDED);
    });

    it.each([
        ['마감까지 온 한국 분봉', 540, 930, 'Asia/Seoul', 'kr-equity', '30Min'],
        [
            '마감까지 온 미국 분봉',
            570,
            960,
            'America/New_York',
            'us-equity',
            '30Min',
        ],
        ['24시간 거래하는 코인', 540, 900, 'UTC', 'crypto', '30Min'],
        ['일봉', 540, 900, 'Asia/Seoul', 'kr-equity', '1Day'],
    ] as const)(
        '%s은 null이다',
        async (_label, open, close, zone, profile, timeframe) => {
            const data = await load(
                sessions(open, close, zone),
                timeframe,
                profile
            );
            expect(data.earlySessionEnd).toBeNull();
        }
    );

    it('같은 캐시 봉은 다시 읽어도 한 번만 판정하고, 새로 받은 봉은 다시 판정한다', async () => {
        const cached = dataOf(KR_RECORDED);
        const first = await load(cached, '30Min', 'kr-equity');
        const second = await load(cached, '30Min', 'kr-equity');
        expect(second.earlySessionEnd).toBe(first.earlySessionEnd);
        expect(mockDetect).toHaveBeenCalledTimes(1);

        await load(KR_RECORDED, '30Min', 'kr-equity');
        expect(mockDetect).toHaveBeenCalledTimes(2);
    });

    it('판정이 null인 봉도 다시 판정하지 않는다', async () => {
        const cached = dataOf(sessions(540, 930, 'Asia/Seoul'));
        await load(cached, '30Min', 'kr-equity');
        await load(cached, '30Min', 'kr-equity');
        expect(mockDetect).toHaveBeenCalledTimes(1);
    });

    it('직렬화해도 같은 값이고, 일봉 시드에는 필드가 없다', async () => {
        const data = await load(KR_RECORDED, '30Min', 'kr-equity');
        expect(JSON.parse(JSON.stringify(data.earlySessionEnd))).toEqual(
            data.earlySessionEnd
        );
        expect(toSeedBarsData(data)).not.toHaveProperty('earlySessionEnd');
    });
});
