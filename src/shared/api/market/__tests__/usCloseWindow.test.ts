import { describe, expect, it } from 'vitest';
import { closedSessionDateAt } from '@/shared/api/market/usCloseWindow';

const at = (iso: string) => new Date(iso);

describe('closedSessionDateAt', () => {
    describe('겨울(EST, UTC-5) 평일', () => {
        // 2026-12-10(목): 개장 14:30Z, 마감 21:00Z.
        it('개장 직전(09:29 ET)은 전날 마감 세션이 구간을 열고 있다', () => {
            expect(closedSessionDateAt(at('2026-12-10T14:29:00Z'))).toBe(
                '2026-12-09'
            );
        });

        it('개장 시각(09:30 ET)부터는 장중이다', () => {
            expect(closedSessionDateAt(at('2026-12-10T14:30:00Z'))).toBeNull();
        });

        it('마감 직전(15:59 ET)까지 장중이다', () => {
            expect(closedSessionDateAt(at('2026-12-10T20:59:59Z'))).toBeNull();
        });

        it('마감 시각(16:00 ET)부터 그날 세션이 구간을 연다', () => {
            expect(closedSessionDateAt(at('2026-12-10T21:00:00Z'))).toBe(
                '2026-12-10'
            );
        });

        it('자정을 넘겨도(UTC 날짜가 바뀌어도) 같은 세션이다', () => {
            // 2026-12-11T03:00Z = 12-10 22:00 ET
            expect(closedSessionDateAt(at('2026-12-11T03:00:00Z'))).toBe(
                '2026-12-10'
            );
            // 2026-12-11T10:00Z = 12-11 05:00 ET (아직 개장 전)
            expect(closedSessionDateAt(at('2026-12-11T10:00:00Z'))).toBe(
                '2026-12-10'
            );
        });
    });

    describe('주말·휴장일은 직전 거래일의 구간이다', () => {
        it('토요일과 일요일은 금요일 세션이다', () => {
            expect(closedSessionDateAt(at('2026-12-12T17:00:00Z'))).toBe(
                '2026-12-11'
            );
            expect(closedSessionDateAt(at('2026-12-13T17:00:00Z'))).toBe(
                '2026-12-11'
            );
        });

        it('월요일 개장 전까지는 금요일 세션, 개장하면 장중이다', () => {
            expect(closedSessionDateAt(at('2026-12-14T14:29:00Z'))).toBe(
                '2026-12-11'
            );
            expect(closedSessionDateAt(at('2026-12-14T14:30:00Z'))).toBeNull();
        });

        it('추수감사절(2026-11-26 휴장)은 수요일 세션이고, 금요일 반장일 13:00에 다시 구간이 열린다', () => {
            expect(closedSessionDateAt(at('2026-11-26T17:00:00Z'))).toBe(
                '2026-11-25'
            );
            // 금요일 반장: 개장 14:30Z 이후 장중, 13:00 ET = 18:00Z에 마감.
            expect(closedSessionDateAt(at('2026-11-27T15:00:00Z'))).toBeNull();
            expect(closedSessionDateAt(at('2026-11-27T17:59:00Z'))).toBeNull();
            expect(closedSessionDateAt(at('2026-11-27T18:00:00Z'))).toBe(
                '2026-11-27'
            );
        });
    });

    describe('서머타임 전환', () => {
        it('전환 직후 월요일(EDT)은 개장이 13:30Z라 UTC 한 시간 이르다', () => {
            // 2026-03-08(일) 서머타임 시작. 금요일 03-06은 EST, 월요일 03-09는 EDT.
            expect(closedSessionDateAt(at('2026-03-09T13:29:00Z'))).toBe(
                '2026-03-06'
            );
            expect(closedSessionDateAt(at('2026-03-09T13:30:00Z'))).toBeNull();
            // 월요일 마감 16:00 EDT = 20:00Z.
            expect(closedSessionDateAt(at('2026-03-09T19:59:00Z'))).toBeNull();
            expect(closedSessionDateAt(at('2026-03-09T20:00:00Z'))).toBe(
                '2026-03-09'
            );
        });

        it('서머타임 종료(2026-11-01) 직후 월요일(EST)은 개장이 14:30Z다', () => {
            expect(closedSessionDateAt(at('2026-11-02T14:29:00Z'))).toBe(
                '2026-10-30'
            );
            expect(closedSessionDateAt(at('2026-11-02T14:30:00Z'))).toBeNull();
        });
    });
});
