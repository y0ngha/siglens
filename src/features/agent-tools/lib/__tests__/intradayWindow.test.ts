import {
    CRYPTO_SESSION,
    US_EQUITY_SESSION,
    type Bar,
    type MarketSessionSpec,
} from '@y0ngha/siglens-core';
import {
    buildWindowView,
    fitsTimeframe,
    isShortOfHistory,
    parseWindowArgs,
    type WindowContext,
    type WindowOutcome,
    type WindowRequest,
    type WindowView,
} from '@/features/agent-tools/lib/intradayWindow';
import { INTRADAY_WINDOW_NOTES as NOTES } from '@/features/agent-tools/spec/getIntradayWindowStats';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';
import {
    HOURS_PER_DAY,
    MINUTES_PER_HOUR,
    MS_PER_MINUTE,
    MS_PER_SECOND,
} from '@/shared/config/time';
import { zonedWallClockToUtc } from '@/shared/lib/marketSessionDate';

const NEW_YORK = 'America/New_York';
const SEOUL = 'Asia/Seoul';
const US_OPEN = 9 * 60 + 30;
const US_CLOSE = 16 * 60;
const MINUTES_PER_DAY = HOURS_PER_DAY * MINUTES_PER_HOUR;

/** 거래소 시각으로 `[open, close)`를 채운 5분봉. 거래량은 모두 `volume`, 가격은 봉 순서대로 1씩 오른다. */
function sessionBars(
    date: string,
    volume: number,
    { open = US_OPEN, close = US_CLOSE, zone = NEW_YORK, minutes = 5 } = {}
): Bar[] {
    return Array.from({ length: (close - open) / minutes }, (_, i) => ({
        time:
            zonedWallClockToUtc(date, open + i * minutes, zone).getTime() /
            MS_PER_SECOND,
        open: 100 + i,
        high: 101.5 + i,
        low: 99.5 + i,
        close: 101 + i,
        volume,
    }));
}

function parse(args: Record<string, unknown>): WindowRequest {
    const request = parseWindowArgs(args);
    if ('error' in request) throw new Error(request.reason);
    return request;
}

function outcome(
    bars: readonly Bar[],
    args: Record<string, unknown>,
    now: string,
    over: Partial<WindowContext> = {}
): WindowOutcome {
    const at = new Date(now);
    return buildWindowView(bars, parse({ timeZone: 'exchange', ...args }), {
        timeframe: '5Min',
        timeZone: NEW_YORK,
        session: US_EQUITY_SESSION,
        now: at,
        dataAsOf: new Date(at.getTime() - MS_PER_MINUTE),
        delayMinutes: 0,
        isKrEquity: false,
        ...over,
    });
}

const view = (...args: Parameters<typeof outcome>): WindowView =>
    outcome(...args).view;

const volumes = (result: WindowView): [string, number | null][] =>
    result.sessions.map(row => [row.date, row.volume]);

const FIRST_HALF_HOUR = { from: '09:30', to: '10:00' };
/** 2027-01-04(월) ~ 01-08(금). 하루 봉 하나의 거래량이 100, 200, …, 500. */
const WEEK = ['04', '05', '06', '07', '08'].flatMap((day, i) =>
    sessionBars(`2027-01-${day}`, (i + 1) * 100)
);
const FRIDAY_AFTER_CLOSE = '2027-01-08T22:00:00Z';

