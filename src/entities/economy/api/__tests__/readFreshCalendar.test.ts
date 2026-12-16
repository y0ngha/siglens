const mocks = vi.hoisted(() => ({
    ingestEconomicCalendar: vi.fn(),
    getCalendarFromDbUncached: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/entities/economy/api/ingestEconomicCalendar', () => ({
    ingestEconomicCalendar: mocks.ingestEconomicCalendar,
}));
vi.mock('@/entities/economy/api/getCalendarFromDb', () => ({
    getCalendarFromDbUncached: mocks.getCalendarFromDbUncached,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFreshCalendar } from '@/entities/economy/api/readFreshCalendar';

const ROWS = [
    {
        date: '2026-12-15 08:30:00',
        event: 'PPI MoM',
        impact: 'High' as const,
        actual: -0.1,
        estimate: 0.2,
        previous: 0.3,
        unit: '%',
    },
];

describe('readFreshCalendar', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.ingestEconomicCalendar.mockResolvedValue({
            status: 'ok',
            changed: 1,
        });
        mocks.getCalendarFromDbUncached.mockResolvedValue(ROWS);
    });

    describe('when the ingest works', () => {
        it('ingests past the refresh flag, then reads the DB without the cache', async () => {
            const rows = await readFreshCalendar(
                '2026-12-15',
                'US',
                'market-report'
            );

            expect(mocks.ingestEconomicCalendar).toHaveBeenCalledWith(
                'US',
                'market-report',
                { ignoreRecentFetch: true }
            );
            expect(mocks.getCalendarFromDbUncached).toHaveBeenCalledWith(
                '2026-12-15',
                'US',
                'ko'
            );
            expect(
                mocks.ingestEconomicCalendar.mock.invocationCallOrder[0]
            ).toBeLessThan(
                mocks.getCalendarFromDbUncached.mock.invocationCallOrder[0]
            );
            expect(rows).toEqual(ROWS);
        });
    });

    describe('when the ingest throws', () => {
        it('logs it and still reads what the DB has', async () => {
            const errorSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => undefined);
            mocks.ingestEconomicCalendar.mockRejectedValue(new Error('redis'));

            await expect(
                readFreshCalendar('2026-12-15', 'KR', 'market-report-kr')
            ).resolves.toEqual(ROWS);
            expect(errorSpy).toHaveBeenCalledWith(
                '[market-report-kr] calendar ingest failed:',
                expect.anything()
            );
            errorSpy.mockRestore();
        });
    });

    describe('when the DB read fails', () => {
        it('throws so the cron records the calendar as missing', async () => {
            mocks.getCalendarFromDbUncached.mockRejectedValue(
                new Error('neon down')
            );

            await expect(
                readFreshCalendar('2026-12-15', 'US', 'market-report')
            ).rejects.toThrow('neon down');
        });
    });
});
