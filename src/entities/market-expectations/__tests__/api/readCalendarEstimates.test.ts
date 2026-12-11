vi.mock('server-only', () => ({}));
vi.mock('@/entities/economy/api/economicCalendarRangeCache', () => ({
    getEconomicCalendarRange: vi.fn(),
}));

import { describe, expect, it, vi } from 'vitest';
import { getEconomicCalendarRange } from '@/entities/economy/api/economicCalendarRangeCache';
import { readCalendarEstimates } from '@/entities/market-expectations/api/readCalendarEstimates';

describe('readCalendarEstimates', () => {
    it('범위의 시작을 UTC가 아니라 ET 날짜로 잡는다', async () => {
        vi.mocked(getEconomicCalendarRange).mockResolvedValue([]);

        // 2026-12-11 02:00Z는 ET로 12-10 21:00이라 UTC 날짜를 쓰면 하루 앞선다.
        await readCalendarEstimates(new Date('2026-12-11T02:00:00.000Z'));

        expect(getEconomicCalendarRange).toHaveBeenCalledWith(
            expect.any(String),
            '2026-12-10',
            '2027-01-24'
        );
    });
});

describe('readCalendarEstimates 행 모양', () => {
    it('발표 시각·이름·예상치·단위만 맞춤 키로 넘긴다', async () => {
        vi.mocked(getEconomicCalendarRange).mockResolvedValue([
            {
                date: '2026-12-15 13:30:00',
                event: 'Inflation Rate MoM (Nov)',
                estimate: 0.3,
                unit: '%',
                actual: null,
                previous: 0.2,
            },
        ] as never);

        expect(
            await readCalendarEstimates(new Date('2026-12-11T12:00:00.000Z'))
        ).toEqual([
            {
                dateEt: '2026-12-15 13:30:00',
                event: 'Inflation Rate MoM (Nov)',
                estimate: 0.3,
                unit: '%',
            },
        ]);
    });
});
