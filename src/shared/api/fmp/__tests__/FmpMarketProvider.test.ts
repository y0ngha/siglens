vi.mock('@/shared/api/fmp/httpClient', () => ({
    fmpGet: vi.fn(),
}));

import { CRYPTO_SESSION } from '@y0ngha/siglens-core';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FmpMarketProvider } from '@/shared/api/fmp/FmpMarketProvider';
import { fmpGet } from '@/shared/api/fmp/httpClient';
import { MS_PER_SECOND, SECONDS_PER_DAY } from '@/shared/config/time';

const mockFmpGet = fmpGet as unknown as ReturnType<typeof vi.fn>;

function makeOhlcvBar(
    date: string,
    overrides?: Partial<{
        open: number;
        high: number;
        low: number;
        close: number;
        volume: number;
    }>
) {
    return {
        date,
        open: overrides?.open ?? 100,
        high: overrides?.high ?? 110,
        low: overrides?.low ?? 90,
        close: overrides?.close ?? 105,
        volume: overrides?.volume ?? 1000,
    };
}

function makeQuote(timestampSec: number) {
    return {
        price: 150,
        open: 145,
        dayHigh: 155,
        dayLow: 140,
        volume: 5000,
        timestamp: timestampSec,
        changePercentage: 1.5,
        name: 'Apple',
    };
}

