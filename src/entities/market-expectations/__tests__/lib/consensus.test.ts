import { describe, expect, it } from 'vitest';
import {
    matchedEstimate,
    type CalendarEstimateRow,
} from '@/entities/market-expectations/lib/consensus';
import { CPI_PREDICTION, expectation } from '../fixtures/displayFixtures';

const CALENDAR: CalendarEstimateRow[] = [
    {
        dateEt: '2026-12-15 13:30:00',
        event: 'Inflation Rate MoM (Nov)',
        estimate: 0.3,
        unit: '%',
    },
];

describe('matchedEstimate', () => {
    it('이름과 시각이 맞는 발표의 예상치와 단위를 돌려준다', () => {
        expect(matchedEstimate(CPI_PREDICTION, CALENDAR)).toEqual({
            estimate: 0.3,
            unit: '%',
        });
    });

    it('발표 구간 모양과 상관없이 예상치만으로 이어진다(비교는 consensusFor 몫)', () => {
        const noBounds = expectation({
            ...CPI_PREDICTION,
            outcomes: [{ key: 'x', label: 'x', prob: 1 }],
        });

        expect(matchedEstimate(noBounds, CALENDAR)?.estimate).toBe(0.3);
    });

    it.each([
        ['결과 시각이 없다', { resolvesAt: null }],
        ['결과 시각을 읽을 수 없다', { resolvesAt: 'soon' }],
        [
            '캘린더에 지표 이름이 없는 대상이다',
            { subject: 'spx-week:2026-12-18' },
        ],
    ])('%s: null', (_name, overrides) => {
        expect(
            matchedEstimate(
                expectation({ ...CPI_PREDICTION, ...overrides }),
                CALENDAR
            )
        ).toBeNull();
    });

    it('예상치가 비어 있거나 발표가 없으면 null이다', () => {
        expect(
            matchedEstimate(CPI_PREDICTION, [
                { ...CALENDAR[0], estimate: null } as CalendarEstimateRow,
            ])
        ).toBeNull();
        expect(matchedEstimate(CPI_PREDICTION, [])).toBeNull();
    });
});