describe('parseWindowArgs', () => {
    it('기본값은 사용자 시간대와 최근 5개 구간이다', () => {
        expect(parse({ from: '09:30', to: '10:00' })).toEqual({
            from: '09:30',
            to: '10:00',
            rounded: false,
            zone: 'user',
            sessions: 5,
            dates: null,
        });
    });

    it('5분 경계가 아닌 시각은 앞 경계로 내리고 표시한다', () => {
        expect(parse({ from: '09:32', to: '10:04' })).toMatchObject({
            from: '09:30',
            to: '10:00',
            rounded: true,
        });
        expect(parse({ from: '23:59', to: '00:09' })).toMatchObject({
            from: '23:55',
            to: '00:05',
            rounded: true,
        });
    });

    it.each([
        [{ from: '9:30', to: '10:00' }, 'from'],
        [{ from: '24:00', to: '10:00' }, 'from'],
        [{ from: '09:30', to: '10:60' }, 'to'],
        [{ from: '09:30' }, 'to'],
        [{ from: '09:30', to: '09:30' }, 'to'],
        [{ from: '09:30', to: '09:34' }, 'to'],
        [{ from: '09:30', to: '10:00', timeZone: 'KST' }, 'timeZone'],
        [{ from: '09:30', to: '10:00', sessions: 0 }, 'sessions'],
        [{ from: '09:30', to: '10:00', sessions: 11 }, 'sessions'],
        [{ from: '09:30', to: '10:00', sessions: 2.5 }, 'sessions'],
        [{ from: '09:30', to: '10:00', dates: [] }, 'dates'],
        [{ from: '09:30', to: '10:00', dates: ['2027-02-30'] }, 'dates'],
        [{ from: '09:30', to: '10:00', dates: '2027-01-05' }, 'dates'],
        [
            {
                from: '09:30',
                to: '10:00',
                dates: Array.from({ length: 11 }, () => '2027-01-05'),
            },
            'dates',
        ],
    ])('%j는 %s를 고치라고 거절한다', (args, argument) => {
        expect(parseWindowArgs(args)).toMatchObject({
            error: 'invalid_args',
            argument,
        });
    });

    it('양 끝 값의 sessions는 받고, 날짜는 중복 없이 오래된 순으로 둔다', () => {
        expect(parse({ ...FIRST_HALF_HOUR, sessions: 1 }).sessions).toBe(1);
        expect(parse({ ...FIRST_HALF_HOUR, sessions: 10 }).sessions).toBe(10);
        expect(
            parse({
                ...FIRST_HALF_HOUR,
                dates: ['2027-01-06', '2027-01-05', '2027-01-06'],
            }).dates
        ).toEqual(['2027-01-05', '2027-01-06']);
    });
});

describe('buildWindowView: 구간의 경계', () => {
    it('from의 봉은 넣고 to의 봉은 넣지 않는다', () => {
        const result = view(WEEK, FIRST_HALF_HOUR, FRIDAY_AFTER_CLOSE);
        expect(volumes(result)).toEqual([
            ['2027-01-04', 600],
            ['2027-01-05', 1200],
            ['2027-01-06', 1800],
            ['2027-01-07', 2400],
            ['2027-01-08', 3000],
        ]);
        expect(result.sessions.at(-1)).toEqual({
            date: '2027-01-08',
            volume: 3000,
            open: 100,
            high: 106.5,
            highAt: '2027-01-08T14:55:00.000Z',
            low: 99.5,
            lowAt: '2027-01-08T14:30:00.000Z',
            close: 106,
            bars: 6,
            expectedBars: 6,
            complete: true,
        });
        // 3000 ÷ ((600+1200+1800+2400)/4) = 2, 3000 ÷ 2400 = 1.25
        expect(result.comparison).toEqual({
            volumeVsAverage: 2,
            volumeVsPrevious: 1.25,
            sessionsCompared: 4,
            previousDate: '2027-01-07',
        });
        expect(result.latestSessionDate).toBe('2027-01-08');
        expect(result.dataThrough).toBe('2027-01-08T21:00:00.000Z');
        expect(result.notes).toEqual([NOTES.regularSessionOnly]);
    });

    it('sessions만큼 최근 것만 돌려준다', () => {
        const result = view(
            WEEK,
            { ...FIRST_HALF_HOUR, sessions: 2 },
            FRIDAY_AFTER_CLOSE
        );
        expect(volumes(result).map(([date]) => date)).toEqual([
            '2027-01-07',
            '2027-01-08',
        ]);
    });

    it('옮긴 구간은 실제로 잰 시각을 알린다', () => {
        const result = view(
            WEEK,
            { from: '09:31', to: '10:03' },
            FRIDAY_AFTER_CLOSE
        );
        expect(volumes(result).at(-1)).toEqual(['2027-01-08', 3000]);
        expect(result.notes).toContain(NOTES.rounded('09:30', '10:00', 5));
    });

    it('정규장 밖의 구간은 빈 목록과 이유를 준다', () => {
        const result = view(
            WEEK,
            { from: '17:00', to: '18:00' },
            FRIDAY_AFTER_CLOSE
        );
        expect(result.sessions).toEqual([]);
        expect(result.notes).toEqual([
            NOTES.regularSessionOnly,
            NOTES.outsideSession,
        ]);
    });
});

