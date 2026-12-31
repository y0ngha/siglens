vi.mock('server-only', () => ({}));

const { fetchers, cache } = vi.hoisted(() => ({
    fetchers: {
        fetchEarningsCalendar: vi.fn(),
        fetchDividendsCalendar: vi.fn(),
        fetchIposCalendar: vi.fn(),
    },
    cache: { calls: [] as { key: string; ttl: number; stored: boolean }[] },
}));
vi.mock('@/shared/api/fmp/marketCalendarClient', () => fetchers);
vi.mock('@/shared/cache/getOrSetCache', () => ({
    getOrSetCache: async (
        key: string,
        ttl: number,
        fetcher: () => Promise<unknown[]>,
        shouldCache: (value: unknown[]) => boolean
    ) => {
        const value = await fetcher();
        cache.calls = [
            ...cache.calls,
            { key, ttl, stored: shouldCache(value) },
        ];
        return value;
    },
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCalendarRange } from '@/entities/market-calendar/api/loadCalendarRange';

const row = (symbol: string, date: string) => ({ symbol, date });

beforeEach(() => {
    for (const fetcher of Object.values(fetchers))
        fetcher.mockReset().mockResolvedValue([]);
    cache.calls = [];
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn')
        .mockReset()
        .mockImplementation(() => undefined);
});

const WEDNESDAY_TO_FRIDAY = { from: '2027-01-06', to: '2027-01-08' };

describe('loadCalendarRange', () => {
    it('걸친 달력 주를 통째로 받아 6시간 캐시하고 구간 안의 행만 돌려준다', async () => {
        fetchers.fetchEarningsCalendar.mockResolvedValue([
            row('TUE', '2027-01-05'),
            row('WED', '2027-01-06'),
            row('FRI', '2027-01-08'),
            row('SAT', '2027-01-09'),
        ]);
        const result = await loadCalendarRange('earnings', WEDNESDAY_TO_FRIDAY);
        expect(fetchers.fetchEarningsCalendar.mock.calls).toEqual([
            ['2027-01-04', '2027-01-10'],
        ]);
        expect(result.rows.map(({ symbol }) => symbol)).toEqual(['WED', 'FRI']);
        expect(result.failed).toEqual([]);
        expect(result.empty).toEqual([]);
        expect(cache.calls).toEqual([
            {
                key: 'market-calendar:week:earnings:v1:2027-01-04',
                ttl: 21_600,
                stored: true,
            },
        ]);
    });

    it('월요일과 일요일은 자기 주에 속한다', async () => {
        await loadCalendarRange('ipos', {
            from: '2027-01-04',
            to: '2027-01-10',
        });
        expect(fetchers.fetchIposCalendar.mock.calls).toEqual([
            ['2027-01-04', '2027-01-10'],
        ]);
    });

    it('14일은 많아야 세 주다', async () => {
        await loadCalendarRange('ipos', {
            from: '2027-01-06',
            to: '2027-01-19',
        });
        expect(
            fetchers.fetchIposCalendar.mock.calls.map(([from]) => from)
        ).toEqual(['2027-01-04', '2027-01-11', '2027-01-18']);
    });

    it('배당은 배당락일로 거른다', async () => {
        fetchers.fetchDividendsCalendar.mockResolvedValue([
            { symbol: 'IN', exDate: '2027-01-08' },
            { symbol: 'OUT', exDate: '2027-01-09' },
        ]);
        const { rows } = await loadCalendarRange(
            'dividends',
            WEDNESDAY_TO_FRIDAY
        );
        expect(rows.map(({ symbol }) => symbol)).toEqual(['IN']);
    });

    it('빈 주는 저장하지 않고 구간 안으로 잘라 알린다', async () => {
        const result = await loadCalendarRange('earnings', WEDNESDAY_TO_FRIDAY);
        expect(result).toEqual({
            rows: [],
            failed: [],
            empty: [WEDNESDAY_TO_FRIDAY],
        });
        expect(cache.calls.at(0)?.stored).toBe(false);
    });

    it('한 주만 실패하면 나머지를 돌려주고 못 읽은 구간을 알린다', async () => {
        fetchers.fetchEarningsCalendar.mockImplementation(
            async (from: string) => {
                if (from === '2027-01-11') throw new Error('FMP 500');
                return [row('A', '2027-01-08')];
            }
        );
        const result = await loadCalendarRange('earnings', {
            from: '2027-01-08',
            to: '2027-01-13',
        });
        expect(result.rows).toEqual([row('A', '2027-01-08')]);
        expect(result.failed).toEqual([
            { from: '2027-01-11', to: '2027-01-13' },
        ]);
        expect(console.error).toHaveBeenCalledTimes(1);
    });

    it('행이 많은 주의 앞부분이 비면 잘린 것으로 보고 캐시하지 않으며 빠진 날짜를 알린다', async () => {
        const busy = (date: string, count: number) =>
            Array.from({ length: count }, (_, i) => row(`S${i}`, date));
        const load = async (rows: ReturnType<typeof row>[]) => {
            cache.calls = [];
            fetchers.fetchEarningsCalendar.mockResolvedValue(rows);
            const { failed } = await loadCalendarRange('earnings', {
                from: '2027-01-05',
                to: '2027-01-08',
            });
            return { failed, stored: cache.calls.at(0)?.stored };
        };
        await expect(load(busy('2027-01-07', 500))).resolves.toEqual({
            failed: [{ from: '2027-01-05', to: '2027-01-07' }],
            stored: false,
        });
        expect(console.warn).toHaveBeenCalledWith(
            '[market-calendar] earnings week looks cut, not cached: monday=2027-01-04 rows=500'
        );
        // 월요일 하루만 빠져도 알아본다. 첫 행의 날도 일부만 왔을 수 있다.
        await expect(load(busy('2027-01-05', 500))).resolves.toEqual({
            failed: [{ from: '2027-01-05', to: '2027-01-05' }],
            stored: false,
        });
        await expect(load(busy('2027-01-04', 500))).resolves.toEqual({
            failed: [],
            stored: true,
        });
        // 한산한 주는 며칠이 비어도 정상이다.
        await expect(load(busy('2027-01-07', 499))).resolves.toEqual({
            failed: [],
            stored: true,
        });
    });

    it('월요일이 휴장이면 화요일부터 있어도 온전하다', async () => {
        // 2027-01-18은 마틴 루서 킹 데이.
        fetchers.fetchEarningsCalendar.mockResolvedValue(
            Array.from({ length: 500 }, (_, i) => row(`S${i}`, '2027-01-19'))
        );
        const { failed } = await loadCalendarRange('earnings', {
            from: '2027-01-18',
            to: '2027-01-22',
        });
        expect(failed).toEqual([]);
        expect(cache.calls.at(0)?.stored).toBe(true);
        expect(console.warn).not.toHaveBeenCalled();
    });

    it('잘린 날짜가 물은 구간 밖이면 알리지 않는다', async () => {
        fetchers.fetchEarningsCalendar.mockResolvedValue(
            Array.from({ length: 500 }, (_, i) => row(`S${i}`, '2027-01-07'))
        );
        const { failed } = await loadCalendarRange('earnings', {
            from: '2027-01-08',
            to: '2027-01-08',
        });
        expect(failed).toEqual([]);
    });

    it('전부 실패하면 던진다', async () => {
        fetchers.fetchEarningsCalendar.mockRejectedValue(new Error('FMP 429'));
        await expect(
            loadCalendarRange('earnings', {
                from: '2027-01-08',
                to: '2027-01-13',
            })
        ).rejects.toThrow('FMP 429');
    });
});
