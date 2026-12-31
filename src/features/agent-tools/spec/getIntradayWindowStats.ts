import {
    SESSION_WINDOW_SESSIONS,
    type AgentRoutingRow,
    type AgentToolDefinition,
} from '@y0ngha/siglens-core';
import { SYMBOL_PROP } from './toolSchema';

/** 도구 이름 — 실행기 등록·공개 API 제외 목록·라우팅 줄이 같은 값을 쓴다. */
export const GET_INTRADAY_WINDOW_STATS_TOOL = 'get_intraday_window_stats';

/** 구간의 시각을 읽는 시간대. */
export const WINDOW_TIME_ZONES = ['user', 'exchange'] as const;
/** `sessions`를 주지 않았을 때의 구간 수. */
export const WINDOW_SESSIONS_DEFAULT = 5;

const MAX_SESSIONS = SESSION_WINDOW_SESSIONS.max;

/**
 * `get_intraday_window_stats` 도구 명세: 모델이 읽는 설명과 인자 스키마.
 * 결과 필드를 바꾸면 같은 PR에서 이 설명도 고치고 `AGENT_TOOLSET_VERSION`을 올린다.
 */
export const GET_INTRADAY_WINDOW_STATS_SPEC: AgentToolDefinition = {
    name: GET_INTRADAY_WINDOW_STATS_TOOL,
    description: `Volume, open, high, low and close of one symbol between two clock times, on each of its latest trading dates, and the newest window's volume against the earlier ones. Returns {asOf, symbol, currency, timeframe, window {from, to, timeZone}, latestSessionDate, dataThrough, sessions [{date, sessionDate, volume, open, high, highAt, low, lowAt, close, bars, expectedBars, complete}] oldest first, comparison {volumeVsAverage, volumeVsPrevious, sessionsCompared, previousDate}, notes}. A comparison of 1.5 means 50% more volume. \`complete\` false: the window is still running and its figures are totals so far. \`sessionDate\` is the exchange's trading date and appears only when it differs from \`date\`. Only regular-session trades are counted. Follow \`notes\`: they say when a window was rounded, when nothing is comparable and when data is short. Quote the figures as given; never add up bars or work out a ratio yourself. found false: no intraday data for the symbol; with error stale_listing (and lastTradeDate) the listing has not traded recently: say so and give no figures. available false with reason provider_failed: say it could not be read. Error invalid_args names the argument to fix.`,
    costClass: 'cached',
    inputSchema: {
        type: 'object',
        properties: {
            symbol: SYMBOL_PROP,
            from: { type: 'string', description: 'Window start, HH:mm' },
            to: {
                type: 'string',
                description:
                    'Window end, HH:mm, not included; earlier than `from` means the next day. For "so far today" pass the current time',
            },
            timeZone: {
                type: 'string',
                enum: WINDOW_TIME_ZONES,
                description:
                    'user (default): clock times as the user reads them. exchange: New York for US stocks, Seoul for Korean stocks, UTC for coins; use it for the open or the close (개장 30분: 09:30 to 10:00 US, 09:00 to 09:30 Korea)',
            },
            sessions: {
                type: 'integer',
                minimum: SESSION_WINDOW_SESSIONS.min,
                maximum: MAX_SESSIONS,
                description: `How many of the latest dates, default ${WINDOW_SESSIONS_DEFAULT}`,
            },
            dates: {
                type: 'array',
                items: { type: 'string' },
                description: `Only these trading dates at the exchange (YYYY-MM-DD, within the latest ${MAX_SESSIONS}); to compare with today, include today's. Replaces \`sessions\``,
            },
        },
        required: ['symbol', 'from', 'to'],
        additionalProperties: false,
    },
};

/** 결과 줄의 `date`는 구간이 시작한 현지 날짜라, 새벽에 걸친 구간에서는 같은 날짜가 다른 거래일로 읽힌다. 어느 달력인지 밝힌다. */
const tradingDates = (dates: readonly string[]): string =>
    `trading date ${dates.join(', ')} (exchange calendar, not the local date of a row)`;

