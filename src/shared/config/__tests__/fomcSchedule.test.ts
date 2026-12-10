import { describe, expect, it } from 'vitest';
import {
    FOMC_MEETINGS,
    FOMC_SCHEDULE_VALID_THROUGH,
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
    it('결정일 당일은 ET 달력 날짜 기준으로 아직 다가올 회의에 든다', () => {
        // 2026-12-09 14:00 ET = 19:00Z. 그날 자정(ET)까지 12월 회의가 "다음 회의"다.
        const result = futureMeetings(new Date('2026-12-09T19:00:00Z'));

        expect(result[0]?.decisionDate).toBe('2026-12-09');
    });

    it('ET로 다음 날이 되면 지난 회의를 뺀다(UTC로는 같은 날이어도)', () => {
        // 2026-12-10 04:00Z는 ET로 12-09 23:00 — 아직 12-09다.
        expect(
            futureMeetings(new Date('2026-12-10T04:00:00Z'))[0]?.decisionDate
        ).toBe('2026-12-09');
        // 2026-12-10 05:00Z는 ET로 12-10 00:00 — 12월 회의는 지났다.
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

    it('겨울(EST)·여름(EDT) 모두 ET 날짜로 판정한다', () => {
        // 2027-06-09 결정일 당일 ET 22:00 = 2027-06-10 02:00Z (EDT).
        expect(
            futureMeetings(new Date('2027-06-10T02:00:00Z'))[0]?.decisionDate
        ).toBe('2027-06-09');
        expect(
            futureMeetings(new Date('2027-06-10T04:00:00Z'))[0]?.decisionDate
        ).toBe('2027-07-28');
    });
});
