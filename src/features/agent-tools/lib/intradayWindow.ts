import {
    computeSessionWindowStats,
    isIsoDate,
    SESSION_WINDOW_SESSIONS,
    type Bar,
    type MarketSessionSpec,
    type SessionWindowComparison,
    type SessionWindowDay,
    type SessionWindowOptions,
} from '@y0ngha/siglens-core';
import {
    INTRADAY_WINDOW_NOTES,
    WINDOW_SESSIONS_DEFAULT,
    WINDOW_TIME_ZONES,
} from '@/features/agent-tools/spec/getIntradayWindowStats';
import {
    MINUTES_PER_HOUR,
    MS_PER_DAY,
    MS_PER_MINUTE,
    MS_PER_SECOND,
} from '@/shared/config/time';
import { addUtcIsoDays } from '@/shared/lib/isoDate';
import {
    isTradingDate,
    sessionCloseUtcOnDate,
    zonedDate,
    zonedWallClockToUtc,
} from '@/shared/lib/marketSessionDate';

/** 이 도구가 쓰는 봉 주기. 5분봉이 먼저이고, 5분봉이 충분히 먼 과거까지 오지 않을 때만 15분봉을 쓴다. */
export type WindowTimeframe = '5Min' | '15Min';
/** 봉 주기의 길이(분). */
export const TIMEFRAME_MINUTES: Readonly<Record<WindowTimeframe, number>> = {
    '5Min': 5,
    '15Min': 15,
};

const CLOCK_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const NOON_MINUTE = 12 * MINUTES_PER_HOUR;
type ScheduledSession = Extract<MarketSessionSpec, { kind: 'scheduled' }>;
/** 끝난 구간의 봉 수가 기대한 수의 이 비율보다 적으면 자료가 빠졌다고 알린다. */
const FULL_BARS_RATIO = 0.9;
/** 2진 부동소수 잡음(`250.10000000000002`)만 걷어 낸다. */
const SIGNIFICANT_DIGITS = 12;

/** 검사를 통과한 도구 인자. */
export interface WindowRequest {
    /** 봉 경계에 맞춘 `HH:mm`. */
    from: string;
    to: string;
    /** 받은 시각이 봉 경계가 아니어서 옮겼다. */
    rounded: boolean;
    zone: (typeof WINDOW_TIME_ZONES)[number];
    sessions: number;
    /** 거래소 달력의 거래일. 주지 않았으면 `null`. */
    dates: readonly string[] | null;
}

/** 인자 거절. 어느 인자를 왜 고쳐야 하는지 적는다. */
interface WindowInvalidArgs {
    error: 'invalid_args';
    argument: 'from' | 'to' | 'timeZone' | 'sessions' | 'dates';
    reason: string;
}

const invalid = (
    argument: WindowInvalidArgs['argument'],
    reason: string
): WindowInvalidArgs => ({ error: 'invalid_args', argument, reason });

function clockMinutes(value: unknown): number | null {
    const match = typeof value === 'string' ? CLOCK_RE.exec(value) : null;
    return match === null
        ? null
        : Number(match[1]) * MINUTES_PER_HOUR + Number(match[2]);
}

function clockText(minutes: number): string {
    const two = (value: number): string => String(value).padStart(2, '0');
    return `${two(Math.floor(minutes / MINUTES_PER_HOUR))}:${two(minutes % MINUTES_PER_HOUR)}`;
}

const isZone = (value: unknown): value is WindowRequest['zone'] =>
    WINDOW_TIME_ZONES.some(zone => zone === value);

const isSessionCount = (value: unknown): value is number =>
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= SESSION_WINDOW_SESSIONS.min &&
    value <= SESSION_WINDOW_SESSIONS.max;

const isDateList = (value: unknown): value is string[] =>
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= SESSION_WINDOW_SESSIONS.max &&
    value.every(item => typeof item === 'string' && isIsoDate(item));

/**
 * 인자를 읽는다. 5분 경계가 아닌 시각은 앞 경계로 내린다. 봉 하나를 쪼갤 수 없고, 뒤로 올리면 "지금까지"를 물은 구간의 끝이
 * 아직 오지 않은 시각이 되기 때문이다. 두 시각이 같은 봉에 들면 잴 구간이 없어 거절한다. `timeZone`이 없으면 `defaultZone`이다.
 */