/** `get_intraday_window_stats` 결과의 `notes`. 실행기가 이 결과에 해당하는 것만 붙인다. */
export const INTRADAY_WINDOW_NOTES = {
    regularSessionOnly:
        'Only regular-session bars are counted: day-market, pre-market and after-hours trading is not included.',
    /** 24시간 시장. */
    alwaysOpen: 'This market never closes, so every hour of the day counts.',
    delayed: (minutes: number): string =>
        `Prices and volume are delayed by about ${minutes} minutes; the figures run to dataThrough.`,
    rounded: (from: string, to: string, minutes: number): string =>
        `The window was moved to ${from}-${to} because the bars are ${minutes} minutes long. Name these times as the ones measured.`,
    coarser: (timeframe: string): string =>
        `5-minute bars did not reach back far enough, so ${timeframe} bars were used.`,
    /** 창이 정규장 시간과 겹치지 않는다. */
    outsideSession:
        'No regular-session trading falls inside this window on the latest dates. Say so, and check whether the clock times were meant in the exchange time zone.',
    fewerSessions: (returned: number, asked: number): string =>
        `Only ${returned} of the ${asked} dates asked for have data; say how many were compared.`,
    /** 고른 날짜에 구간이 없는 이유마다 한 문장. */
    datesMissing: {
        notStarted: (dates: readonly string[]): string =>
            `No figures for ${tradingDates(dates)} yet: this window has not started there. Say it is still to come, never that the market was closed.`,
        closedBefore: (dates: readonly string[]): string =>
            `No figures for ${tradingDates(dates)}: the market had already closed before this window that day (a shortened session). Say so.`,
        outsideHours: (dates: readonly string[]): string =>
            `No figures for ${tradingDates(dates)}: this window falls outside the regular trading hours of that day. Say so, and check whether the clock times were meant in the exchange time zone.`,
        notTradingDate: (dates: readonly string[]): string =>
            `No figures for ${tradingDates(dates)}: the exchange has no trading on that date.`,
        tooFarBack: (dates: readonly string[]): string =>
            `No figures for ${tradingDates(dates)}: further back than the intraday data here reaches for this window. Say the data does not go back that far, never that there was no trading.`,
    },
    inProgress:
        'The newest window is not over, so its volume is a total so far and no ratio is given. For a like-for-like comparison so far, call again with `to` at or before dataThrough.',
    newestNotLatest: (latestSessionDate: string): string =>
        `The newest window is not from the latest session (${latestSessionDate}): this window has no trading in that session. Do not call it today's.`,
    nothingComparable:
        'comparison has no ratio (sessionsCompared 0): no earlier window covers the same part of the session with data. Give the figures of each date without saying how many times more or less.',
    gaps: 'Some finished windows have fewer bars than expected (bars against expectedBars): the total may be short because of missing data or a stretch without trades. Say so when quoting them.',
} as const;

/** 도구 선택 표의 줄. 봉 값 자체는 봉 도구가, 시간 구간의 합계와 비교는 이 도구가 맡는다. */
export const GET_INTRADAY_WINDOW_STATS_ROUTING_ROW: AgentRoutingRow = {
    requires: [GET_INTRADAY_WINDOW_STATS_TOOL],
    text: available =>
        `Volume, high or low within part of a trading day, or the same hours on different days (오늘 오후 1시까지 거래량을 지난주 수요일 같은 시간과 비교해줘, 개장 30분 거래량이 평소의 몇 배야?, 어제 같은 시간대 고점은?) → get_intraday_window_stats.${available.has('get_bars_indicators') ? ' Bars and indicator values themselves stay with get_bars_indicators.' : ''}`,
};

/** 도구별 규칙 줄: 시간 구간 합계는 도구로만 답한다. */
export const INTRADAY_WINDOW_RULE_LINE =
    '- Part-of-day totals: answer a volume total or comparison over a stretch of the day only from get_intraday_window_stats; never add up bars yourself.';
