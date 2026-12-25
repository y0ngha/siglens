import {
    MAX_ATTEMPTS,
    PREOPEN_LEAD_MINUTES,
    PREOPEN_WINDOW_MINUTES,
    REPORT_DELAY_MINUTES,
    existingRowGate,
    isFinalTick,
    isPreopenWindow,
    sessionClockAt,
    sessionGate,
    waitsForOfficialClose,
} from '../sessionGate';

const utc = (iso: string): number => Date.parse(iso);

describe('sessionClockAt', () => {
    it('서머타임(EDT)에는 16:00 ET 마감을 20:00 UTC로 본다', () => {
        const clock = sessionClockAt(utc('2026-07-15T20:20:00Z'));

        expect(clock).toMatchObject({
            sessionDate: '2026-07-15',
            tradingDay: true,
            earlyClose: false,
            closeMinute: 16 * 60,
            minuteOfDay: 16 * 60 + 20,
            closeAtMs: utc('2026-07-15T20:00:00Z'),
        });
    });

    it('표준시(EST)에는 같은 마감이 21:00 UTC다', () => {
        const clock = sessionClockAt(utc('2026-12-09T21:20:00Z'));

        expect(clock).toMatchObject({
            sessionDate: '2026-12-09',
            minuteOfDay: 16 * 60 + 20,
            closeAtMs: utc('2026-12-09T21:00:00Z'),
        });
    });

    it('UTC 날짜가 넘어가도 ET 날짜를 세션 날짜로 쓴다', () => {
        const clock = sessionClockAt(utc('2026-12-10T02:00:00Z'));

        expect(clock.sessionDate).toBe('2026-12-09');
    });

    it('반장일은 13:00 마감이다', () => {
        const clock = sessionClockAt(utc('2026-11-27T18:30:00Z'));

        expect(clock).toMatchObject({
            sessionDate: '2026-11-27',
            earlyClose: true,
            closeMinute: 13 * 60,
            closeAtMs: utc('2026-11-27T18:00:00Z'),
        });
    });

    it('휴장일은 거래일이 아니다', () => {
        const clock = sessionClockAt(utc('2026-12-25T21:20:00Z'));

        expect(clock).toMatchObject({ tradingDay: false, earlyClose: false });
    });
});

describe('sessionGate: 시각', () => {
    const gateAt = (iso: string) =>
        sessionGate(sessionClockAt(utc(iso)), null).kind;

    it('EDT는 20:40 UTC(16:40 ET)부터 쓰고 1분 전은 이르다', () => {
        expect([
            gateAt('2026-07-15T20:39:00Z'),
            gateAt('2026-07-15T20:40:00Z'),
        ]).toEqual(['too_early', 'go']);
    });

    it('EST 20:45 UTC(15:45 ET)는 너무 이르다', () => {
        expect(gateAt('2026-12-09T20:45:00Z')).toBe('too_early');
    });

    it('EST는 21:40 UTC(16:40 ET)부터 쓴다', () => {
        expect([
            gateAt('2026-12-09T21:39:00Z'),
            gateAt('2026-12-09T21:40:00Z'),
        ]).toEqual(['too_early', 'go']);
    });

    it('서머타임이 시작된 첫 월요일(3월 9일)에는 20:45 UTC가 이미 16:45 ET다', () => {
        expect([
            gateAt('2026-03-06T20:45:00Z'),
            gateAt('2026-03-09T20:45:00Z'),
        ]).toEqual(['too_early', 'go']);
    });

    it('서머타임이 끝난 첫 월요일(11월 2일)에는 20:45 UTC가 다시 15:45 ET다', () => {
        expect([
            gateAt('2026-10-30T20:45:00Z'),
            gateAt('2026-11-02T20:45:00Z'),
        ]).toEqual(['go', 'too_early']);
    });

    it('반장일은 13:40 ET(18:40 UTC)부터 쓴다', () => {
        expect([
            gateAt('2026-11-27T18:39:00Z'),
            gateAt('2026-11-27T18:40:00Z'),
        ]).toEqual(['too_early', 'go']);
    });
});