describe('FmpMarketProvider', () => {
    const provider = new FmpMarketProvider();
    beforeEach(() => mockFmpGet.mockReset());

    it('maps intraday bars and reverses to ascending time', async () => {
        mockFmpGet.mockResolvedValueOnce([
            {
                date: '2024-01-15 09:30:00',
                open: 1,
                high: 2,
                low: 0.5,
                close: 1.5,
                volume: 100,
            },
        ]);
        const bars = await provider.getBars({
            symbol: 'AAPL',
            timeframe: '5Min',
        });
        expect(mockFmpGet).toHaveBeenCalledWith('historical-chart/5min', {
            symbol: 'AAPL',
        });
        expect(bars).toHaveLength(1);
        expect(bars[0]!.open).toBe(1);
    });

    it('returns null from getQuote when fmpGet throws', async () => {
        mockFmpGet.mockRejectedValueOnce(new Error('boom'));
        expect(await provider.getQuote('AAPL')).toBeNull();
    });

    it('getQuote: 빈 배열 응답 → null', async () => {
        mockFmpGet.mockResolvedValueOnce([]);
        expect(await provider.getQuote('AAPL')).toBeNull();
    });

    it('getQuote: 비배열 응답 → null', async () => {
        mockFmpGet.mockResolvedValueOnce({} as never);
        expect(await provider.getQuote('AAPL')).toBeNull();
    });

    it('maps a quote', async () => {
        mockFmpGet.mockResolvedValueOnce([
            {
                price: 10,
                open: 9,
                dayHigh: 11,
                dayLow: 8,
                volume: 5,
                timestamp: 1700000000,
                changePercentage: 1.2,
                name: 'Apple',
            },
        ]);
        const q = await provider.getQuote('AAPL');
        expect(q).toEqual({
            symbol: 'AAPL',
            price: 10,
            changesPercentage: 1.2,
            name: 'Apple',
            // core `MarketQuote.timestamp` — passed through
            // from the raw FMP row's own `timestamp` field.
            timestamp: 1700000000,
        });
    });

    it('getQuote: raw timestamp가 비유한값이면 timestamp 필드를 아예 싣지 않는다', async () => {
        mockFmpGet.mockResolvedValueOnce([
            {
                price: 10,
                open: 9,
                dayHigh: 11,
                dayLow: 8,
                volume: 5,
                timestamp: Number.NaN,
                changePercentage: 1.2,
                name: 'Apple',
            },
        ]);
        const q = await provider.getQuote('AAPL');
        expect(q).not.toHaveProperty('timestamp');
    });

    describe('getBars("1Day")', () => {
        it('happy path: EOD bars mapped + sorted ascending, UTC midnight time', async () => {
            // endDate provided → today-quote skipped
            mockFmpGet.mockResolvedValueOnce([
                makeOhlcvBar('2026-04-15'),
                makeOhlcvBar('2026-04-14'),
            ]);

            const bars = await provider.getBars({
                symbol: 'AAPL',
                timeframe: '1Day',
                before: '2026-04-16T00:00:00Z',
            });

            expect(mockFmpGet).toHaveBeenCalledTimes(1);
            expect(bars).toHaveLength(2);
            // ascending order (oldest first)
            expect(bars[0]!.time).toBeLessThan(bars[1]!.time);
            // UTC midnight assertion (TZ fix)
            expect(bars[0]!.time).toBe(Date.UTC(2026, 3, 14) / MS_PER_SECOND); // 2026-04-14
            expect(bars[1]!.time).toBe(Date.UTC(2026, 3, 15) / MS_PER_SECOND); // 2026-04-15
        });

        it('[1Week 집계 전제] 일봉 시각은 EOD 봉·오늘 봉 모두 time % 86400 === 0 (UTC 자정)', async () => {
            // core가 주봉을 일봉에서 집계할 때 ISO 주 버킷은 UTC 자정 시각에 의존한다(§3.2).
            // EOD 봉은 날짜 문자열, 오늘 봉은 ET 거래일에서 만든다 — 둘 다 자정이어야 한다.
            mockFmpGet
                .mockResolvedValueOnce([
                    makeOhlcvBar('2026-01-16'),
                    makeOhlcvBar('2026-01-15'),
                    makeOhlcvBar('2026-07-10'),
                ])
                .mockResolvedValueOnce([
                    makeQuote(Date.UTC(2026, 6, 15, 0, 30) / MS_PER_SECOND),
                ]);

            const bars = await provider.getBars({
                symbol: 'AAPL',
                timeframe: '1Day',
                from: '2026-01-01T00:00:00Z',
            });

            expect(bars.length).toBeGreaterThan(3);
            expect(bars.map(b => b.time % SECONDS_PER_DAY)).toEqual(
                bars.map(() => 0)
            );
        });

        it('today-quote MERGE: no endDate, EOD last bar older than today-quote → today bar appended last', async () => {
            // EOD returns one older bar; quote is from a later day
            const eodDateStr = '2026-04-14';
            // today quote timestamp is 2026-04-15T14:00:00Z
            const todayTimestampSec = Math.floor(
                Date.UTC(2026, 3, 15, 14, 0, 0) / MS_PER_SECOND
            );

            mockFmpGet
                .mockResolvedValueOnce([makeOhlcvBar(eodDateStr)])
                .mockResolvedValueOnce([makeQuote(todayTimestampSec)]);

            const bars = await provider.getBars({
                symbol: 'AAPL',
                timeframe: '1Day',
            });

            expect(bars).toHaveLength(2);
            // first bar is the EOD bar at UTC midnight of eodDateStr
            expect(bars[0]!.time).toBe(Date.UTC(2026, 3, 14) / MS_PER_SECOND);
            // last bar is the today-quote bar at UTC midnight of 2026-04-15
            expect(bars[1]!.time).toBe(Date.UTC(2026, 3, 15) / MS_PER_SECOND);
        });

        it('today-quote SKIP: last EOD bar.time >= today bar.time → not appended', async () => {
            // EOD's last bar is same day as the today-quote
            const sameDayStr = '2026-04-15';
            const todayTimestampSec = Math.floor(
                Date.UTC(2026, 3, 15, 14, 0, 0) / MS_PER_SECOND
            );

            mockFmpGet
                .mockResolvedValueOnce([makeOhlcvBar(sameDayStr)])
                .mockResolvedValueOnce([makeQuote(todayTimestampSec)]);

            const bars = await provider.getBars({
                symbol: 'AAPL',
                timeframe: '1Day',
            });

            // today-quote has same time as last EOD bar → not appended
            expect(bars).toHaveLength(1);
            expect(bars[0]!.time).toBe(Date.UTC(2026, 3, 15) / MS_PER_SECOND);
        });

        it('endDate provided → today-quote NOT requested (fmpGet called once for daily)', async () => {
            mockFmpGet.mockResolvedValueOnce([makeOhlcvBar('2026-04-14')]);

            await provider.getBars({
                symbol: 'AAPL',
                timeframe: '1Day',
                before: '2026-04-15T00:00:00Z',
            });

            // Only one fmpGet call (EOD); no second call for quote
            expect(mockFmpGet).toHaveBeenCalledTimes(1);
        });

        it('non-array response → [] returned', async () => {
            mockFmpGet.mockResolvedValueOnce({});

            const bars = await provider.getBars({
                symbol: 'AAPL',
                timeframe: '1Day',
            });

            expect(bars).toEqual([]);
        });

        it('getBars("1Day") with no endDate where quote fmpGet rejects → returns EOD bars (today-quote degrades gracefully)', async () => {
            mockFmpGet
                .mockResolvedValueOnce([makeOhlcvBar('2026-04-14')])
                .mockRejectedValueOnce(new Error('network error'));

            const bars = await provider.getBars({
                symbol: 'AAPL',
                timeframe: '1Day',
            });

            // Today-quote fetch failed → degrades to null, only EOD bars returned
            expect(bars).toHaveLength(1);
            expect(bars[0]!.time).toBe(Date.UTC(2026, 3, 14) / MS_PER_SECOND);
        });
    });

    describe('getBars(intraday)', () => {
        it('empty array → [] returned', async () => {
            mockFmpGet.mockResolvedValueOnce([]);

            const bars = await provider.getBars({
                symbol: 'AAPL',
                timeframe: '5Min',
            });

            expect(bars).toEqual([]);
        });

        it('non-array response → [] returned', async () => {
            mockFmpGet.mockResolvedValueOnce({});

            const bars = await provider.getBars({
                symbol: 'AAPL',
                timeframe: '15Min',
            });

            expect(bars).toEqual([]);
        });

        /**
         * DST-boundary test: one bar in EDT (UTC-4) and one in EST (UTC-5).
         * The 09:30 ET candle should map to different UTC seconds depending on
         * which timezone offset applies.
         *
         * EDT example:  2024-07-01 09:30:00 ET  → 2024-07-01 13:30:00 UTC
         * EST example:  2024-01-15 09:30:00 ET  → 2024-01-15 14:30:00 UTC
         *
         * Difference = 1 hour = 3600 seconds.
         */
        it('DST-boundary: EDT bar and EST bar at the same clock time have UTC offsets differing by 3600s', async () => {
            const edtBar = makeOhlcvBar('2024-07-01 09:30:00'); // summer → EDT (UTC-4)
            const estBar = makeOhlcvBar('2024-01-15 09:30:00'); // winter → EST (UTC-5)

            // FMP returns descending (newer first): edtBar (Jul) before estBar (Jan)
            mockFmpGet.mockResolvedValueOnce([edtBar, estBar]);

            const bars = await provider.getBars({
                symbol: 'AAPL',
                timeframe: '5Min',
            });

            expect(bars).toHaveLength(2);
            // after .toReversed(): ascending → estBar (Jan) first, edtBar (Jul) second
            const estTime = bars[0]!.time;
            const edtTime = bars[1]!.time;

            // EDT: 2024-07-01 09:30 ET = 13:30 UTC
            expect(edtTime).toBe(
                Math.floor(Date.UTC(2024, 6, 1, 13, 30, 0) / MS_PER_SECOND)
            );
            // EST: 2024-01-15 09:30 ET = 14:30 UTC
            expect(estTime).toBe(
                Math.floor(Date.UTC(2024, 0, 15, 14, 30, 0) / MS_PER_SECOND)
            );

            // The UTC offsets differ by exactly 3600 seconds (DST rule)
            expect(edtTime - estTime).toBe(
                Math.floor(
                    (Date.UTC(2024, 6, 1, 13, 30, 0) -
                        Date.UTC(2024, 0, 15, 14, 30, 0)) /
                        MS_PER_SECOND
                )
            );
        });
    });

    describe('getBars query construction', () => {
        it('getBars daily: from/before → from/to query (YYYY-MM-DD 10자리)', async () => {
            mockFmpGet.mockResolvedValueOnce([]);
            await provider.getBars({
                symbol: 'AAPL',
                timeframe: '1Day',
                from: '2026-04-14T00:00:00Z',
                before: '2026-04-16T00:00:00Z',
            });
            expect(mockFmpGet).toHaveBeenCalledWith(
                'historical-price-eod/full',
                expect.objectContaining({
                    symbol: 'AAPL',
                    from: '2026-04-14',
                    to: '2026-04-16',
                })
            );
        });

        it('getBars intraday: from/before → from/to query (YYYY-MM-DD 10자리)', async () => {
            mockFmpGet.mockResolvedValueOnce([]);
            await provider.getBars({
                symbol: 'AAPL',
                timeframe: '5Min',
                from: '2026-04-14T09:30:00Z',
                before: '2026-04-16T16:00:00Z',
            });
            expect(mockFmpGet).toHaveBeenCalledWith(
                'historical-chart/5min',
                expect.objectContaining({
                    symbol: 'AAPL',
                    from: '2026-04-14',
                    to: '2026-04-16',
                })
            );
        });
    });

    describe('getTodayBar', () => {
        it('returns OHLCV Bar built from /quote response', async () => {
            // timestamp = 2026-04-15T14:00:00Z → date = 2026-04-15 → UTC midnight
            const timestampSec = Math.floor(
                Date.UTC(2026, 3, 15, 14, 0, 0) / MS_PER_SECOND
            );
            mockFmpGet.mockResolvedValueOnce([
                {
                    price: 150,
                    open: 145,
                    dayHigh: 155,
                    dayLow: 140,
                    volume: 5000,
                    timestamp: timestampSec,
                    changePercentage: 1.5,
                    name: 'Apple',
                },
            ]);

            const bar = await provider.getTodayBar('AAPL');

            expect(mockFmpGet).toHaveBeenCalledWith('quote', {
                symbol: 'AAPL',
            });
            expect(bar).not.toBeNull();
            // time = UTC midnight of 2026-04-15
            expect(bar!.time).toBe(Date.UTC(2026, 3, 15) / MS_PER_SECOND);
            expect(bar!.open).toBe(145);
            expect(bar!.high).toBe(155);
            expect(bar!.low).toBe(140);
            expect(bar!.close).toBe(150);
            expect(bar!.volume).toBe(5000);
        });

        it('returns null when quote array is empty', async () => {
            mockFmpGet.mockResolvedValueOnce([]);
            expect(await provider.getTodayBar('AAPL')).toBeNull();
        });

        it('returns null when fmpGet rejects (network error)', async () => {
            mockFmpGet.mockRejectedValueOnce(new Error('network error'));
            expect(await provider.getTodayBar('AAPL')).toBeNull();
        });

        it('returns null when fmpGet returns non-array', async () => {
            mockFmpGet.mockResolvedValueOnce({});
            expect(await provider.getTodayBar('AAPL')).toBeNull();
        });

        it('[tz] after-hours winter trade (19:30 EST = 2026-01-15T00:30:00Z) → bar dated 2026-01-15 (ET trading day), NOT 2026-01-16', async () => {
            /**
             * Regression guard for the ET timezone bug:
             * UTC toISOString() crosses midnight after ~19:00 EST in winter.
             * A trade at 19:30 EST = 00:30 UTC next day → old code dated the bar +1 day.
             *
             * Fix: shift by ET offset before extracting the date.
             * 2026-01-15 19:30 EST = 2026-01-16T00:30:00Z (UTC).
             * ET offset at this instant = EST = -5.
             * Shifted: 2026-01-16T00:30:00Z + (-5h) → 2026-01-15T19:30:00 ET (same day).
             * Date extracted from shifted instant = 2026-01-15 ✓
             */
            /** timestamp in seconds: 2026-01-16T00:30:00Z */
            const timestampSec = Math.floor(
                Date.UTC(2026, 0, 16, 0, 30, 0) / MS_PER_SECOND
            );
            mockFmpGet.mockResolvedValueOnce([
                {
                    price: 200,
                    open: 195,
                    dayHigh: 205,
                    dayLow: 190,
                    volume: 3000,
                    timestamp: timestampSec,
                    changePercentage: 0.5,
                    name: 'Apple',
                },
            ]);

            const result = await provider.getTodayBar('AAPL');

            expect(result).not.toBeNull();
            // Must be UTC midnight of 2026-01-15 (the ET trading day)
            expect(result!.time).toBe(Date.UTC(2026, 0, 15) / MS_PER_SECOND);
            // Must NOT be 2026-01-16
            expect(result!.time).not.toBe(
                Date.UTC(2026, 0, 16) / MS_PER_SECOND
            );
        });

        it('[tz] regular-hours trade (14:00 EST winter) → bar dated correctly (no off-by-one)', async () => {
            // 2026-01-15 14:00 EST = 2026-01-15T19:00:00Z (UTC, before midnight → no bug)
            const timestampSec = Math.floor(
                Date.UTC(2026, 0, 15, 19, 0, 0) / MS_PER_SECOND
            );
            mockFmpGet.mockResolvedValueOnce([
                {
                    price: 200,
                    open: 195,
                    dayHigh: 205,
                    dayLow: 190,
                    volume: 3000,
                    timestamp: timestampSec,
                    changePercentage: 0.5,
                    name: 'Apple',
                },
            ]);

            const result = await provider.getTodayBar('AAPL');

            expect(result).not.toBeNull();
            // ET and UTC agree: 2026-01-15
            expect(result!.time).toBe(Date.UTC(2026, 0, 15) / MS_PER_SECOND);
        });

        it('[tz] after-hours summer trade (20:30 EDT = 2026-07-15T00:30:00Z) → bar dated 2026-07-15 (ET trading day), NOT 2026-07-16', async () => {
            /**
             * Summer (EDT = UTC-4): midnight UTC = 20:00 EDT.
             * A trade at 20:30 EDT = 2026-07-16T00:30:00Z (UTC).
             * Shifted by ET offset (-4): 2026-07-15T20:30:00 EDT → date 2026-07-15 ✓
             */
            const timestampSec = Math.floor(
                Date.UTC(2026, 6, 16, 0, 30, 0) / MS_PER_SECOND
            );
            mockFmpGet.mockResolvedValueOnce([
                {
                    price: 200,
                    open: 195,
                    dayHigh: 205,
                    dayLow: 190,
                    volume: 3000,
                    timestamp: timestampSec,
                    changePercentage: 0.5,
                    name: 'Apple',
                },
            ]);

            const result = await provider.getTodayBar('AAPL');

            expect(result).not.toBeNull();
            expect(result!.time).toBe(Date.UTC(2026, 6, 15) / MS_PER_SECOND);
            expect(result!.time).not.toBe(
                Date.UTC(2026, 6, 16) / MS_PER_SECOND
            );
        });
    });

    describe('getQuoteSnapshot', () => {
        const timestampSec = Math.floor(
            Date.UTC(2026, 3, 15, 14, 0, 0) / MS_PER_SECOND
        );

        it('/quote 한 번으로 시세와 오늘 봉을 함께 만든다', async () => {
            mockFmpGet.mockResolvedValueOnce([makeQuote(timestampSec)]);

            const snapshot = await provider.getQuoteSnapshot('AAPL');

            expect(mockFmpGet).toHaveBeenCalledTimes(1);
            expect(mockFmpGet).toHaveBeenCalledWith('quote', {
                symbol: 'AAPL',
            });
            expect(snapshot.quote).toMatchObject({
                symbol: 'AAPL',
                price: 150,
                timestamp: timestampSec,
            });
            expect(snapshot.todayBar).toEqual({
                time: Date.UTC(2026, 3, 15) / MS_PER_SECOND,
                open: 145,
                high: 155,
                low: 140,
                close: 150,
                volume: 5000,
            });
        });

        it('getQuote·getTodayBar는 각각 같은 스냅샷의 한 쪽을 돌려준다', async () => {
            mockFmpGet.mockResolvedValue([makeQuote(timestampSec)]);

            expect((await provider.getQuote('AAPL'))?.price).toBe(150);
            expect((await provider.getTodayBar('AAPL'))?.close).toBe(150);
        });

        it.each([
            ['빈 배열', [] as unknown],
            ['비배열', {} as unknown],
        ])('%s 응답은 둘 다 null', async (_label, response) => {
            mockFmpGet.mockResolvedValueOnce(response);
            expect(await provider.getQuoteSnapshot('AAPL')).toEqual({
                quote: null,
                todayBar: null,
            });
        });

        it('fmpGet 예외는 던지지 않고 둘 다 null로 degrade', async () => {
            mockFmpGet.mockRejectedValueOnce(new Error('network error'));
            expect(await provider.getQuoteSnapshot('AAPL')).toEqual({
                quote: null,
                todayBar: null,
            });
        });

        it('봉 날짜 매핑이 던져도(비정상 timestamp) 시세는 살린다', async () => {
            mockFmpGet.mockResolvedValueOnce([makeQuote(Number.NaN)]);
            const snapshot = await provider.getQuoteSnapshot('AAPL');
            expect(snapshot.todayBar).toBeNull();
            expect(snapshot.quote).toMatchObject({ price: 150 });
        });
    });
});

