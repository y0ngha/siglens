import {
    MAX_ATTEMPTS,
    isFinalTick,
    sessionClockAt,
    sessionGate,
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

    it('EDT 20:19 UTC(16:19 ET)는 너무 이르다', () => {
        expect(gateAt('2026-07-15T20:19:00Z')).toBe('too_early');
    });

    it('EDT 20:20 UTC(16:20 ET)부터 쓴다', () => {
        expect(gateAt('2026-07-15T20:20:00Z')).toBe('go');
    });

    it('EST 20:20 UTC(15:20 ET)는 너무 이르다', () => {
        expect(gateAt('2026-12-09T20:20:00Z')).toBe('too_early');
    });

    it('EST 21:19 UTC는 이르고 21:20 UTC부터 쓴다', () => {
        expect([
            gateAt('2026-12-09T21:19:00Z'),
            gateAt('2026-12-09T21:20:00Z'),
        ]).toEqual(['too_early', 'go']);
    });

    it('서머타임이 시작된 첫 월요일(3월 9일)에는 20:20 UTC가 이미 16:20 ET다', () => {
        expect([
            gateAt('2026-03-06T20:20:00Z'),
            gateAt('2026-03-09T20:20:00Z'),
        ]).toEqual(['too_early', 'go']);
    });

    it('서머타임이 끝난 첫 월요일(11월 2일)에는 20:20 UTC가 다시 15:20 ET다', () => {
        expect([
            gateAt('2026-10-30T20:20:00Z'),
            gateAt('2026-11-02T20:20:00Z'),
        ]).toEqual(['go', 'too_early']);
    });

    it('반장일은 13:20 ET(18:20 UTC)부터 쓴다', () => {
        expect([
            gateAt('2026-11-27T18:19:00Z'),
            gateAt('2026-11-27T18:20:00Z'),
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
    const clock = sessionClockAt(utc('2026-12-09T21:30:00Z'));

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
    it('22시대 tick만 마지막이다', () => {
        expect([
            isFinalTick(utc('2026-12-09T21:20:00Z')),
            isFinalTick(utc('2026-12-09T22:20:00Z')),
        ]).toEqual([false, true]);
    });
});