describe('buildWindowView: 끝나지 않은 최신 구간', () => {
    const uptoFriday = WEEK.filter(
        bar => bar.time * MS_PER_SECOND < Date.parse('2027-01-08T14:45:00Z')
    );

    it('구간이 끝나기 전에는 지금까지의 합이고 비교하지 않는다', () => {
        const result = view(
            uptoFriday,
            FIRST_HALF_HOUR,
            '2027-01-08T14:46:30Z'
        );
        expect(result.sessions.at(-1)).toMatchObject({
            date: '2027-01-08',
            volume: 1500,
            bars: 3,
            expectedBars: 6,
            complete: false,
        });
        expect(result.comparison.sessionsCompared).toBe(0);
        expect(result.comparison.volumeVsAverage).toBeNull();
        expect(result.dataThrough).toBe('2027-01-08T14:45:00.000Z');
        expect(result.notes).toEqual([
            NOTES.regularSessionOnly,
            NOTES.inProgress,
        ]);
    });

    it('끝난 시각까지로 다시 물으면 같은 길이끼리 비교한다', () => {
        const result = view(
            uptoFriday,
            { from: '09:30', to: '09:45' },
            '2027-01-08T14:46:30Z'
        );
        expect(result.sessions.at(-1)).toMatchObject({
            volume: 1500,
            complete: true,
        });
        expect(result.comparison).toMatchObject({
            volumeVsPrevious: 1.25,
            sessionsCompared: 4,
        });
        expect(result.notes).toEqual([NOTES.regularSessionOnly]);
    });

    it('지연 시세는 자료가 닿은 시각까지만 끝난 것으로 본다', () => {
        const bars = ['2027-01-07', '2027-01-08'].flatMap(date =>
            sessionBars(date, 10, { open: 540, close: 930, zone: SEOUL })
        );
        const at = new Date('2027-01-08T00:35:00Z'); // 09:35 KST
        const late = (delayMinutes: number) =>
            view(bars, { from: '09:00', to: '09:30' }, at.toISOString(), {
                timeZone: SEOUL,
                session: KR_EQUITY_SESSION,
                delayMinutes,
                dataAsOf: new Date(at.getTime() - delayMinutes * MS_PER_MINUTE),
            });
        expect(late(0).sessions.at(-1)?.complete).toBe(true);
        expect(late(20).sessions.at(-1)?.complete).toBe(false);
        expect(late(20).notes).toContain(NOTES.delayed(20));
        expect(late(20).dataThrough).toBe('2027-01-08T00:15:00.000Z');
    });

    it('아직 시작하지 않은 오늘 구간은 나오지 않고, 최신이 오늘이 아니라고 알린다', () => {
        const result = view(
            uptoFriday,
            { from: '13:00', to: '14:00', sessions: 2 },
            '2027-01-08T14:46:30Z'
        );
        expect(volumes(result).map(([date]) => date)).toEqual([
            '2027-01-06',
            '2027-01-07',
        ]);
        expect(result.notes).toContain(NOTES.newestNotLatest('2027-01-08'));
    });
});

