import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadNextEarningsDate } from '@/shared/api/fmp/loadNextEarningsDate';

describe('loadNextEarningsDate', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('다음 실적 예정일을 돌려준다', async () => {
        const getEarningsReport = vi.fn(async (symbol: string) => ({
            symbol,
            earningsDate: '2027-02-03',
        }));

        expect(await loadNextEarningsDate({ getEarningsReport }, 'F')).toBe(
            '2027-02-03'
        );
        expect(getEarningsReport).toHaveBeenCalledWith('F');
    });

    it('일정이 없으면 null이다', async () => {
        expect(
            await loadNextEarningsDate(
                { getEarningsReport: async () => null },
                'SPY'
            )
        ).toBeNull();
    });

    it('조회가 실패하면 던지지 않고 null이다', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        expect(
            await loadNextEarningsDate(
                {
                    getEarningsReport: async () => {
                        throw new Error('FMP earnings 429');
                    },
                },
                'F'
            )
        ).toBeNull();
        expect(warn).toHaveBeenCalledTimes(1);
    });
});