export function parseWindowArgs(
    args: Record<string, unknown>,
    defaultZone: WindowRequest['zone'] = 'user'
): WindowRequest | WindowInvalidArgs {
    const from = clockMinutes(args.from);
    const to = clockMinutes(args.to);
    if (from === null)
        return invalid('from', 'from must be HH:mm (00:00-23:59)');
    if (to === null) return invalid('to', 'to must be HH:mm (00:00-23:59)');
    const {
        timeZone = defaultZone,
        sessions = WINDOW_SESSIONS_DEFAULT,
        dates,
    } = args;
    if (!isZone(timeZone))
        return invalid(
            'timeZone',
            `timeZone must be one of ${WINDOW_TIME_ZONES.join(', ')}`
        );
    if (!isSessionCount(sessions))
        return invalid(
            'sessions',
            `sessions must be a whole number from ${SESSION_WINDOW_SESSIONS.min} to ${SESSION_WINDOW_SESSIONS.max}`
        );
    if (dates !== undefined && !isDateList(dates))
        return invalid(
            'dates',
            `dates must be 1 to ${SESSION_WINDOW_SESSIONS.max} real dates as YYYY-MM-DD`
        );
    const step = TIMEFRAME_MINUTES['5Min'];
    const start = from - (from % step);
    const end = to - (to % step);
    if (start === end)
        return invalid(
            'to',
            `the window must cover at least one ${step}-minute bar`
        );
    return {
        from: clockText(start),
        to: clockText(end),
        rounded: start !== from || end !== to,
        zone: timeZone,
        sessions,
        dates: dates === undefined ? null : [...new Set(dates)].toSorted(),
    };
}

/** 구간의 두 끝이 이 봉 주기의 경계인가. */
export function fitsTimeframe(
    request: Pick<WindowRequest, 'from' | 'to'>,
    timeframe: WindowTimeframe
): boolean {
    return [request.from, request.to].every(
        clock => (clockMinutes(clock) ?? 0) % TIMEFRAME_MINUTES[timeframe] === 0
    );
}

/** 계산에 필요한 나머지 입력. */
export interface WindowContext {
    timeframe: WindowTimeframe;
    /** `from`·`to`를 읽는 IANA 시간대. */
    timeZone: string;
    session: MarketSessionSpec;
    now: Date;
    /** 이 시각까지의 거래가 봉에 들어왔다고 본다(공급자 지연과 봉 캐시 수명을 뺀 시각). */
    dataAsOf: Date;
    delayMinutes: number;
}

/** 한 날짜의 구간 집계. */
interface WindowRow {
    date: string;
    sessionDate?: string;
    volume: number | null;
    open: number | null;
    high: number | null;
    highAt: string | null;
    low: number | null;
    lowAt: string | null;
    close: number | null;
    bars: number;
    expectedBars: number;
    complete: boolean;
}

/** 도구 결과에 싣는 구간 통계. */
export interface WindowView {
    latestSessionDate: string | null;
    dataThrough: string;
    sessions: WindowRow[];
    comparison: SessionWindowComparison;
    notes: string[];
}

/** 고른 날짜에 구간이 없는 이유. */
type MissingReason =
    /** 아직 시작하지 않았다(오늘의 뒤 시간대, 앞으로 올 날). */
    | 'notStarted'
    /** 평소에는 장중인 시각인데 그날은 그 전에 장이 닫혔다(반장). */
    | 'closedBefore'
    /** 그날의 정규장 시간과 겹치지 않는다. */
    | 'outsideHours'
    /** 거래일이 아니다. */
    | 'notTradingDate'
    /** 봉이나 최근 10개 구간이 그날까지 닿지 않는다. */
    | 'tooFarBack';

/** 구간을 내지 못한 날짜. */
interface MissingDate {
    date: string;
    reason: MissingReason;
}

/** 계산 결과와, 다시 읽을지 정하는 데 쓰는 빠진 날짜. */
export interface WindowOutcome {
    view: WindowView;
    missing: MissingDate[];
}

