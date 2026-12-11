import { describe, expect, it } from 'vitest';
import type { CalendarHint } from '@/entities/market-expectations/lib/calendarHints';
import { attachCalendarExpectations } from '../_lib/attachCalendarExpectations';

const CPI_HINT: CalendarHint = {
    prefix: 'cpi',
    resolvesAt: '2026-12-15T13:30:00.000Z',
    label: { kind: 'bounds', lower: 0.2, upper: 0.3, unit: '%' },
    pct: 60,
    sourceKind: 'prediction_market',
    reflection: null,
};

const CPI = { date: '2026-12-15 13:30:00', event: 'Inflation Rate MoM (Nov)' };
const RETAIL = { date: '2026-12-16 13:30:00', event: 'Retail Sales MoM (Nov)' };

describe('attachCalendarExpectations', () => {
    it('이어지는 행에만 문장을 붙이고 나머지는 같은 객체로 둔다', () => {
        const result = attachCalendarExpectations(
            [CPI, RETAIL],
            [CPI_HINT],
            hint => `확률 ${hint.pct}%`
        );

        expect(result[0]).toEqual({ ...CPI, expectationHint: '확률 60%' });
        expect(result[1]).toBe(RETAIL);
    });

    it('힌트가 없으면 행을 그대로 돌려준다', () => {
        const result = attachCalendarExpectations([CPI], [], () => 'x');

        expect(result).toEqual([CPI]);
        expect(result[0]).toBe(CPI);
    });

    it('원본 배열은 바꾸지 않는다', () => {
        const events = [CPI];
        attachCalendarExpectations(events, [CPI_HINT], () => 'x');

        expect(events[0]).toEqual({ ...CPI });
        expect(events[0]).not.toHaveProperty('expectationHint');
    });
});