describe('buildWindowView: 휴장일과 반장', () => {
    // 2026-11-26은 추수감사절 휴장, 11-27은 13:00에 닫는다.
    const bars = [
        ...sessionBars('2026-11-24', 100),
        ...sessionBars('2026-11-25', 100),
        ...sessionBars('2026-11-27', 300, { close: 13 * 60 }),
    ];
    const now = '2026-11-27T22:00:00Z';

    it('휴장일과 주말은 구간을 만들지 않는다', () => {
        const result = view(bars, { ...FIRST_HALF_HOUR, sessions: 3 }, now);
        expect(volumes(result).map(([date]) => date)).toEqual([
            '2026-11-24',
            '2026-11-25',
            '2026-11-27',
        ]);
        expect(result.comparison).toMatchObject({
            volumeVsAverage: 3,
            sessionsCompared: 2,
        });
    });

    it('반장이 잘라 낸 구간은 온전한 날과 비교하지 않는다', () => {
        const result = view(
            bars,
            { from: '12:30', to: '13:30', sessions: 3 },
            now
        );
        expect(result.sessions.at(-1)).toMatchObject({
            date: '2026-11-27',
            volume: 1800,
            bars: 6,
            expectedBars: 6,
            complete: true,
        });
        expect(result.sessions.at(0)).toMatchObject({ expectedBars: 12 });
        expect(result.comparison.sessionsCompared).toBe(0);
        expect(result.notes).toContain(NOTES.nothingComparable);
    });

    it('반장에 없는 오후 구간은 전 거래일이 최신이라고 알린다', () => {
        const result = view(
            bars,
            { from: '14:00', to: '15:00', sessions: 2 },
            now
        );
        expect(volumes(result).map(([date]) => date)).toEqual([
            '2026-11-24',
            '2026-11-25',
        ]);
        expect(result.notes).toContain(NOTES.newestNotLatest('2026-11-27'));
    });
});

describe('buildWindowView: 사용자 시간대와 서머타임', () => {
    // 2027-03-14에 미국 서머타임이 시작한다. 23:30 KST는 그 전에는 개장, 그 뒤에는 개장 한 시간 뒤다.
    const bars = [
        '2027-03-11',
        '2027-03-12',
        '2027-03-15',
        '2027-03-16',
    ].flatMap((date, i) => sessionBars(date, (i + 1) * 10));
    const inSeoul = (args: Record<string, unknown>) =>
        view(bars, { timeZone: 'user', ...args }, '2027-03-16T22:00:00Z', {
            timeZone: SEOUL,
        });

    it('같은 서울 시각이 거래소의 다른 시각을 가리키면 비교하지 않는다', () => {
        const result = inSeoul({ from: '23:30', to: '23:45', sessions: 4 });
        expect(result.sessions.map(row => [row.date, row.open])).toEqual([
            ['2027-03-11', 100],
            ['2027-03-12', 100],
            ['2027-03-15', 112],
            ['2027-03-16', 112],
        ]);
        // 서머타임 뒤의 3-15만 3-16과 같은 위치다.
        expect(result.comparison).toMatchObject({
            sessionsCompared: 1,
            previousDate: '2027-03-15',
        });
    });

    it('자정을 넘는 구간은 시작한 날의 날짜를 쓴다', () => {
        const result = inSeoul({ from: '23:30', to: '00:30', sessions: 1 });
        expect(result.sessions).toMatchObject([
            {
                date: '2027-03-16',
                bars: 12,
                highAt: '2027-03-16T15:25:00.000Z',
            },
        ]);
        expect(result.sessions[0]).not.toHaveProperty('sessionDate');
    });

    it('새벽 구간은 거래소의 거래일을 따로 싣는다', () => {
        const result = inSeoul({ from: '01:00', to: '02:00', sessions: 1 });
        expect(result.sessions).toMatchObject([
            { date: '2027-03-17', sessionDate: '2027-03-16' },
        ]);
    });
});

