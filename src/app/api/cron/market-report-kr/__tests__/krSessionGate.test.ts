import {
    isKrFinalCloseTick,
    krRowGate,
    krTickAt,
    KR_FINAL_CLOSE_TICK_UTC_HOUR,
    KR_MAX_ATTEMPTS,
} from '../krSessionGate';

// 2026-12-11은 금요일이다. KST는 UTC+9라 15:50 KST = 06:50Z, 08:00 KST = 전날 23:00Z.
describe('krTickAt', () => {
    describe('장 마감 글', () => {
        it('마감 20분 뒤(15:50 KST)부터 장 마감 글이다', () => {
            expect(krTickAt(new Date('2026-12-11T06:50:00Z'))).toEqual({
                kind: 'close',
                sessionDate: '2026-12-11',
                closeAtMs: Date.parse('2026-12-11T06:30:00Z'),
            });
        });

        it('마감 20분 전(15:49 KST)에는 장이 열려 있어 글이 없다', () => {
            expect(krTickAt(new Date('2026-12-11T06:49:00Z'))).toEqual({
                kind: 'none',
                reason: 'session_started',
            });
        });

        it('그날 끝(23:30 KST)까지 창이 열려 있다', () => {
            expect(krTickAt(new Date('2026-12-11T14:30:00Z'))).toMatchObject({
                kind: 'close',
                sessionDate: '2026-12-11',
            });
        });

        it('세션 날짜는 UTC가 아니라 KST 날짜다', () => {
            // 12월 12일 00:10 KST(= 12월 11일 15:10Z)는 토요일이라 글이 없고, 11일 글은 이미 끝난 창이다.
            expect(krTickAt(new Date('2026-12-11T15:10:00Z'))).toEqual({
                kind: 'none',
                reason: 'weekend',
            });
        });

        it('수능일(개장과 마감이 한 시간 늦다)에는 마감 글이 16:50 KST부터다', () => {
            const stillOpen = krTickAt(new Date('2026-11-19T06:50:00Z'));
            const due = krTickAt(new Date('2026-11-19T07:50:00Z'));

            expect({ stillOpen, due }).toEqual({
                stillOpen: { kind: 'none', reason: 'session_started' },
                due: {
                    kind: 'close',
                    sessionDate: '2026-11-19',
                    closeAtMs: Date.parse('2026-11-19T07:30:00Z'),
                },
            });
        });
    });

    describe('장 시작 전 글', () => {
        it('개장 한 시간 전(08:00 KST)부터 장 시작 전 글이다', () => {
            expect(krTickAt(new Date('2026-12-10T23:00:00Z'))).toEqual({
                kind: 'preopen',
                sessionDate: '2026-12-11',
            });
        });

        it('08:00 KST 전에는 아직 이르다', () => {
            expect(krTickAt(new Date('2026-12-10T22:59:00Z'))).toEqual({
                kind: 'none',
                reason: 'too_early',
            });
        });

        it('개장(09:00 KST) 뒤에는 장이 시작된 것이다', () => {
            expect(krTickAt(new Date('2026-12-11T00:00:00Z'))).toEqual({
                kind: 'none',
                reason: 'session_started',
            });
        });

        it('월요일 아침 글은 UTC로는 일요일 밤 tick이다', () => {
            expect(krTickAt(new Date('2026-12-13T23:00:00Z'))).toEqual({
                kind: 'preopen',
                sessionDate: '2026-12-14',
            });
        });

        it('수능일에는 개장이 10:00 KST라 글이 09:00 KST부터다', () => {
            const early = krTickAt(new Date('2026-11-18T23:00:00Z'));
            const due = krTickAt(new Date('2026-11-19T00:00:00Z'));

            expect({ early, due }).toEqual({
                early: { kind: 'none', reason: 'too_early' },
                due: { kind: 'preopen', sessionDate: '2026-11-19' },
            });
        });
    });

    describe('쉬는 날', () => {
        it('주말에는 글이 없다', () => {
            expect(krTickAt(new Date('2026-12-12T06:50:00Z'))).toEqual({
                kind: 'none',
                reason: 'weekend',
            });
        });

        it('휴장일(성탄절)에는 글이 없다', () => {
            expect(krTickAt(new Date('2026-12-25T06:50:00Z'))).toEqual({
                kind: 'none',
                reason: 'holiday',
            });
        });

        it('휴장일 아침에도 장 시작 전 글이 없다', () => {
            expect(krTickAt(new Date('2026-12-24T23:00:00Z'))).toEqual({
                kind: 'none',
                reason: 'holiday',
            });
        });
    });
});

describe('isKrFinalCloseTick', () => {
    it('하루 마지막 마감 글 tick(08시 UTC)이면 참이다', () => {
        const last = Date.parse(
            `2026-12-11T0${KR_FINAL_CLOSE_TICK_UTC_HOUR}:50:00Z`
        );

        expect(isKrFinalCloseTick(last)).toBe(true);
    });

    it('앞선 tick(07시 UTC)이면 거짓이다', () => {
        expect(isKrFinalCloseTick(Date.parse('2026-12-11T07:50:00Z'))).toBe(
            false
        );
    });
});

describe('krRowGate', () => {
    it('행이 없으면 첫 시도다', () => {
        expect(krRowGate(null)).toEqual({ kind: 'go', attempts: 0 });
    });

    it('발행된 행은 끝난 세션이다', () => {
        expect(krRowGate({ status: 'published', attempts: 1 })).toEqual({
            kind: 'exists',
        });
    });

    it('표만 나간 행도 끝난 세션이다', () => {
        expect(krRowGate({ status: 'data_only', attempts: 1 })).toEqual({
            kind: 'exists',
        });
    });

    it('실패하고 시도가 남았으면 다시 시도한다', () => {
        expect(krRowGate({ status: 'failed', attempts: 1 })).toEqual({
            kind: 'retry',
            attempts: 1,
        });
    });

    it('실패가 시도 상한에 닿으면 포기한다', () => {
        expect(
            krRowGate({ status: 'failed', attempts: KR_MAX_ATTEMPTS })
        ).toEqual({ kind: 'exhausted' });
    });
});
