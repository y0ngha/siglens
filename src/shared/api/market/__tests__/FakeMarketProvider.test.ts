import {
    fetchBarsWithIndicators,
    type GetBarsOptions,
} from '@y0ngha/siglens-core';
import { afterEach, describe, it, expect, vi } from 'vitest';
import {
    FakeMarketProvider,
    rebaseFixtureBars,
} from '@/shared/api/market/FakeMarketProvider';
import {
    MS_PER_SECOND,
    SECONDS_PER_DAY,
    SECONDS_PER_YEAR,
} from '@/shared/config/time';
import { defined } from '@/shared/test-utils/defined';
import bars from '@e2e/fixtures/bars.json';

describe('FakeMarketProvider', () => {
    const provider = new FakeMarketProvider();
    const options: GetBarsOptions = { symbol: 'AAPL', timeframe: '1Day' };

    describe('getBars', () => {
        afterEach(() => {
            vi.useRealTimers();
        });

        it('fixture의 값(OHLCV)과 봉 간격은 그대로 두고 날짜만 옮긴다', async () => {
            const result = await provider.getBars(options);

            expect(result).toHaveLength(bars.length);
            const offset = result[0].time - bars[0].time;
            expect(result).toEqual(
                bars.map(bar => ({ ...bar, time: bar.time + offset }))
            );
        });

        it('마지막 봉은 실행 시점보다 1년(최대 1주 더) 전이고 요일은 fixture와 같다', () => {
            const nowMs = Date.UTC(2026, 11, 10, 6, 50);
            const nowSec = nowMs / MS_PER_SECOND;

            const last = defined(rebaseFixtureBars(bars, nowMs).at(-1));

            const ageSec = nowSec - last.time;
            // 주 단위로만 옮기므로(최대 7일) + 그날 자정 이후 흐른 시간(1일 미만) = 1년 + 8일 미만.
            expect(ageSec).toBeGreaterThanOrEqual(SECONDS_PER_YEAR);
            expect(ageSec).toBeLessThan(SECONDS_PER_YEAR + 8 * SECONDS_PER_DAY);
            expect(new Date(last.time * MS_PER_SECOND).getUTCDay()).toBe(
                new Date(defined(bars.at(-1)).time * MS_PER_SECOND).getUTCDay()
            );
        });

        // 회귀: 고정 날짜 fixture는 core의 일봉 조회 창(2년)을 넘긴 날부터 통째로 걸러져
        // 가격이 필요한 e2e 화면이 날짜만으로 깨졌다(2026-12-08부터).
        it.each([
            '2026-12-05T12:00:00Z',
            '2026-12-10T06:50:00Z',
            '2030-06-01T00:00:00Z',
        ])('%s에도 core가 봉을 걸러 내지 않는다', async now => {
            vi.useFakeTimers({ toFake: ['Date'] });
            vi.setSystemTime(new Date(now));

            const data = await fetchBarsWithIndicators(
                provider,
                'AAPL',
                '1Day'
            );

            expect(data.bars).toHaveLength(bars.length);
        });

        it('빈 fixture는 빈 배열이다', () => {
            expect(rebaseFixtureBars([], Date.now())).toEqual([]);
        });
    });

    describe('getQuote', () => {
        it('마지막 bar의 close를 price로 하는 quote를 반환한다', async () => {
            const lastClose = bars.at(-1)!.close;

            const quote = await provider.getQuote('AAPL');

            expect(quote).toEqual({
                symbol: 'AAPL',
                price: lastClose,
                changesPercentage: 1.23,
                name: 'AAPL',
            });
        });

        it('symbol 인자를 symbol/name 양쪽에 반영한다', async () => {
            const quote = await provider.getQuote('TSLA');

            expect(quote?.symbol).toBe('TSLA');
            expect(quote?.name).toBe('TSLA');
        });
    });
});