describe('buildWindowView: 고른 날짜', () => {
    const pick = (dates: string[], now = FRIDAY_AFTER_CLOSE) =>
        view(WEEK, { ...FIRST_HALF_HOUR, dates }, now);

    it('고른 날짜끼리만 비교한다', () => {
        const result = pick(['2027-01-05', '2027-01-08']);
        expect(volumes(result)).toEqual([
            ['2027-01-05', 1200],
            ['2027-01-08', 3000],
        ]);
        expect(result.comparison).toEqual({
            volumeVsAverage: 2.5,
            volumeVsPrevious: 2.5,
            sessionsCompared: 1,
            previousDate: '2027-01-05',
        });
        expect(result.notes).toEqual([NOTES.regularSessionOnly]);
    });

    it('최신이 아닌 두 날도 비교하고, 최신이 아니라는 안내는 붙이지 않는다', () => {
        const result = pick(['2027-01-04', '2027-01-06']);
        expect(result.comparison).toMatchObject({
            volumeVsPrevious: 3,
            sessionsCompared: 1,
            previousDate: '2027-01-04',
        });
        expect(result.notes).toEqual([NOTES.regularSessionOnly]);
    });

    it('셋 이상이면 앞선 날들의 평균과도 비교한다', () => {
        expect(
            pick(['2027-01-04', '2027-01-06', '2027-01-07']).comparison
        ).toMatchObject({
            // 2400 ÷ ((600 + 1800) / 2), 2400 ÷ 1800
            volumeVsAverage: 2,
            volumeVsPrevious: 1.33,
            sessionsCompared: 2,
        });
    });

    it('최근 10개 구간보다 앞선 날도 봉이 닿아 있으면 집계한다', () => {
        // 2026-12-14(월)부터 01-08(금)까지의 거래일. 첫 날은 최신부터 18번째다.
        const holidays = ['2026-12-25', '2027-01-01'];
        const days = Array.from(
            { length: 26 },
            (_, i) => new Date(Date.UTC(2026, 11, 14 + i))
        )
            .filter(day => ![0, 6].includes(day.getUTCDay()))
            .map(day => day.toISOString().slice(0, 10))
            .filter(date => !holidays.includes(date));
        expect(days).toHaveLength(18);
        const result = outcome(
            days.flatMap((date, i) => sessionBars(date, (i + 1) * 100)),
            { ...FIRST_HALF_HOUR, dates: ['2026-12-14', '2026-12-15'] },
            FRIDAY_AFTER_CLOSE
        );
        expect(volumes(result.view)).toEqual([
            ['2026-12-14', 600],
            ['2026-12-15', 1200],
        ]);
        expect(result.view.comparison).toMatchObject({
            volumeVsPrevious: 2,
            previousDate: '2026-12-14',
        });
        expect(result.missing).toEqual([]);
    });

    it('하루만 고르면 비교가 없고, 없는 날짜는 이름을 알린다', () => {
        const result = pick(['2027-01-02', '2027-01-07']);
        expect(volumes(result)).toEqual([['2027-01-07', 2400]]);
        expect(result.comparison.sessionsCompared).toBe(0);
        expect(result.notes).toEqual([
            NOTES.regularSessionOnly,
            NOTES.datesMissing.notTradingDate(['2027-01-02']),
        ]);
    });

    it('고른 가장 오래된 날의 첫 봉이 늦어도 그날을 비교에서 잃지 않는다', () => {
        const opening = Date.parse('2027-01-05T14:30:00Z') / MS_PER_SECOND;
        const result = view(
            WEEK.filter(bar => bar.time !== opening),
            { ...FIRST_HALF_HOUR, dates: ['2027-01-05', '2027-01-08'] },
            FRIDAY_AFTER_CLOSE
        );
        expect(result.comparison).toMatchObject({
            volumeVsPrevious: 3,
            previousDate: '2027-01-05',
        });
    });

    it('봉이 없는 날을 고르면 비교에 넣지 않는다', () => {
        const result = view(
            WEEK.filter(
                bar =>
                    !new Date(bar.time * MS_PER_SECOND)
                        .toISOString()
                        .startsWith('2027-01-05')
            ),
            { ...FIRST_HALF_HOUR, dates: ['2027-01-05', '2027-01-08'] },
            FRIDAY_AFTER_CLOSE
        );
        expect(result.sessions.at(0)).toMatchObject({ bars: 0, volume: null });
        expect(result.comparison.sessionsCompared).toBe(0);
        expect(result.notes).toEqual([
            NOTES.regularSessionOnly,
            NOTES.nothingComparable,
            NOTES.gaps,
        ]);
    });

    it('가장 오래된 날에 봉이 없어도 뒤의 날들끼리는 비교한다', () => {
        const result = view(
            WEEK.filter(
                bar =>
                    !new Date(bar.time * MS_PER_SECOND)
                        .toISOString()
                        .startsWith('2027-01-05')
            ),
            {
                ...FIRST_HALF_HOUR,
                dates: ['2027-01-05', '2027-01-06', '2027-01-08'],
            },
            FRIDAY_AFTER_CLOSE
        );
        expect(result.sessions).toHaveLength(3);
        expect(result.comparison).toEqual({
            volumeVsAverage: 1.67,
            volumeVsPrevious: 1.67,
            sessionsCompared: 1,
            previousDate: '2027-01-06',
        });
    });

    it('오늘 구간이 진행 중이면 고른 날짜와도 비교하지 않는다', () => {
        const result = pick(
            ['2027-01-05', '2027-01-08'],
            '2027-01-08T14:46:30Z'
        );
        expect(result.comparison.sessionsCompared).toBe(0);
        expect(result.notes).toContain(NOTES.inProgress);
    });
});