describe('FmpMarketProvider — 라이브 일봉 거래일 가드', () => {
    const provider = new FmpMarketProvider();
    const epoch = (iso: string): number => Date.parse(iso) / MS_PER_SECOND;
    const utcDay = (isoDate: string): number => epoch(`${isoDate}T00:00:00Z`);
    let warn: ReturnType<typeof vi.spyOn>;

    /** EOD 행과 quote 행을 엔드포인트 이름으로 돌려준다(호출 순서에 기대지 않는다). */
    function mockEndpoints(eodDates: string[], quoteTimestamp: number) {
        mockFmpGet.mockImplementation(async (path: string) =>
            path === 'quote'
                ? [makeQuote(quoteTimestamp)]
                : eodDates.map(date => makeOhlcvBar(date))
        );
    }

    beforeEach(() => {
        mockFmpGet.mockReset();
        vi.useFakeTimers({ toFake: ['Date'] });
        warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    });
    afterEach(() => {
        vi.useRealTimers();
        warn.mockRestore();
    });

    it('일요일 21:30 ET 체결 timestamp의 quote 봉은 이력에 붙이지 않는다', async () => {
        vi.setSystemTime(new Date('2026-11-30T02:35:00Z'));
        mockEndpoints(['2026-11-27'], epoch('2026-11-30T02:30:00Z'));

        const bars = await provider.getBars({
            symbol: 'AAPL',
            timeframe: '1Day',
        });

        expect(bars.map(b => b.time)).toEqual([utcDay('2026-11-27')]);
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('live daily bar dropped'),
            'AAPL',
            'non-trading-day',
            '2026-11-29'
        );
    });

    it('조회 시점 ET 날짜보다 뒤 날짜의 quote 봉은 붙이지 않는다', async () => {
        vi.setSystemTime(new Date('2026-12-02T03:00:00Z')); // Tue 22:00 EST
        mockEndpoints(['2026-12-01'], epoch('2026-12-02T15:00:00Z'));

        const bars = await provider.getBars({
            symbol: 'AAPL',
            timeframe: '1Day',
        });

        expect(bars.map(b => b.time)).toEqual([utcDay('2026-12-01')]);
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('live daily bar dropped'),
            'AAPL',
            'future-date',
            '2026-12-02'
        );
    });

    it('NYSE 휴장일 날짜의 quote 봉은 붙이지 않고 getTodayBar도 null이다', async () => {
        vi.setSystemTime(new Date('2026-11-27T15:00:00Z'));
        mockEndpoints(['2026-11-25'], epoch('2026-11-26T16:00:00Z'));

        const bars = await provider.getBars({
            symbol: 'AAPL',
            timeframe: '1Day',
        });
        expect(bars.map(b => b.time)).toEqual([utcDay('2026-11-25')]);
        expect(await provider.getTodayBar('AAPL')).toBeNull();
    });

    it('평일 장중 quote 봉은 그대로 붙이고 로그를 남기지 않는다', async () => {
        vi.setSystemTime(new Date('2026-12-01T15:00:00Z'));
        mockEndpoints(['2026-11-30'], epoch('2026-12-01T15:00:00Z'));

        const bars = await provider.getBars({
            symbol: 'AAPL',
            timeframe: '1Day',
        });

        expect(bars.map(b => b.time)).toEqual([
            utcDay('2026-11-30'),
            utcDay('2026-12-01'),
        ]);
        expect(warn).not.toHaveBeenCalled();
    });

    it('EOD 행은 날짜가 주말·휴장일이어도 건드리지 않는다(quote 봉만 거른다)', async () => {
        vi.setSystemTime(new Date('2026-12-01T15:00:00Z'));
        mockEndpoints(
            ['2026-11-30', '2026-11-29', '2026-11-26'], // FMP는 최신순
            epoch('2026-12-01T15:00:00Z')
        );

        const bars = await provider.getBars({
            symbol: 'AAPL',
            timeframe: '1Day',
        });

        expect(bars.map(b => b.time)).toEqual([
            utcDay('2026-11-26'),
            utcDay('2026-11-29'),
            utcDay('2026-11-30'),
            utcDay('2026-12-01'),
        ]);
    });

    it('quote 봉이 걸러져도 스냅샷의 시세는 그대로 돌려준다', async () => {
        vi.setSystemTime(new Date('2026-11-30T02:35:00Z'));
        mockEndpoints([], epoch('2026-11-30T02:30:00Z'));

        const snapshot = await provider.getQuoteSnapshot('AAPL');

        expect(snapshot.quote?.price).toBe(150);
        expect(snapshot.todayBar).toBeNull();
    });

    it('getQuote는 봉을 만들지 않아 휴장일 시세에도 경고를 남기지 않는다', async () => {
        vi.setSystemTime(new Date('2026-12-26T15:00:00Z')); // 토요일
        mockEndpoints([], epoch('2026-12-26T15:00:00Z'));

        const quote = await provider.getQuote('GCUSD');

        expect(quote?.price).toBe(150);
        expect(warn).not.toHaveBeenCalled();
    });

    it('before가 있는 요청은 quote를 부르지 않아 가드가 개입하지 않는다', async () => {
        vi.setSystemTime(new Date('2026-11-30T02:35:00Z'));
        mockEndpoints(['2026-11-29'], epoch('2026-11-30T02:30:00Z'));

        const bars = await provider.getBars({
            symbol: 'AAPL',
            timeframe: '1Day',
            before: '2026-12-01T00:00:00Z',
        });

        expect(bars.map(b => b.time)).toEqual([utcDay('2026-11-29')]);
        expect(warn).not.toHaveBeenCalled();
    });
});