/** 거래소 시간대의 자정부터 센 그날의 개장 시각. 날짜의 정오로 물어 서머타임 전환일에도 그날의 값을 받는다. */
function sessionOpenUtc(session: ScheduledSession, date: string): Date {
    const noon = zonedWallClockToUtc(date, NOON_MINUTE, session.timeZone);
    return zonedWallClockToUtc(
        date,
        session.openMinuteFor?.(noon) ?? session.openMinute,
        session.timeZone
    );
}

/** `date`에 구간이 나오지 않은 이유. 이미 나온 날짜에는 부르지 않는다. */
function missingReason(
    date: string,
    request: WindowRequest,
    { session, timeZone, now }: WindowContext
): MissingReason {
    const spanOn = (localDate: string): { start: Date; end: Date } => ({
        start: zonedWallClockToUtc(
            localDate,
            clockMinutes(request.from) ?? 0,
            timeZone
        ),
        end: windowEnd(localDate, request, timeZone),
    });
    if (session.kind === 'always-open')
        return spanOn(date).start > now ? 'notStarted' : 'tooFarBack';
    if (!isTradingDate(session, date)) return 'notTradingDate';
    const open = sessionOpenUtc(session, date);
    const close = sessionCloseUtcOnDate(session, date);
    // 사용자 시간대의 구간은 앞뒤 날짜로 적혀도 이 거래일에 걸칠 수 있다.
    const spans = [-1, 0, 1].map(offset => spanOn(addUtcIsoDays(date, offset)));
    const overlapping = spans.find(
        ({ start, end }) => start < close && end > open
    );
    if (overlapping !== undefined)
        return overlapping.start > now || open > now
            ? 'notStarted'
            : 'tooFarBack';
    // 평소라면 장중인 시각인데 그날만 일찍 닫힌 경우다. 평소 마감 뒤의 구간은 반장이어도 정규장 밖이다.
    const normalClose = zonedWallClockToUtc(
        date,
        session.closeMinute,
        session.timeZone
    );
    const isInCutPart = spans.some(
        ({ start }) => start >= close && start < normalClose
    );
    return isInCutPart ? 'closedBefore' : 'outsideHours';
}

/** 빠진 날짜를 이유마다 한 문장으로. */
const missingNotes = (missing: readonly MissingDate[]): string[] =>
    [...new Set(missing.map(({ reason }) => reason))].map(reason =>
        INTRADAY_WINDOW_NOTES.datesMissing[reason](
            missing.filter(item => item.reason === reason).map(m => m.date)
        )
    );

const NO_COMPARISON: SessionWindowComparison = {
    volumeVsAverage: null,
    volumeVsPrevious: null,
    sessionsCompared: 0,
    previousDate: null,
};

const trimNoise = (value: number | null): number | null =>
    value === null ? null : Number(value.toPrecision(SIGNIFICANT_DIGITS));

const isoAt = (seconds: number | null): string | null =>
    seconds === null ? null : new Date(seconds * MS_PER_SECOND).toISOString();

function toRow(day: SessionWindowDay, timeframe: WindowTimeframe): WindowRow {
    return {
        date: day.date,
        ...(day.sessionDate === day.date
            ? {}
            : { sessionDate: day.sessionDate }),
        volume: trimNoise(day.volume),
        open: trimNoise(day.open),
        high: trimNoise(day.high),
        highAt: isoAt(day.highAt),
        low: trimNoise(day.low),
        lowAt: isoAt(day.lowAt),
        close: trimNoise(day.close),
        bars: day.bars,
        expectedBars: Math.round(
            day.marketMinutes / TIMEFRAME_MINUTES[timeframe]
        ),
        complete: day.complete,
    };
}

/** 현지 날짜 `date`에 시작하는 구간이 끝나는 시각. */
function windowEnd(
    date: string,
    request: WindowRequest,
    timeZone: string
): Date {
    const endDate = request.to > request.from ? date : addUtcIsoDays(date, 1);
    return zonedWallClockToUtc(
        endDate,
        clockMinutes(request.to) ?? 0,
        timeZone
    );
}

/** 봉이 고른 구간들 중 하나에 들어 있는가. */
const isInside = (bar: Bar, days: readonly SessionWindowDay[]): boolean =>
    days.some(
        day =>
            day.firstBarAt !== null &&
            day.lastBarAt !== null &&
            day.firstBarAt <= bar.time &&
            bar.time <= day.lastBarAt
    );

