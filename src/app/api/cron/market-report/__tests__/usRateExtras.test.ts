import type { FredSeries } from '@/shared/api/fred/fredCsv';
import {
    loadInflationLinked,
    toSnapshotRate,
    toSnapshotTreasuryCurve,
} from '../usRateExtras';

function series(
    id: string,
    observations: FredSeries['observations']
): FredSeries {
    return {
        id,
        observations,
        latest: { date: '2026-12-08', value: 1 },
    };
}

describe('toSnapshotRate', () => {
    it('세션 날짜 이하 값 있는 마지막 관측과 그 앞 값 있는 관측을 쓴다', () => {
        const data = series('DFII10', [
            { date: '2026-12-04', value: 1.8 },
            { date: '2026-12-07', value: null },
            { date: '2026-12-08', value: 1.85 },
            { date: '2026-12-10', value: 1.9 },
        ]);

        expect(toSnapshotRate(data, '2026-12-09')).toEqual({
            asOf: '2026-12-08',
            value: 1.85,
            previous: 1.8,
        });
    });

    it('쓸 관측이 없으면 null이다', () => {
        const data = series('DFII10', [{ date: '2026-12-08', value: null }]);

        expect(toSnapshotRate(data, '2026-12-09')).toBeNull();
    });
});

describe('toSnapshotTreasuryCurve', () => {
    it('재무부 행을 스냅샷 모양으로 옮긴다', () => {
        expect(
            toSnapshotTreasuryCurve({
                date: '2026-12-08',
                month3: 3.92,
                year30: null,
                prevMonth3: 3.93,
                prevYear30: null,
            })
        ).toEqual({
            asOf: '2026-12-08',
            month3: 3.92,
            year30: null,
            prevMonth3: 3.93,
            prevYear30: null,
        });
    });

    it('두 만기가 모두 비었으면 null이다', () => {
        expect(
            toSnapshotTreasuryCurve({
                date: '2026-12-08',
                month3: null,
                year30: null,
                prevMonth3: 1,
                prevYear30: 1,
            })
        ).toBeNull();
    });
});

describe('loadInflationLinked', () => {
    it('한쪽만 읽혀도 그쪽으로 만든다', async () => {
        const fetchSeries = vi.fn(async (id: string) =>
            id === 'DFII10'
                ? { ok: false as const, reason: 'timeout' as const }
                : {
                      ok: true as const,
                      data: series(id, [{ date: '2026-12-08', value: 2.3 }]),
                  }
        );

        expect(await loadInflationLinked('2026-12-09', fetchSeries)).toEqual({
            real10: null,
            breakeven10: { asOf: '2026-12-08', value: 2.3, previous: null },
        });
    });

    it('둘 다 못 읽으면 이유를 담아 던진다', async () => {
        const fetchSeries = vi.fn(async (id: string) =>
            id === 'DFII10'
                ? { ok: false as const, reason: 'http' as const }
                : {
                      ok: true as const,
                      data: series(id, [{ date: '2026-12-10', value: 2.3 }]),
                  }
        );

        await expect(
            loadInflationLinked('2026-12-09', fetchSeries)
        ).rejects.toThrow('inflation-linked rates unavailable (http/empty)');
    });
});
