vi.mock('server-only', () => ({}));

const chartMock = vi.hoisted(() => vi.fn());
vi.mock('@/shared/api/yahoo/createYahooClient', () => ({
    getYahooClient: () => ({ chart: chartMock }),
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    FED_FUNDS_FUTURES_MONTHS,
    fedFundsContractSpecs,
    getFedFundsFuturesCurve,
    mapFedFundsChart,
} from '../yahooFedFundsFutures';
import zqF27Chart from './fixtures/zqF27Chart.json';

/** 2026-12-10 11:10 UTC — 실응답을 받은 시각. */
const NOW = new Date('2026-12-10T11:10:00Z');

beforeEach(() => {
    chartMock.mockReset();
});

afterEach(() => {
    vi.unstubAllEnvs();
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

    it('마지막 봉 종가(부동소수 잡음 제거)·거래량·시세 시각을 싣는다', () => {
        expect(mapFedFundsChart(spec, zqF27Chart)).toEqual({
            symbol: 'ZQF27.CBT',
            month: '2027-01',
            price: 95.835,
            volume: 7184,
            asOf: '2026-12-10T11:08:59.000Z',
        });
    });

    it('종가가 없는 마지막 봉은 건너뛰고 직전 봉을 쓴다', () => {
        const withEmptyTail = {
            ...zqF27Chart,
            quotes: [
                ...zqF27Chart.quotes,
                { date: '2026-12-11T05:00:00.000Z', close: null, volume: null },
            ],
        };

        expect(mapFedFundsChart(spec, withEmptyTail)?.price).toBe(95.835);
    });

    it('봉이 없거나 모양이 다르면 null이다', () => {
        expect(
            mapFedFundsChart(spec, { ...zqF27Chart, quotes: [] })
        ).toBeNull();
        expect(mapFedFundsChart(spec, { meta: {} })).toBeNull();
        expect(mapFedFundsChart(spec, null)).toBeNull();
    });
});

describe('getFedFundsFuturesCurve', () => {
    it('월물마다 chart()만 호출한다(quote 금지) — 5일 창, 일봉', async () => {
        chartMock.mockResolvedValue(zqF27Chart);

        const result = await getFedFundsFuturesCurve(2, NOW);

        expect(result.ok).toBe(true);
        expect(chartMock).toHaveBeenCalledTimes(2);
        expect(chartMock).toHaveBeenCalledWith(
            'ZQZ26.CBT',
            {
                period1: new Date('2026-12-05T11:10:00Z'),
                period2: NOW,
                interval: '1d',
            },
            { validateResult: false }
        );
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