/**
 * 고른 날짜들만의 비교. 비교 규칙(같은 길이와 같은 위치의 구간끼리만, 끝난 구간만)은 core가 갖고 있으므로, 고른 구간의
 * 봉만 남겨 core에 다시 맡긴다. 봉이 없는 날은 core가 비교에서 뺀다.
 *
 * `all`은 고르기 전의 최신 구간들이고 `selected`는 그 부분집합이다(둘 다 오래된 순). 고른 마지막 날이 최신이 아니면 그
 * 구간이 끝난 시각을 지금으로 삼아, core가 그 뒤의 날을 최신으로 보지 않게 한다. core `computeSessionWindowStats`가 고른
 * 날짜를 직접 받게 되면 이 함수를 지운다.
 */
function compareSelected(
    bars: readonly Bar[],
    all: readonly SessionWindowDay[],
    selected: readonly SessionWindowDay[],
    request: WindowRequest,
    options: SessionWindowOptions
): SessionWindowComparison {
    const newest = selected.at(-1);
    // 봉이 없는 날은 견줄 것이 없다. 가장 오래된 날이 그런 날이어도 뒤의 날들끼리는 비교한다.
    const oldest = selected.find(day => day.bars > 0);
    if (oldest === undefined || newest === undefined || oldest === newest)
        return NO_COMPARISON;
    const now =
        newest === all.at(-1)
            ? options.now
            : windowEnd(newest.date, request, options.timeZone);
    const oldestStart = oldest.firstBarAt ?? Number.NEGATIVE_INFINITY;
    // core는 첫 봉보다 먼저 시작한 구간을 뺀다. 첫 봉이 늦은 날도 남도록 그 앞의 봉 하나를 함께 넘긴다.
    const anchorIndex = bars.findLastIndex(bar => bar.time < oldestStart);
    const kept = bars.filter(
        (bar, index) => index === anchorIndex || isInside(bar, selected)
    );
    const stats = computeSessionWindowStats(kept, {
        ...options,
        now,
        sessions: all.indexOf(newest) - all.indexOf(oldest) + 1,
    });
    // 앞에 남긴 봉이 든 구간까지 거슬러 올라갔으면 비교 대상이 달라진 것이라 쓰지 않는다.
    return stats?.sessions.at(0)?.date === oldest.date
        ? stats.comparison
        : NO_COMPARISON;
}

/** 구간의 마지막 봉이 속한 거래소 날짜(봉이 없으면 그 구간의 거래일). 24시간 시장은 `null`이다. */
function tradingDateOf(
    day: SessionWindowDay,
    session: MarketSessionSpec
): string | null {
    if (session.kind === 'always-open') return null;
    return day.lastBarAt === null
        ? day.sessionDate
        : zonedDate(new Date(day.lastBarAt * MS_PER_SECOND), session.timeZone);
}

function notesFor(
    request: WindowRequest,
    context: WindowContext,
    view: {
        days: readonly SessionWindowDay[];
        rows: readonly WindowRow[];
        comparison: SessionWindowComparison;
        latestSessionDate: string | null;
        missing: readonly MissingDate[];
    }
): string[] {
    const { days, rows, comparison, latestSessionDate } = view;
    const { session, timeframe, delayMinutes } = context;
    const newest = days.at(-1);
    const newestDate =
        newest === undefined ? null : tradingDateOf(newest, session);
    const isInProgress = newest !== undefined && !newest.complete;
    const notes: (string | false)[] = [
        session.kind === 'always-open'
            ? INTRADAY_WINDOW_NOTES.alwaysOpen
            : INTRADAY_WINDOW_NOTES.regularSessionOnly,
        delayMinutes > 0 && INTRADAY_WINDOW_NOTES.delayed(delayMinutes),
        request.rounded &&
            INTRADAY_WINDOW_NOTES.rounded(
                request.from,
                request.to,
                TIMEFRAME_MINUTES['5Min']
            ),
        timeframe !== '5Min' && INTRADAY_WINDOW_NOTES.coarser(timeframe),
        rows.length === 0 &&
            request.dates === null &&
            INTRADAY_WINDOW_NOTES.outsideSession,
        rows.length > 0 &&
            request.dates === null &&
            rows.length < request.sessions &&
            INTRADAY_WINDOW_NOTES.fewerSessions(rows.length, request.sessions),
        ...missingNotes(view.missing),
        request.dates === null &&
            newestDate !== null &&
            latestSessionDate !== null &&
            newestDate < latestSessionDate &&
            INTRADAY_WINDOW_NOTES.newestNotLatest(latestSessionDate),
        isInProgress && INTRADAY_WINDOW_NOTES.inProgress,
        !isInProgress &&
            rows.length > 1 &&
            comparison.sessionsCompared === 0 &&
            INTRADAY_WINDOW_NOTES.nothingComparable,
        rows.some(
            row => row.complete && row.bars < row.expectedBars * FULL_BARS_RATIO
        ) && INTRADAY_WINDOW_NOTES.gaps,
    ];
    return notes.filter(note => note !== false);
}