describe('FmpMarketProvider — 크립토(24시간) 오늘 봉', () => {
    const provider = new FmpMarketProvider(CRYPTO_SESSION);
    const epoch = (iso: string): number => Date.parse(iso) / MS_PER_SECOND;
    let warn: ReturnType<typeof vi.spyOn>;

    /** 지금 시각에 체결된 quote와 주어진 EOD 행으로 BTCUSD 일봉을 받아 봉 날짜만 돌려준다. */
    async function dailyBarDates(
        now: string,
        eodDates: string[]
    ): Promise<string[]> {
        vi.setSystemTime(new Date(now));
        mockFmpGet.mockImplementation(async (path: string) =>
            path === 'quote'
                ? [makeQuote(epoch(now))]
                : eodDates.map(date => makeOhlcvBar(date))
        );
        const bars = await provider.getBars({
            symbol: 'BTCUSD',
            timeframe: '1Day',
        });
        return bars.map(b =>
            new Date(b.time * MS_PER_SECOND).toISOString().slice(0, 10)
        );
    }

    beforeEach(() => {
        mockFmpGet.mockReset();
        vi.useFakeTimers({ toFake: ['Date'] });
        warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    });
    afterEach(() => {
        vi.useRealTimers();
        warn.mockRestore();
    });

    it('토요일에도 오늘 봉을 이력 끝에 붙인다', async () => {
        expect(
            await dailyBarDates('2026-12-19T15:00:00Z', [
                '2026-12-18',
                '2026-12-17',
            ])
        ).toEqual(['2026-12-17', '2026-12-18', '2026-12-19']);
        expect(warn).not.toHaveBeenCalled();
    });

    it('미국 휴장일(성탄절)에도 오늘 봉을 이력 끝에 붙인다', async () => {
        expect(
            await dailyBarDates('2026-12-25T15:00:00Z', ['2026-12-24'])
        ).toEqual(['2026-12-24', '2026-12-25']);
        expect(warn).not.toHaveBeenCalled();
    });

    it('UTC 자정 직후(미 동부로는 아직 전날)의 체결은 새 UTC 날짜의 봉이 된다', async () => {
        // 2026-12-30T00:10Z = 12-29 19:10 EST
        expect(
            await dailyBarDates('2026-12-30T00:10:00Z', ['2026-12-29'])
        ).toEqual(['2026-12-29', '2026-12-30']);
    });

    it('UTC 자정 직전의 체결은 그날 봉으로 남는다', async () => {
        expect(
            await dailyBarDates('2026-12-29T23:59:00Z', ['2026-12-28'])
        ).toEqual(['2026-12-28', '2026-12-29']);
    });

    it('EOD 이력에 오늘(UTC) 행이 이미 있으면 겹쳐 붙이지 않는다', async () => {
        expect(
            await dailyBarDates('2026-12-26T02:00:00Z', [
                '2026-12-26',
                '2026-12-25',
            ])
        ).toEqual(['2026-12-25', '2026-12-26']);
    });
});