describe('buildWindowView: 자료의 빈틈과 24시간 시장', () => {
    it('기대한 봉의 90%에 못 미치면 알리고, 딱 90%면 알리지 않는다', () => {
        const day = (count: number) =>
            sessionBars('2027-01-08', 10).slice(0, count);
        const window = { from: '09:30', to: '11:10', sessions: 1 };
        // 구간은 20개 봉이다.
        expect(view(day(18), window, FRIDAY_AFTER_CLOSE).notes).toEqual([
            NOTES.regularSessionOnly,
        ]);
        expect(view(day(17), window, FRIDAY_AFTER_CLOSE).notes).toEqual([
            NOTES.regularSessionOnly,
            NOTES.gaps,
        ]);
    });

    it('이력이 짧으면 몇 개뿐인지 알린다', () => {
        const result = view(
            WEEK,
            { ...FIRST_HALF_HOUR, sessions: 8 },
            FRIDAY_AFTER_CLOSE
        );
        expect(result.notes).toContain(NOTES.fewerSessions(5, 8));
    });

    it('코인은 주말에도 구간이 있고 정규장 안내를 붙이지 않는다', () => {
        const bars = ['2027-01-09', '2027-01-10'].flatMap((date, i) =>
            sessionBars(date, 0.1 * (i + 1), {
                open: 0,
                close: MINUTES_PER_DAY,
                zone: 'UTC',
            })
        );
        const result = view(
            bars,
            { from: '10:00', to: '10:15', sessions: 2 },
            '2027-01-10T23:00:00Z',
            { timeZone: 'UTC', session: CRYPTO_SESSION as MarketSessionSpec }
        );
        // 0.1을 세 번 더한 0.30000000000000004의 잡음은 나가지 않는다.
        expect(volumes(result)).toEqual([
            ['2027-01-09', 0.3],
            ['2027-01-10', 0.6],
        ]);
        expect(result.latestSessionDate).toBeNull();
        expect(result.notes).toEqual([NOTES.alwaysOpen]);
    });
});