describe('sessionGate: 휴장', () => {
    const gateAt = (iso: string) =>
        sessionGate(sessionClockAt(utc(iso)), null).kind;

    it('주말은 쉰다', () => {
        expect(gateAt('2026-12-12T21:20:00Z')).toBe('holiday');
    });

    it('크리스마스 휴장일은 쉰다', () => {
        expect(gateAt('2026-12-25T21:20:00Z')).toBe('holiday');
    });

    it('독립기념일 대체 휴장일(7월 3일)은 쉰다', () => {
        expect(gateAt('2026-07-03T20:20:00Z')).toBe('holiday');
    });

    it('휴장일에는 이미 행이 있어도 휴장으로 답한다', () => {
        const clock = sessionClockAt(utc('2026-12-25T21:20:00Z'));

        expect(sessionGate(clock, { status: 'failed', attempts: 0 }).kind).toBe(
            'holiday'
        );
    });
});

describe('sessionGate: 기존 행', () => {
    const clock = sessionClockAt(utc('2026-12-09T21:45:00Z'));

    it('행이 없으면 첫 시도다', () => {
        expect(sessionGate(clock, null)).toEqual({ kind: 'go', attempts: 0 });
    });

    it('발행된 세션은 다시 쓰지 않는다', () => {
        expect(
            sessionGate(clock, { status: 'published', attempts: 1 }).kind
        ).toBe('exists');
    });

    it('표만 나간 세션도 끝난 세션이다', () => {
        expect(
            sessionGate(clock, { status: 'data_only', attempts: 1 }).kind
        ).toBe('exists');
    });

    it('실패했고 시도가 남았으면 다시 시도한다', () => {
        expect(sessionGate(clock, { status: 'failed', attempts: 1 })).toEqual({
            kind: 'retry',
            attempts: 1,
        });
    });

    it('실패가 시도 상한에 닿으면 포기한다', () => {
        expect(
            sessionGate(clock, { status: 'failed', attempts: MAX_ATTEMPTS })
                .kind
        ).toBe('exhausted');
    });

    it('이른 시각은 기존 행보다 먼저 판정한다', () => {
        const early = sessionClockAt(utc('2026-12-09T20:30:00Z'));

        expect(
            sessionGate(early, { status: 'published', attempts: 1 }).kind
        ).toBe('too_early');
    });
});

describe('isFinalTick', () => {
    it('22:55 UTC tick만 마지막이다(22:45는 아직 한 번 남았다)', () => {
        expect(
            [
                '2026-12-09T21:55:00Z',
                '2026-12-09T22:45:00Z',
                '2026-12-09T22:54:00Z',
                '2026-12-09T22:55:00Z',
                '2026-12-09T22:57:00Z',
                '2026-12-09T23:55:00Z',
            ].map(iso => isFinalTick(utc(iso)))
        ).toEqual([false, false, false, true, true, false]);
    });
});

describe('waitsForOfficialClose', () => {
    it('22시(UTC) 전의 tick만 공식 종가를 기다린다', () => {
        expect(
            [
                '2026-12-09T20:45:00Z',
                '2026-12-09T21:55:00Z',
                '2026-12-09T22:20:00Z',
                '2026-12-09T22:55:00Z',
            ].map(iso => waitsForOfficialClose(utc(iso)))
        ).toEqual([true, true, false, false]);
    });
});

describe('sessionClockAt: 개장 시각', () => {
    it('정규장 개장은 9:30 ET(570분)다', () => {
        expect(sessionClockAt(utc('2026-12-10T13:20:00Z')).openMinute).toBe(
            9 * 60 + 30
        );
    });
});

