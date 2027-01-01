const { chart } = vi.hoisted(() => ({ chart: vi.fn() }));
vi.mock('yahoo-finance2', () => ({
    default: class {
        chart = chart;
    },
}));

import type { Bar } from '@y0ngha/siglens-core';
import { alignLiveTail } from '../yahooLiveTail';
import { YahooMarketProvider } from '../YahooMarketProvider';
import fixture5m from './fixtures/krIntraday5mAfterClose.json';
import fixture15m from './fixtures/krIntraday15mAfterClose.json';
import recorded30m from './fixtures/krIntraday30mAfterClose.json';
import fixture60m from './fixtures/krIntraday60mAfterClose.json';

/**
 * `005930.KS` 분봉의 실제 응답(2027-01-01 기록, 한국 휴장일). 마지막 세션(2026-12-30)이 끝나고 한참 뒤의 모양이다.
 * 장중과 마감 몇 분 뒤의 응답은 아직 기록하지 못했다.
 *
 * 30분봉은 다음 날(2027-01-02) 다섯 세션을 한 번에 기록했다. 다른 주기와 견주는 아래 표에는 마지막 세션만 쓴다.
 */
const SESSION_DATE = '2026-12-30';
const OFFICIAL_CLOSE = 176100;
const fixture30m = {
    ...recorded30m,
    quotes: recorded30m.quotes.filter(({ date }) =>
        date.startsWith(SESSION_DATE)
    ),
};
const kst = (time: string): number =>
    Date.parse(`${SESSION_DATE}T${time}+09:00`) / 1000;

const CASES = [
    {
        timeframe: '5Min',
        seconds: 300,
        fixture: fixture5m,
        recorded: 73,
        last: {
            time: kst('14:55:00'),
            open: 175800,
            high: 176100,
            low: 175700,
            close: OFFICIAL_CLOSE,
            volume: 147423,
        },
    },
    {
        timeframe: '15Min',
        seconds: 900,
        fixture: fixture15m,
        recorded: 25,
        last: {
            time: kst('14:45:00'),
            open: 175700,
            high: 176100,
            low: 175500,
            close: OFFICIAL_CLOSE,
            volume: 461854,
        },
    },
    {
        timeframe: '30Min',
        seconds: 1800,
        fixture: fixture30m,
        recorded: 13,
        last: {
            time: kst('14:30:00'),
            open: 175900,
            high: 176100,
            low: 175500,
            close: OFFICIAL_CLOSE,
            volume: 747089,
        },
    },
    {
        timeframe: '1Hour',
        seconds: 3600,
        fixture: fixture60m,
        recorded: 7,
        last: {
            time: kst('14:00:00'),
            open: 175300,
            high: 176200,
            low: 175200,
            close: OFFICIAL_CLOSE,
            volume: 1227456,
        },
    },
] as const;

describe.each(CASES)(
    '마감 뒤 한국 분봉 응답 — $timeframe',
    ({ timeframe, seconds, fixture, recorded, last }) => {
        const raw: Bar[] = fixture.quotes.map(({ date, ...ohlcv }) => ({
            time: Date.parse(date) / 1000,
            ...ohlcv,
        }));

        it('기록한 응답은 15:00:00에 찍힌 납작한 종가 점으로 끝난다', () => {
            expect(raw).toHaveLength(recorded);
            expect(raw.at(-1)).toEqual({
                time: kst('15:00:00'),
                open: OFFICIAL_CLOSE,
                high: OFFICIAL_CLOSE,
                low: OFFICIAL_CLOSE,
                close: OFFICIAL_CLOSE,
                volume: 0,
            });
            expect(fixture.meta.regularMarketPrice).toBe(OFFICIAL_CLOSE);
        });

        it('alignLiveTail은 종가 점을 그날 마지막 봉에 합친다', () => {
            expect(alignLiveTail(raw, seconds)).toEqual([
                ...raw.slice(0, -2),
                last,
            ]);
        });

        it('종가 점이 체결 시각(15:30:15)에 찍혀 와도 결과가 같다', () => {
            const offGrid = raw.map((bar, index) =>
                index === raw.length - 1
                    ? { ...bar, time: kst('15:30:15') }
                    : bar
            );

            expect(alignLiveTail(offGrid, seconds)).toEqual(
                alignLiveTail(raw, seconds)
            );
        });

        it('getBars는 09:00부터 마지막 봉까지, 공식 종가로 끝나는 봉을 준다', async () => {
            chart.mockResolvedValue({
                ...fixture,
                quotes: fixture.quotes.map(quote => ({
                    ...quote,
                    date: new Date(quote.date),
                })),
            });

            const bars = await new YahooMarketProvider().getBars({
                symbol: '005930.KS',
                timeframe,
                from: SESSION_DATE,
            });

            expect(bars).toHaveLength(recorded - 1);
            expect(bars[0]?.time).toBe(kst('09:00:00'));
            expect(bars.at(-1)).toEqual(last);
        });
    }
);

it('30분봉은 기록한 다섯 세션 모두 마지막 봉이 14:30에 시작한다', () => {
    const bars = alignLiveTail(
        recorded30m.quotes.map(({ date, ...ohlcv }) => ({
            time: Date.parse(date) / 1000,
            ...ohlcv,
        })),
        1800
    );
    const lastBarOf = new Map(
        bars.map(({ time }) => {
            // 한국 정규장은 UTC로도 같은 날짜다.
            const iso = new Date(time * 1000).toISOString();
            return [iso.slice(0, 10), iso.slice(11, 16)];
        })
    );
    expect([...lastBarOf]).toEqual([
        ['2026-12-23', '05:30'],
        ['2026-12-24', '05:30'],
        ['2026-12-28', '05:30'],
        ['2026-12-29', '05:30'],
        ['2026-12-30', '05:30'],
    ]);
});