describe('15분봉', () => {
    it('구간의 두 끝이 15분 경계일 때만 쓸 수 있다', () => {
        expect(fitsTimeframe({ from: '09:30', to: '10:00' }, '15Min')).toBe(
            true
        );
        expect(fitsTimeframe({ from: '09:35', to: '10:00' }, '15Min')).toBe(
            false
        );
        expect(fitsTimeframe({ from: '09:30', to: '10:05' }, '15Min')).toBe(
            false
        );
        expect(fitsTimeframe({ from: '09:35', to: '10:05' }, '5Min')).toBe(
            true
        );
    });

    it('기대 봉 수를 봉 주기로 세고 주기를 바꿨다고 알린다', () => {
        const bars = sessionBars('2027-01-08', 30, { minutes: 15 });
        const result = view(
            bars,
            { ...FIRST_HALF_HOUR, sessions: 1 },
            FRIDAY_AFTER_CLOSE,
            { timeframe: '15Min' }
        );
        expect(result.sessions).toMatchObject([
            { volume: 60, bars: 2, expectedBars: 2 },
        ]);
        expect(result.notes).toEqual([
            NOTES.regularSessionOnly,
            NOTES.coarser('15Min'),
        ]);
    });

    it('공급자가 요청한 과거까지 주지 않아 모자랄 때만 다시 읽을 이유가 된다', () => {
        const short = (args: Record<string, unknown>, from: string) => {
            const all = { ...FIRST_HALF_HOUR, ...args };
            return isShortOfHistory(
                WEEK,
                outcome(WEEK, all, FRIDAY_AFTER_CLOSE),
                parse(all),
                new Date(from),
                US_EQUITY_SESSION
            );
        };
        const FAR = '2026-12-24T00:00:00Z';
        expect(short({ sessions: 8 }, FAR)).toBe(true);
        // 첫 봉이 요청한 시작에서 5일 안이면 주말·연휴일 뿐이다.
        expect(short({ sessions: 8 }, '2026-12-31T00:00:00Z')).toBe(false);
        // 요청한 만큼 나왔으면 다시 읽지 않는다.
        expect(short({ sessions: 5 }, FAR)).toBe(false);
        // 고른 날짜는 이력이 닿지 않아 빠졌을 때만이다. 휴장일과 앞으로 올 날은 다시 읽어도 나오지 않는다.
        expect(short({ dates: ['2026-12-30', '2027-01-08'] }, FAR)).toBe(true);
        expect(short({ dates: ['2027-01-02', '2027-01-11'] }, FAR)).toBe(false);
    });

    it('24시간 시장은 휴장이 없어 하루만 늦어도 이력이 짧은 것이다', () => {
        const bars = sessionBars('2027-01-08', 1, {
            open: 0,
            close: MINUTES_PER_DAY,
            zone: 'UTC',
        });
        const args = { from: '10:00', to: '11:00', sessions: 5 };
        const crypto = { timeZone: 'UTC', session: CRYPTO_SESSION };
        const short = (session: MarketSessionSpec) =>
            isShortOfHistory(
                bars,
                outcome(bars, args, FRIDAY_AFTER_CLOSE, crypto),
                parse(args),
                new Date('2027-01-06T00:00:00Z'),
                session
            );
        expect(short(CRYPTO_SESSION)).toBe(true);
        expect(short(US_EQUITY_SESSION)).toBe(false);
        expect(
            isShortOfHistory(
                [],
                outcome(bars, args, FRIDAY_AFTER_CLOSE, crypto),
                parse(args),
                new Date('2026-12-01T00:00:00Z'),
                CRYPTO_SESSION
            )
        ).toBe(false);
    });
});

