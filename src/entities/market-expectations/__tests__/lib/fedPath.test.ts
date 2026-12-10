import { describe, expect, it } from 'vitest';
import {
    computeFedPath,
    isFedTargetStale,
} from '@/entities/market-expectations/lib/fedPath';
import { FIXTURE_NOW, FIXTURE_ZQ } from '../fixtures/displayFixtures';

const INPUT = {
    contracts: FIXTURE_ZQ.contracts,
    targetLower: 3.5,
    targetUpper: 3.75,
    effr: 3.64,
    now: FIXTURE_NOW,
};

describe('computeFedPath', () => {
    it('다음 회의부터 월물이 닿는 만큼 읽고, 결과를 현재 상단 기준 칸 수로 바꾼다', () => {
        const path = computeFedPath(INPUT);

        expect(path?.currentTarget).toEqual({ lower: 3.5, upper: 3.75 });
        expect(path?.meetings.map(meeting => meeting.meeting)).toEqual([
            '2027-01-27',
            '2027-03-17',
            '2027-04-28',
            '2027-06-09',
        ]);
        const first = path?.meetings[0];
        expect(first?.hasProjections).toBe(false);
        expect(
            first?.outcomes.map(outcome => [
                outcome.steps,
                Math.round(outcome.prob * 100),
            ])
        ).toEqual([
            [0, 24],
            [1, 76],
        ]);
        expect(first?.expectedRate).toBeCloseTo(3.83, 2);
    });

    it('먼 회의의 월물이 비면 읽을 수 있는 앞쪽 회의까지만 돌려준다', () => {
        const path = computeFedPath({
            ...INPUT,
            contracts: INPUT.contracts.filter(
                contract => contract.month <= '2027-02'
            ),
        });

        expect(path?.meetings.map(meeting => meeting.meeting)).toEqual([
            '2027-01-27',
        ]);
    });

    it('현재 목표 범위를 모르면 null이다', () => {
        expect(computeFedPath({ ...INPUT, targetLower: null })).toBeNull();
        expect(computeFedPath({ ...INPUT, targetUpper: null })).toBeNull();
    });

    it('월물이 하나도 닿지 않으면 null이다', () => {
        expect(computeFedPath({ ...INPUT, contracts: [] })).toBeNull();
    });

    it('이미 끝난 회의는 넘긴다: 결정일 당일 ET까지는 다음 회의, 다음 날부터는 지난 회의다', () => {
        const onDecisionDay = computeFedPath({
            ...INPUT,
            now: new Date('2027-01-27T15:00:00.000Z'),
        });
        const dayAfter = computeFedPath({
            ...INPUT,
            now: new Date('2027-01-28T15:00:00.000Z'),
        });

        expect(onDecisionDay?.meetings[0]?.meeting).toBe('2027-01-27');
        expect(dayAfter?.meetings[0]?.meeting).not.toBe('2027-01-27');
    });
});

describe('isFedTargetStale', () => {
    // 2026-12-09 결정(ET 14:00 = 19:00Z), 효력은 12/10부터, FRED는 하루 늦게 싣는다.
    const AT = (iso: string) => new Date(iso);

    it('결정 발표 시각 전에는 낡지 않았다(그날 결정은 아직 안 났다)', () => {
        expect(isFedTargetStale('2026-12-08', AT('2026-12-09T18:59:00Z'))).toBe(
            false
        );
    });

    it('결정 시각이 지났는데 관측일이 결정일 이하이면 낡았다', () => {
        expect(isFedTargetStale('2026-12-09', AT('2026-12-09T19:00:00Z'))).toBe(
            true
        );
        expect(
            isFedTargetStale(
                '2026-12-09T00:00:00.000Z',
                AT('2026-12-11T12:00:00Z')
            )
        ).toBe(true);
    });

    it('관측일이 결정일 다음 날로 넘어오면 낡지 않았다', () => {
        expect(isFedTargetStale('2026-12-10', AT('2026-12-11T12:00:00Z'))).toBe(
            false
        );
    });

    it('관측일을 모르면 검사하지 않는다', () => {
        expect(isFedTargetStale(null, AT('2026-12-10T12:00:00Z'))).toBe(false);
        expect(isFedTargetStale(undefined, AT('2026-12-10T12:00:00Z'))).toBe(
            false
        );
    });
});

describe('computeFedPath: 낡은 목표 범위', () => {
    it('결정 직후 관측일이 결정일 이하이면 칸 수가 어긋나므로 경로를 계산하지 않는다', () => {
        expect(
            computeFedPath({ ...INPUT, targetAsOf: '2026-12-09T00:00:00.000Z' })
        ).toBeNull();
    });

    it('관측일이 결정 다음 날이면 계산한다', () => {
        expect(
            computeFedPath({ ...INPUT, targetAsOf: '2026-12-10T00:00:00.000Z' })
        ).not.toBeNull();
    });
});
