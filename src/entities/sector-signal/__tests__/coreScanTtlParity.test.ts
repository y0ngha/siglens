import {
    getSectorSignals,
    type Bar,
    type DashboardTimeframe,
    type MarketDataProvider,
} from '@y0ngha/siglens-core';
import { SECONDS_PER_DAY } from '@/shared/config/time';
import { CORE_SCAN_TTL_SECONDS } from '../api/sectorSignalsCache';

const DECLINE_BARS = 100;
const BAR_COUNT = 120;

/** 길게 내린 뒤 급히 오르는 봉 — core는 신호가 하나도 없는 스캔을 저장하지 않으므로 신호가 잡혀야 한다. */
const BARS: Bar[] = Array.from({ length: BAR_COUNT }, (_, index) => {
    const price =
        index < DECLINE_BARS
            ? 300 - index * 2
            : 100 + (index - DECLINE_BARS) * 12;
    return {
        time: (20_000 + index) * SECONDS_PER_DAY,
        open: price,
        high: price + 1,
        low: price - 1,
        close: price,
        volume: 1000,
    };
});

const provider: MarketDataProvider = {
    getBars: async () => BARS,
    getQuote: async () => null,
};

const TIMEFRAMES = Object.keys(CORE_SCAN_TTL_SECONDS) as DashboardTimeframe[];

/** 설치된 core가 스캔을 저장할 때 캐시에 실제로 넘기는 TTL과 옮겨 적은 값을 대조한다. */
describe('CORE_SCAN_TTL_SECONDS — 설치된 core와의 일치', () => {
    it.each(TIMEFRAMES)('%s', async timeframe => {
        const set = vi.fn(async () => undefined);

        await getSectorSignals(
            provider,
            [{ symbol: 'TEST', koreanName: '시험', sectorSymbol: 'XLK' }],
            timeframe,
            new Date(),
            { cache: { get: async () => null, set, delete: async () => {} } }
        );

        expect(set.mock.calls).toEqual([
            [
                expect.any(String),
                expect.objectContaining({ stocks: [expect.anything()] }),
                CORE_SCAN_TTL_SECONDS[timeframe],
            ],
        ]);
    });
});