describe('고른 날짜에 구간이 없는 이유', () => {
    const missing = (
        args: Record<string, unknown>,
        now: string,
        bars: readonly Bar[] = WEEK,
        over: Partial<WindowContext> = {}
    ) => {
        return outcome(bars, { ...FIRST_HALF_HOUR, ...args }, now, over);
    };

    it('개장 전의 오늘, 장중의 뒤 시간대, 앞으로 올 날은 아직 시작하지 않은 것이다', () => {
        // 08:00 ET.
        const early = missing(
            { dates: ['2027-01-08'] },
            '2027-01-08T13:00:00Z',
            WEEK.slice(0, -78)
        );
        expect(early.missing).toEqual([
            { date: '2027-01-08', reason: 'notStarted' },
        ]);
        expect(early.view.notes).toContain(
            NOTES.datesMissing.notStarted(['2027-01-08'])
        );
        // 10:46 ET에 14:00부터의 구간.
        expect(
            missing(
                {
                    from: '14:00',
                    to: '15:00',
                    dates: ['2027-01-08', '2027-01-11'],
                },
                '2027-01-08T15:46:00Z'
            ).missing.map(({ reason }) => reason)
        ).toEqual(['notStarted', 'notStarted']);
    });

    it('한국 종목과 코인의 오늘도 같다', () => {
        const korean = ['2027-01-06', '2027-01-07'].flatMap(date =>
            sessionBars(date, 1, { open: 540, close: 930, zone: SEOUL })
        );
        expect(
            missing(
                { from: '14:00', to: '15:00', dates: ['2027-01-08'] },
                '2027-01-08T01:00:00Z',
                korean,
                { timeZone: SEOUL, session: KR_EQUITY_SESSION }
            ).missing
        ).toEqual([{ date: '2027-01-08', reason: 'notStarted' }]);
        const coin = sessionBars('2027-01-08', 1, {
            open: 0,
            close: 600,
            zone: 'UTC',
        });
        expect(
            missing(
                {
                    from: '14:00',
                    to: '15:00',
                    dates: ['2027-01-08', '2027-01-05'],
                },
                '2027-01-08T10:00:00Z',
                coin,
                { timeZone: 'UTC', session: CRYPTO_SESSION }
            ).missing
        ).toEqual([
            { date: '2027-01-05', reason: 'tooFarBack' },
            { date: '2027-01-08', reason: 'notStarted' },
        ]);
    });

    it('반장에서는 구간 전에 장이 닫힌 것이고, 어느 날에도 없는 시간은 정규장 밖이다', () => {
        const bars = [
            ...sessionBars('2026-11-25', 1),
            ...sessionBars('2026-11-27', 1, { close: 13 * 60 }),
        ];
        const now = '2026-11-27T23:30:00Z';
        const halfDay = missing(
            { from: '14:00', to: '15:00', dates: ['2026-11-25', '2026-11-27'] },
            now,
            bars
        );
        expect(halfDay.view.sessions.map(({ date }) => date)).toEqual([
            '2026-11-25',
        ]);
        expect(halfDay.view.notes).toContain(
            NOTES.datesMissing.closedBefore(['2026-11-27'])
        );
        // 닫힌 시각에 딱 시작하는 구간도 닫힌 뒤다.
        expect(
            missing(
                { from: '13:00', to: '14:00', dates: ['2026-11-27'] },
                now,
                bars
            ).missing
        ).toEqual([{ date: '2026-11-27', reason: 'closedBefore' }]);
        expect(
            missing(
                { from: '08:00', to: '09:30', dates: ['2026-11-27'] },
                now,
                bars
            ).missing
        ).toEqual([{ date: '2026-11-27', reason: 'outsideHours' }]);
    });

    it.each([
        [
            '정상 거래일의 마감 뒤',
            { from: '17:00', to: '18:00', dates: ['2027-01-08'] },
            {},
        ],
        [
            '서울 아침 시각으로 물은 미국 종목',
            { from: '07:00', to: '08:00', dates: ['2027-01-08'] },
            { timeZone: SEOUL },
        ],
        [
            '한국 종목의 마감 뒤',
            { from: '16:00', to: '17:00', dates: ['2027-01-08'] },
            { timeZone: SEOUL, session: KR_EQUITY_SESSION },
        ],
        [
            '반장이어도 평소 마감 뒤',
            { from: '16:00', to: '17:00', dates: ['2026-11-27'] },
            {},
        ],
    ])(
        '%s 구간은 일찍 닫힌 날이 아니라 정규장 밖이다',
        (_label, args, over) => {
            const { missing: rows, view: result } = missing(
                args,
                '2027-01-09T12:00:00Z',
                WEEK,
                over
            );
            expect(rows).toEqual([
                { date: args.dates[0], reason: 'outsideHours' },
            ]);
            expect(result.notes).toContain(
                NOTES.datesMissing.outsideHours(args.dates)
            );
        }
    );

    it('빠진 날짜는 거래소 달력의 거래일이라고 밝힌다', () => {
        for (const reason of [
            'notStarted',
            'closedBefore',
            'outsideHours',
            'tooFarBack',
        ] as const)
            expect(NOTES.datesMissing[reason](['2027-01-08'])).toContain(
                'trading date 2027-01-08 (exchange calendar'
            );
    });

    it('이력이 닿지 않는 거래일과 휴장일을 한 문장씩 따로 말한다', () => {
        const result = missing(
            {
                dates: ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-08'],
            },
            FRIDAY_AFTER_CLOSE
        );
        expect(result.view.notes).toEqual([
            NOTES.regularSessionOnly,
            NOTES.datesMissing.tooFarBack(['2026-12-30', '2026-12-31']),
            NOTES.datesMissing.notTradingDate(['2027-01-01']),
        ]);
    });

    it('사용자 시간대로 다음 날 새벽에 적히는 구간도 그 거래일의 것으로 본다', () => {
        expect(
            missing(
                { from: '02:00', to: '03:00', dates: ['2027-01-08'] },
                // 금요일 11:00 ET. 이 구간은 서울의 토요일 새벽(12:00 ET)에 시작한다.
                '2027-01-08T16:00:00Z',
                WEEK,
                { timeZone: SEOUL }
            ).missing
        ).toEqual([{ date: '2027-01-08', reason: 'notStarted' }]);
    });
});
