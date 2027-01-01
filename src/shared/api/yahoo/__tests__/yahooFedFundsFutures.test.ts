vi.mock('server-only', () => ({}));

const chartMock = vi.hoisted(() => vi.fn());
vi.mock('@/shared/api/yahoo/createYahooClient', () => ({
    getYahooClient: () => ({ chart: chartMock }),
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MS_PER_DAY } from '@/shared/config/time';
import {
    FED_FUNDS_FUTURES_MONTHS,
    fedFundsContractSpecs,
    getFedFundsFuturesCurve,
    mapFedFundsChart,
} from '../yahooFedFundsFutures';
import zqF27Chart from './fixtures/zqF27Chart.json';
import zqF27ChartNoBars from './fixtures/zqF27ChartNoBars.json';
import zqF27ChartTwoWeeks from './fixtures/zqF27ChartTwoWeeks.json';

/** 2026-12-10 11:10 UTC — 실응답을 받은 시각. */
const NOW = new Date('2026-12-10T11:10:00Z');
/** CME 선물의 바뀐 응답을 받은 날. */
const CME_NOW = new Date('2027-01-01T12:00:00Z');
const daysBefore = (days: number) =>
    new Date(CME_NOW.getTime() - days * MS_PER_DAY).toISOString();

beforeEach(() => {
    chartMock.mockReset();
});

afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe('fedFundsContractSpecs', () => {
    it('이번 달부터 13개월의 명시 월물 심볼을 만든다(연 경계 포함)', () => {
        const specs = fedFundsContractSpecs(NOW);

        expect(FED_FUNDS_FUTURES_MONTHS).toBe(13);
        expect(specs).toHaveLength(13);
        expect(specs.map(spec => spec.symbol)).toEqual([
            'ZQZ26.CBT',
            'ZQF27.CBT',
            'ZQG27.CBT',
            'ZQH27.CBT',
            'ZQJ27.CBT',
            'ZQK27.CBT',
            'ZQM27.CBT',
            'ZQN27.CBT',
            'ZQQ27.CBT',
            'ZQU27.CBT',
            'ZQV27.CBT',
            'ZQX27.CBT',
            'ZQZ27.CBT',
        ]);
        expect(specs.map(spec => spec.month).slice(0, 3)).toEqual([
            '2026-12',
            '2027-01',
            '2027-02',
        ]);
    });

    it('1월 시작이면 같은 해 12월까지다', () => {
        const specs = fedFundsContractSpecs(
            new Date('2027-01-15T00:00:00Z'),
            12
        );

        expect(specs[0]).toEqual({ symbol: 'ZQF27.CBT', month: '2027-01' });
        expect(specs.at(-1)).toEqual({ symbol: 'ZQZ27.CBT', month: '2027-12' });
    });
});

describe('mapFedFundsChart (ZQF27.CBT 2026-12-10 실응답)', () => {
    const spec = { symbol: 'ZQF27.CBT', month: '2027-01' };
    const map = (raw: unknown) =>
        mapFedFundsChart(spec, raw, NOW)?.contract ?? null;

    it('마지막 봉 종가(부동소수 잡음 제거)·거래량·시세 시각을 싣는다', () => {
        expect(map(zqF27Chart)).toEqual({
            symbol: 'ZQF27.CBT',
            month: '2027-01',
            price: 95.835,
            volume: 7184,
            asOf: '2026-12-10T11:08:59.000Z',
        });
    });

    it('객체가 아닌 봉은 건너뛰고 나머지 봉을 쓴다', () => {
        expect(
            map({
                ...zqF27Chart,
                quotes: [null, ...zqF27Chart.quotes, null, 'x'],
            })
        ).toMatchObject({ price: 95.835, volume: 7184 });
    });

    it('종가가 없는 마지막 봉은 건너뛰고 직전 봉을 쓴다', () => {
        const withEmptyTail = {
            ...zqF27Chart,
            quotes: [
                ...zqF27Chart.quotes,
                { date: '2026-12-11T05:00:00.000Z', close: null, volume: null },
            ],
        };

        expect(map(withEmptyTail)?.price).toBe(95.835);
    });

    it('봉도 시세도 없거나 모양이 다르면 null이다', () => {
        expect(map({ meta: {}, quotes: [] })).toBeNull();
        expect(map({ quotes: [] })).toBeNull();
        expect(map({ meta: {} })).toBeNull();
        expect(map(null)).toBeNull();
    });

    it('시세 시각이 없으면 마지막 봉의 시각을 쓰고, 그것도 없으면 null이다', () => {
        const bar = { close: 95.5, volume: 10 };

        expect(
            map({
                quotes: [{ ...bar, date: '2026-12-09T05:00:00.000Z' }],
            })?.asOf
        ).toBe('2026-12-09T05:00:00.000Z');
        expect(map({ quotes: [bar] })).toBeNull();
    });
});

describe('mapFedFundsChart (ZQF27.CBT 2027-01-01 실응답, CME 선물)', () => {
    const spec = { symbol: 'ZQF27.CBT', month: '2027-01' };
    const map = (raw: unknown) =>
        mapFedFundsChart(spec, raw, CME_NOW)?.contract ?? null;
    const noBarsWith = (meta: Record<string, unknown>) => ({
        ...zqF27ChartNoBars,
        meta: { ...zqF27ChartNoBars.meta, ...meta },
    });

    it('2주 창: 시세가 아니라 마지막 봉 종가를 반올림해 쓰고 시각은 시세 시각이다', () => {
        expect(map(zqF27ChartTwoWeeks)).toEqual({
            symbol: 'ZQF27.CBT',
            month: '2027-01',
            price: 95.835,
            volume: 51155,
            asOf: '2026-12-31T21:58:59.000Z',
        });
    });

    it('봉이 없으면 같은 응답의 시세와 그 시각을 쓰고 거래량은 null이다', () => {
        expect(map(zqF27ChartNoBars)).toEqual({
            symbol: 'ZQF27.CBT',
            month: '2027-01',
            price: 95.83,
            volume: null,
            asOf: '2026-12-31T21:58:59.000Z',
        });
    });

    it('종가가 빈 봉만 있어도 시세를 쓴다', () => {
        expect(
            map({
                ...zqF27ChartNoBars,
                quotes: [
                    {
                        date: '2026-12-31T05:00:00.000Z',
                        close: null,
                        volume: 3,
                    },
                ],
            })
        ).toMatchObject({ price: 95.83, volume: null });
    });

    it('시세 가격도 봉 종가처럼 반올림한다', () => {
        expect(
            map(noBarsWith({ regularMarketPrice: 95.83499908447266 }))?.price
        ).toBe(95.835);
    });

    it.each([
        ['가격 없음', { regularMarketPrice: undefined }],
        ['가격 0', { regularMarketPrice: 0 }],
        ['음수 가격', { regularMarketPrice: -1 }],
        ['시각 없음', { regularMarketTime: undefined }],
    ])('봉이 없고 %s이면 null이다', (_, meta) => {
        expect(map(noBarsWith(meta))).toBeNull();
    });

    it('가격을 읽은 곳을 알린다', () => {
        expect(
            mapFedFundsChart(spec, zqF27ChartTwoWeeks, CME_NOW)?.source
        ).toBe('bar');
        expect(mapFedFundsChart(spec, zqF27ChartNoBars, CME_NOW)?.source).toBe(
            'quote'
        );
    });

    it('종가가 13일 전 것뿐이면 시세 시각이 오늘이어도 null이다', () => {
        const raw = {
            ...noBarsWith({ regularMarketTime: CME_NOW.toISOString() }),
            quotes: [{ date: daysBefore(13), close: 95.5, volume: 10 }],
        };

        expect(mapFedFundsChart(spec, raw, CME_NOW)).toBeNull();
    });

    it('봉이 없고 시세 시각이 한 달 전이면 null이다', () => {
        const raw = noBarsWith({ regularMarketTime: daysBefore(30) });

        expect(mapFedFundsChart(spec, raw, CME_NOW)).toBeNull();
    });

    it.each([
        [
            '봉',
            {
                ...zqF27ChartNoBars,
                quotes: [{ date: daysBefore(7), close: 95.5 }],
            },
            95.5,
        ],
        ['시세', noBarsWith({ regularMarketTime: daysBefore(7) }), 95.83],
    ])(
        '%s의 가격은 정확히 7일 전까지 쓰고 1초라도 넘으면 null이다',
        (_, raw, price) => {
            expect(map(raw)?.price).toBe(price);
            expect(
                mapFedFundsChart(spec, raw, new Date(CME_NOW.getTime() + 1000))
            ).toBeNull();
        }
    );

    it('마지막 봉의 날짜를 모르면 시세 시각이 있어도 null이다', () => {
        expect(
            map({ ...zqF27ChartNoBars, quotes: [{ close: 95.5 }] })
        ).toBeNull();
    });
});

describe('getFedFundsFuturesCurve', () => {
    it('월물마다 chart()만 호출한다(quote 금지) — 14일 창, 일봉', async () => {
        chartMock.mockResolvedValue(zqF27Chart);

        const result = await getFedFundsFuturesCurve(2, NOW);

        expect(result.ok).toBe(true);
        expect(chartMock).toHaveBeenCalledTimes(2);
        expect(chartMock).toHaveBeenCalledWith(
            'ZQZ26.CBT',
            {
                period1: new Date('2026-11-26T11:10:00Z'),
                period2: NOW,
                interval: '1d',
            },
            { validateResult: false }
        );
    });

    it('봉이 없어 시세를 쓴 월물만 경고를 남긴다', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        chartMock.mockImplementation(async (symbol: string) =>
            symbol === 'ZQG27.CBT' ? zqF27ChartNoBars : zqF27ChartTwoWeeks
        );

        const result = await getFedFundsFuturesCurve(2, CME_NOW);

        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);
        expect(result.data.contracts.map(c => [c.symbol, c.price])).toEqual([
            ['ZQF27.CBT', 95.835],
            ['ZQG27.CBT', 95.83],
        ]);
        expect(warn).toHaveBeenCalledExactlyOnceWith(
            '[yahooFedFundsFutures] no daily bar, used the quote',
            'ZQG27.CBT'
        );
    });

    it('13개 월물 모두 봉도 시세도 없으면 경고 없이 empty다', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        chartMock.mockResolvedValue({ meta: {}, quotes: [] });

        expect(await getFedFundsFuturesCurve(undefined, NOW)).toEqual({
            ok: false,
            reason: 'empty',
        });
        expect(chartMock).toHaveBeenCalledTimes(FED_FUNDS_FUTURES_MONTHS);
        expect(warn).not.toHaveBeenCalled();
    });

    it('낡은 가격만 있는 월물은 빠진 월로 남는다', async () => {
        chartMock.mockImplementation(async (symbol: string) =>
            symbol === 'ZQG27.CBT'
                ? {
                      meta: zqF27ChartTwoWeeks.meta,
                      quotes: [{ date: daysBefore(13), close: 95.5 }],
                  }
                : zqF27ChartTwoWeeks
        );

        const result = await getFedFundsFuturesCurve(2, CME_NOW);

        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);
        expect(result.data.contracts.map(c => c.month)).toEqual(['2027-01']);
        expect(result.data.missing).toEqual(['2027-02']);
    });

    it('일부 월물이 비어도 성공이고 빠진 월을 missing에 남긴다', async () => {
        chartMock.mockImplementation(async (symbol: string) => {
            if (symbol === 'ZQG27.CBT') {
                throw new Error('No data found, symbol may be delisted');
            }
            return zqF27Chart;
        });

        const result = await getFedFundsFuturesCurve(3, NOW);

        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);
        expect(result.data.contracts.map(c => c.month)).toEqual([
            '2026-12',
            '2027-01',
        ]);
        expect(result.data.missing).toEqual(['2027-02']);
    });

    it('상장 전 월물("No data found")만 있으면 empty다', async () => {
        chartMock.mockRejectedValue(
            new Error('No data found, symbol may be delisted')
        );

        expect(await getFedFundsFuturesCurve(2, NOW)).toEqual({
            ok: false,
            reason: 'empty',
        });
    });

    it('가까운 월물의 시간 초과를 먼 월물의 "No data found"가 가리지 않는다', async () => {
        chartMock.mockImplementation(async (symbol: string) => {
            if (symbol === 'ZQZ26.CBT') {
                throw new DOMException('t', 'TimeoutError');
            }
            throw new Error('No data found, symbol may be delisted');
        });

        expect(await getFedFundsFuturesCurve(3, NOW)).toEqual({
            ok: false,
            reason: 'timeout',
        });
    });

    it('전부 네트워크 오류면 던지지 않고 http, 시간 초과는 timeout이다', async () => {
        chartMock.mockRejectedValueOnce(new TypeError('fetch failed'));
        chartMock.mockRejectedValueOnce(new TypeError('fetch failed'));
        expect(await getFedFundsFuturesCurve(2, NOW)).toEqual({
            ok: false,
            reason: 'http',
        });

        chartMock.mockRejectedValue(new DOMException('t', 'TimeoutError'));
        expect(await getFedFundsFuturesCurve(2, NOW)).toEqual({
            ok: false,
            reason: 'timeout',
        });
    });

    it('offline 빌드 가드가 던지는 오류도 던지지 않고 http다', async () => {
        chartMock.mockRejectedValue(
            new Error(
                '[offline-build] blocked Yahoo request to chart ZQZ26.CBT'
            )
        );

        expect(await getFedFundsFuturesCurve(1, NOW)).toEqual({
            ok: false,
            reason: 'http',
        });
    });

    it('E2E 가짜 모드면 요청 없이 http다', async () => {
        vi.stubEnv('E2E_TEST', '1');

        expect(await getFedFundsFuturesCurve(2, NOW)).toEqual({
            ok: false,
            reason: 'http',
        });
        expect(chartMock).not.toHaveBeenCalled();
    });
});