/**
 * 봉에서 구간 통계를 만든다. 합계와 비교는 core `computeSessionWindowStats`가 하고, 여기서는 날짜를 고르고 모델이 읽는
 * 모양과 주의 문구를 붙인다. `bars`는 오래된 순이고 비어 있지 않아야 한다.
 */
export function buildWindowView(
    bars: readonly Bar[],
    request: WindowRequest,
    context: WindowContext
): WindowOutcome {
    const { timeframe, timeZone, session, now, dataAsOf } = context;
    const options: SessionWindowOptions = {
        timeZone,
        from: request.from,
        to: request.to,
        sessions:
            request.dates === null
                ? request.sessions
                : SESSION_WINDOW_SESSIONS.max,
        now,
        dataAsOf,
        sessionSpec: session,
    };
    const stats = computeSessionWindowStats(bars, options);
    // `parseWindowArgs`가 core와 같은 조건으로 거른 요청이라 `null`은 두 검증이 어긋났다는 뜻이다.
    if (stats === null)
        throw new Error('intradayWindow: core rejected a parsed window');
    const { dates } = request;
    const days =
        dates === null
            ? stats.sessions
            : stats.sessions.filter(day => dates.includes(day.sessionDate));
    const comparison =
        dates === null
            ? stats.comparison
            : compareSelected(bars, stats.sessions, days, request, options);
    const rows = days.map(day => toRow(day, timeframe));
    const missing = (dates ?? [])
        .filter(date => !days.some(day => day.sessionDate === date))
        .map(date => ({ date, reason: missingReason(date, request, context) }));
    const lastBarEnd =
        (bars.at(-1)?.time ?? 0) * MS_PER_SECOND +
        TIMEFRAME_MINUTES[timeframe] * MS_PER_MINUTE;
    const view: WindowView = {
        latestSessionDate: stats.latestSessionDate,
        dataThrough: new Date(
            Math.min(dataAsOf.getTime(), lastBarEnd)
        ).toISOString(),
        sessions: rows,
        comparison,
        notes: notesFor(request, context, {
            days,
            rows,
            comparison,
            latestSessionDate: stats.latestSessionDate,
            missing,
        }),
    };
    return { view, missing };
}

/** 이보다 늦게 시작하는 봉은 휴장이 아니라 공급자가 그만큼 과거를 주지 않은 것이다. 24시간 시장에는 휴장이 없다. */
const REACH_SLACK_DAYS = {
    scheduled: 5,
    'always-open': 1,
} as const satisfies Record<MarketSessionSpec['kind'], number>;

/** 공급자가 `requestedFrom`까지 거슬러 주지 않아 요청한 날이 모자란가. 아직 오지 않은 날이나 휴장일이 빠진 것은 치지 않는다. */
export function isShortOfHistory(
    bars: readonly Bar[],
    { view, missing }: WindowOutcome,
    request: WindowRequest,
    requestedFrom: Date,
    session: MarketSessionSpec
): boolean {
    const first = bars.at(0);
    if (first === undefined) return false;
    const isShort =
        request.dates === null
            ? view.sessions.length < request.sessions
            : missing.some(({ reason }) => reason === 'tooFarBack');
    const reachesBack =
        first.time * MS_PER_SECOND <=
        requestedFrom.getTime() + REACH_SLACK_DAYS[session.kind] * MS_PER_DAY;
    return !reachesBack && isShort;
}