describe('isPreopenWindow', () => {
    const at = (iso: string) => isPreopenWindow(sessionClockAt(utc(iso)));

    it('개장 90분 전(8:00 ET)부터 60분 동안만 창이다', () => {
        expect(PREOPEN_LEAD_MINUTES).toBe(90);
        expect(PREOPEN_WINDOW_MINUTES).toBe(60);
        // 표준시(EST): 8:00 ET = 13:00 UTC.
        expect(at('2026-12-10T12:59:00Z')).toBe(false);
        expect(at('2026-12-10T13:00:00Z')).toBe(true);
        expect(at('2026-12-10T13:59:00Z')).toBe(true);
        expect(at('2026-12-10T14:00:00Z')).toBe(false);
    });

    it('서머타임(EDT)에는 같은 8:00 ET가 12:00 UTC다', () => {
        expect(at('2026-07-15T11:59:00Z')).toBe(false);
        expect(at('2026-07-15T12:00:00Z')).toBe(true);
        expect(at('2026-07-15T12:59:00Z')).toBe(true);
        expect(at('2026-07-15T13:00:00Z')).toBe(false);
    });

    it('EventBridge가 부르는 :20·:50 tick은 계절마다 창 안에 정확히 둘이다', () => {
        const ticks = (day: string) =>
            [12, 13].flatMap(hour =>
                [20, 50].map(minute => `${day}T${hour}:${minute}:00Z`)
            );

        expect(ticks('2026-12-10').filter(at)).toEqual([
            '2026-12-10T13:20:00Z',
            '2026-12-10T13:50:00Z',
        ]);
        expect(ticks('2026-07-15').filter(at)).toEqual([
            '2026-07-15T12:20:00Z',
            '2026-07-15T12:50:00Z',
        ]);
    });

    it('주말과 휴장일에는 창이 없다', () => {
        // 토요일, 크리스마스(금요일, NYSE 휴장).
        expect(at('2026-12-12T13:20:00Z')).toBe(false);
        expect(at('2026-12-25T13:20:00Z')).toBe(false);
    });

    it('반장일에도 개장 기준이라 창은 같다(마감만 13:00이다)', () => {
        // 2026-11-27(추수감사절 다음 날, 반장일): 8:20 ET = 13:20 UTC.
        expect(at('2026-11-27T13:20:00Z')).toBe(true);
        expect(sessionClockAt(utc('2026-11-27T13:20:00Z')).earlyClose).toBe(
            true
        );
    });

    it('하루의 어느 분에도 마감 글 창(마감 20분 뒤부터)과 겹치지 않는다', () => {
        // 표준시·서머타임 평일 하루를 5분 간격으로 훑는다.
        const overlaps = ['2026-12-10', '2026-07-15'].flatMap(day =>
            Array.from({ length: 24 * 12 }, (_, step) => {
                const clock = sessionClockAt(
                    utc(`${day}T00:00:00Z`) + step * 5 * 60_000
                );
                const closeOpen =
                    clock.minuteOfDay >=
                    clock.closeMinute + REPORT_DELAY_MINUTES;
                return isPreopenWindow(clock) && closeOpen ? [step] : [];
            }).flat()
        );

        expect(overlaps).toEqual([]);
    });
});

describe('existingRowGate', () => {
    it('행이 없으면 첫 시도, 끝난 행은 exists, failed는 상한까지 재시도한다', () => {
        expect(existingRowGate(null)).toEqual({ kind: 'go', attempts: 0 });
        expect(existingRowGate({ status: 'published', attempts: 1 })).toEqual({
            kind: 'exists',
        });
        expect(existingRowGate({ status: 'data_only', attempts: 2 })).toEqual({
            kind: 'exists',
        });
        expect(existingRowGate({ status: 'failed', attempts: 1 })).toEqual({
            kind: 'retry',
            attempts: 1,
        });
        expect(
            existingRowGate({ status: 'failed', attempts: MAX_ATTEMPTS })
        ).toEqual({ kind: 'exhausted' });
    });
});
