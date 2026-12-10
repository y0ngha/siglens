import { zonedWallClockToUtc } from '@/shared/lib/marketSessionDate';

/**
 * FOMC 회의 일정(2026~2027). 출처: 연준 공식 일정
 * https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm — 2026-12-10에 받았고 페이지의
 * `Last Update`는 2026-12-09다.
 *
 * `decisionDate`는 회의 마지막 날(성명 발표일, ET 14:00)이다. 연준은 회의 일정을 "직전 회의에서 확정될
 * 때까지 잠정"이라고 적는다. 다음 갱신은 아래 `FOMC_SCHEDULE_VALID_THROUGH`가 지나기 전에, 연준이 2028년
 * 일정을 올리면 한다(2028-01-25~26 회의는 페이지 주석에만 있고 표에는 아직 없다).
 *
 * **2027년 마지막 회의 불일치**: 연준 표는 11월 16~17일이지만 Kalshi `KXFEDDECISION`은 2027-12-08을 연다.
 * 이 파일은 연준 표를 따른다. 연준이 12월로 확정하면 이 줄과 `FOMC_SCHEDULE_VALID_THROUGH`를 함께 바꾼다.
 */
export interface FomcMeeting {
    /** 회의 첫날 `YYYY-MM-DD`. */
    readonly startDate: string;
    /** 결정 발표일 `YYYY-MM-DD`. */
    readonly decisionDate: string;
    /** 경제전망(SEP)이 함께 나오는 회의(연준 표의 `*`). */
    readonly hasProjections: boolean;
}

export const FOMC_MEETINGS: readonly FomcMeeting[] = [
    {
        startDate: '2026-01-27',
        decisionDate: '2026-01-28',
        hasProjections: false,
    },
    {
        startDate: '2026-03-17',
        decisionDate: '2026-03-18',
        hasProjections: true,
    },
    {
        startDate: '2026-04-28',
        decisionDate: '2026-04-29',
        hasProjections: false,
    },
    {
        startDate: '2026-06-16',
        decisionDate: '2026-06-17',
        hasProjections: true,
    },
    {
        startDate: '2026-07-28',
        decisionDate: '2026-07-29',
        hasProjections: false,
    },
    {
        startDate: '2026-09-15',
        decisionDate: '2026-09-16',
        hasProjections: true,
    },
    {
        startDate: '2026-10-27',
        decisionDate: '2026-10-28',
        hasProjections: false,
    },
    {
        startDate: '2026-12-08',
        decisionDate: '2026-12-09',
        hasProjections: true,
    },
    {
        startDate: '2027-01-26',
        decisionDate: '2027-01-27',
        hasProjections: false,
    },
    {
        startDate: '2027-03-16',
        decisionDate: '2027-03-17',
        hasProjections: true,
    },
    {
        startDate: '2027-04-27',
        decisionDate: '2027-04-28',
        hasProjections: false,
    },
    {
        startDate: '2027-06-08',
        decisionDate: '2027-06-09',
        hasProjections: true,
    },
    {
        startDate: '2027-07-27',
        decisionDate: '2027-07-28',
        hasProjections: false,
    },
    {
        startDate: '2027-09-14',
        decisionDate: '2027-09-15',
        hasProjections: true,
    },
    {
        startDate: '2027-10-26',
        decisionDate: '2027-10-27',
        hasProjections: false,
    },
    {
        startDate: '2027-11-16',
        decisionDate: '2027-11-17',
        hasProjections: true,
    },
];

/**
 * 목록이 덮는 마지막 결정일. 가드 테스트가 `FOMC_MEETINGS`의 마지막 날짜와 이 값이 같은지 본다 — 목록만
 * 늘리고 이 값을 두고 가거나 그 반대면 테스트가 실패해 갱신 지점을 알린다.
 */
export const FOMC_SCHEDULE_VALID_THROUGH = '2027-11-17';

const ET_TIME_ZONE = 'America/New_York';
/** 성명 발표 시각: ET 14:00(분 단위). */
const DECISION_MINUTES_ET = 14 * 60;

/**
 * 회의 결정일(`YYYY-MM-DD`)의 성명 발표 순간(ET 14:00, 서머타임 반영). "다음/다가오는 FOMC"를 정하는 모든
 * 곳이 이 값을 쓴다 — 결정일 당일 14:00 이후에는 이미 결정이 난 회의라 "다음"이 아니다.
 */
export function fomcDecisionInstant(decisionDate: string): Date {
    return zonedWallClockToUtc(decisionDate, DECISION_MINUTES_ET, ET_TIME_ZONE);
}

/**
 * 결정 발표 순간이 `now` 뒤인 회의. 결정일 당일에도 성명(ET 14:00) 전까지만 "다음 회의"이고 그 뒤에는 뺀다.
 */
export function futureMeetings(now: Date): readonly FomcMeeting[] {
    return FOMC_MEETINGS.filter(
        meeting =>
            fomcDecisionInstant(meeting.decisionDate).getTime() > now.getTime()
    );
}
