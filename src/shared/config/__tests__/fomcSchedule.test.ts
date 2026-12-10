import { describe, expect, it } from 'vitest';
import {
    FOMC_MEETINGS,
    FOMC_SCHEDULE_VALID_THROUGH,
    fomcDecisionInstant,
    futureMeetings,
} from '../fomcSchedule';
import { MS_PER_DAY } from '../time';

const WEDNESDAY = 3;

const utcMs = (isoDate: string): number => Date.parse(`${isoDate}T00:00:00Z`);

describe('FOMC_MEETINGS (연준 공식 일정, 2026-12-10 수집)', () => {
    it('2026·2027년 8회씩 16회다', () => {
        expect(
            FOMC_MEETINGS.filter(m => m.decisionDate.startsWith('2026-'))
        ).toHaveLength(8);
        expect(
            FOMC_MEETINGS.filter(m => m.decisionDate.startsWith('2027-'))
        ).toHaveLength(8);
    });

    it('결정일은 오름차순이고 중복이 없다', () => {
        const dates = FOMC_MEETINGS.map(m => m.decisionDate);

        expect(dates).toEqual(dates.toSorted());
        expect(new Set(dates).size).toBe(dates.length);
    });

    it('결정일은 수요일이고 회의는 이틀(시작일 + 1일)이다', () => {
        FOMC_MEETINGS.forEach(meeting => {
            expect(new Date(utcMs(meeting.decisionDate)).getUTCDay()).toBe(
                WEDNESDAY
            );
            expect(utcMs(meeting.decisionDate) - utcMs(meeting.startDate)).toBe(
                MS_PER_DAY
            );
        });
    });

    it('경제전망 회의는 연 4회(3·6·9월과 마지막 회의)다', () => {
        const projections = FOMC_MEETINGS.filter(m => m.hasProjections).map(
            m => m.decisionDate
        );

        expect(projections).toEqual([
            '2026-03-18',
            '2026-06-17',
            '2026-09-16',
            '2026-12-09',
            '2027-03-17',
            '2027-06-09',
            '2027-09-15',
            '2027-11-17',
        ]);
    });
});

describe('갱신 가드', () => {
    /**
     * 목록의 마지막 결정일이 문서화된 "유효 기한"과 같아야 한다. 연준이 새 해 일정을 올려 목록을 늘릴 때
     * `FOMC_SCHEDULE_VALID_THROUGH`를 함께 올리지 않으면 여기서 실패해 갱신을 놓치지 않는다. 실시계에는
     * 기대지 않는다 — 시계가 지나 일정이 소진되는 것은 `futureMeetings`가 빈 배열로 드러낸다.
     */
    it('마지막 결정일이 유효 기한 상수와 같다', () => {
        expect(FOMC_MEETINGS.at(-1)?.decisionDate).toBe(
            FOMC_SCHEDULE_VALID_THROUGH
        );
    });
});

describe('futureMeetings', () => {
    it('결정일 당일 성명(ET 14:00 = 19:00Z) 전까지는 그 회의가 다음 회의다', () => {
        expect(
            futureMeetings(new Date('2026-12-09T18:59:00Z'))[0]?.decisionDate
        ).toBe('2026-12-09');
    });

    it('성명 시각이 지나면 그날 안에도 지난 회의를 뺀다', () => {
        expect(
            futureMeetings(new Date('2026-12-09T19:00:00Z'))[0]?.decisionDate
        ).toBe('2027-01-27');
        expect(
            futureMeetings(new Date('2026-12-10T05:00:00Z'))[0]?.decisionDate
        ).toBe('2027-01-27');
    });

    it('2026-12-10 기준 다음 회의 8개가 남는다', () => {
        const result = futureMeetings(new Date('2026-12-10T11:00:00Z'));

        expect(result).toHaveLength(8);
        expect(result.at(-1)?.decisionDate).toBe('2027-11-17');
    });

    it('목록 앞쪽에서는 전체를 돌려주고, 일정이 소진되면 빈 배열이다', () => {
        expect(futureMeetings(new Date('2026-01-01T12:00:00Z'))).toHaveLength(
            16
        );
        expect(futureMeetings(new Date('2027-11-18T12:00:00Z'))).toEqual([]);
    });

    it('겨울(EST)·여름(EDT) 모두 ET 14:00으로 판정한다', () => {
        // 2027-06-09 14:00 EDT = 18:00Z.
        expect(
            futureMeetings(new Date('2027-06-09T17:59:00Z'))[0]?.decisionDate
        ).toBe('2027-06-09');
        expect(
            futureMeetings(new Date('2027-06-09T18:00:00Z'))[0]?.decisionDate
        ).toBe('2027-07-28');
    });
});

describe('fomcDecisionInstant', () => {
    it('표준시(EST, UTC-5)에는 19:00Z다', () => {
        expect(fomcDecisionInstant('2026-12-09').toISOString()).toBe(
            '2026-12-09T19:00:00.000Z'
        );
        expect(fomcDecisionInstant('2027-01-27').toISOString()).toBe(
            '2027-01-27T19:00:00.000Z'
        );
    });

    it('서머타임(EDT, UTC-4)에는 18:00Z다: 3월 전환(3-14) 뒤 회의', () => {
        expect(fomcDecisionInstant('2027-03-17').toISOString()).toBe(
            '2027-03-17T18:00:00.000Z'
        );
        // 3월 18일 회의(2026, 전환은 3-8)도 EDT.
        expect(fomcDecisionInstant('2026-03-18').toISOString()).toBe(
            '2026-03-18T18:00:00.000Z'
        );
    });

    it('11월 전환(2026-11-01) 뒤에는 다시 19:00Z다', () => {
        expect(fomcDecisionInstant('2026-10-28').toISOString()).toBe(
            '2026-10-28T18:00:00.000Z'
        );
        expect(fomcDecisionInstant('2027-11-17').toISOString()).toBe(
            '2027-11-17T19:00:00.000Z'
        );
    });
});
