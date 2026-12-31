import 'server-only';
import { US_EQUITY_SESSION } from '@y0ngha/siglens-core';
import {
    fetchDividendsCalendar,
    fetchEarningsCalendar,
    fetchIposCalendar,
    type FmpDividendsCalendarRow,
    type FmpEarningsCalendarRow,
    type FmpIposCalendarRow,
} from '@/shared/api/fmp/marketCalendarClient';
import { getOrSetCache } from '@/shared/cache/getOrSetCache';
import { MS_PER_DAY, SECONDS_PER_QUARTER_DAY } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { addUtcIsoDays } from '@/shared/lib/isoDate';
import { isTradingDate } from '@/shared/lib/marketSessionDate';

/** 시장 전체 일정의 종류마다 한 행의 모양. */
interface CalendarRowByKind {
    earnings: FmpEarningsCalendarRow;
    dividends: FmpDividendsCalendarRow;
    ipos: FmpIposCalendarRow;
}
/** 불러올 수 있는 일정의 종류. */
export type CalendarRowKind = keyof CalendarRowByKind;

/** 날짜 구간(양 끝 포함, `YYYY-MM-DD`). */
export interface CalendarDateRange {
    from: string;
    to: string;
}

/** 구간의 일정과, 빠졌거나 빈 구간. */
export interface CalendarRange<K extends CalendarRowKind> {
    rows: CalendarRowByKind[K][];
    /** 읽지 못했거나, 공급자가 잘라 보내 일부가 빠졌을 수 있는 구간. */
    failed: CalendarDateRange[];
    /** 공급자가 한 행도 주지 않은 구간. 일정이 없는 것인지 아직 실리지 않은 것인지는 알 수 없다. */
    empty: CalendarDateRange[];
}

/** 캘린더는 하루에 몇 번 갱신될 뿐이다. */
const CALENDAR_RANGE_TTL_SECONDS = SECONDS_PER_QUARTER_DAY;

const DAYS_PER_WEEK = 7;
/** 1970-01-01이 목요일이라, 여기서 3일을 더하면 월요일이 0이 된다. */
const EPOCH_TO_MONDAY = 3;

type Fetchers = {
    [K in CalendarRowKind]: (
        from: string,
        to: string
    ) => Promise<CalendarRowByKind[K][]>;
};
const FETCHERS: Fetchers = {
    earnings: fetchEarningsCalendar,
    dividends: fetchDividendsCalendar,
    ipos: fetchIposCalendar,
};

const DATE_OF: {
    [K in CalendarRowKind]: (row: CalendarRowByKind[K]) => string;
} = {
    earnings: row => row.date,
    dividends: row => row.exDate,
    ipos: row => row.date,
};

const mondayOf = (isoDate: string): string => {
    const days = Date.parse(`${isoDate}T00:00:00Z`) / MS_PER_DAY;
    return addUtcIsoDays(isoDate, -((days + EPOCH_TO_MONDAY) % DAYS_PER_WEEK));
};

const later = (a: string, b: string): string => (a > b ? a : b);
const earlier = (a: string, b: string): string => (a < b ? a : b);

/** 구간에 걸치는 주의 월요일들. */
function weeksIn({ from, to }: CalendarDateRange): string[] {
    const first = mondayOf(from);
    const count =
        (Date.parse(mondayOf(to)) - Date.parse(first)) /
            (DAYS_PER_WEEK * MS_PER_DAY) +
        1;
    return Array.from({ length: count }, (_, i) =>
        addUtcIsoDays(first, i * DAYS_PER_WEEK)
    );
}

/**
 * 행이 이만큼 많은 주라면 첫 거래일에도 일정이 있으리라고 보는 기준. 재어 본 값이 아니라 어림이다. 이보다 적은 주는 며칠이
 * 비어도 정상일 수 있어 잘렸다고 보지 않는다. 다시 정하려면 아래 경고 로그에 찍힌 주를 FMP에 하루씩 나눠 물어, 첫 거래일에
 * 정말 행이 있는지 견준다.
 */
const BUSY_WEEK_ROWS = 500;

/**
 * 공급자가 행 수를 자르면 최신 날짜부터 주고 오래된 날짜를 말없이 뺀다. 행이 많은 주인데 그 주의 첫 미국 거래일까지 닿는 행이
 * 없으면 잘린 것으로 보고, 온전하지 않을 수 있는 구간을 돌려준다. 잘린 자리는 첫 행의 날짜 안일 수 있어 그날도 넣는다. 온전하면
 * `null`이다. 첫 거래일 안에서 잘린 것은 알아보지 못한다.
 */
function firstMissingSpan<K extends CalendarRowKind>(
    kind: K,
    monday: string,
    rows: readonly CalendarRowByKind[K][]
): CalendarDateRange | null {
    if (rows.length < BUSY_WEEK_ROWS) return null;
    const dateOf = DATE_OF[kind];
    const earliest = rows.reduce(
        (min, row) => (dateOf(row) < min ? dateOf(row) : min),
        addUtcIsoDays(monday, DAYS_PER_WEEK - 1)
    );
    const firstTradingDate = Array.from({ length: DAYS_PER_WEEK }, (_, i) =>
        addUtcIsoDays(monday, i)
    ).find(
        date =>
            US_EQUITY_SESSION.kind === 'scheduled' &&
            isTradingDate(US_EQUITY_SESSION, date)
    );
    return firstTradingDate !== undefined && earliest > firstTradingDate
        ? { from: monday, to: earliest }
        : null;
}

/** 한 주의 일정. 빈 응답과 잘린 응답은 저장하지 않아 다음 호출이 다시 묻는다(SERVER.md#SA-18). */
function loadWeek<K extends CalendarRowKind>(
    kind: K,
    monday: string
): Promise<CalendarRowByKind[K][]> {
    return getOrSetCache<CalendarRowByKind[K][]>(
        `market-calendar:week:${kind}:v1:${monday}`,
        CALENDAR_RANGE_TTL_SECONDS,
        () => FETCHERS[kind](monday, addUtcIsoDays(monday, DAYS_PER_WEEK - 1)),
        rows => rows.length > 0 && firstMissingSpan(kind, monday, rows) === null
    );
}

/**
 * 시장 전체 실적·배당락·상장 일정에서 `range`에 드는 행.
 *
 * 달력 주(월~일) 단위로 받아 6시간 캐시한다(키 `market-calendar:week:<kind>:v1:<월요일>`). 사용자마다 묻는 구간이 달라도 같은
 * 주는 같은 항목을 읽는다. FMP 요청은 비어 있는 주마다 1회라, 14일이면 최대 3회다. 앞부분이 잘린 것으로 보이는 주
 * ({@link firstMissingSpan})는 캐시하지 않고 경고를 남기며, 온전하지 않은 날짜를 `failed`에 적는다.
 *
 * 일부 주만 실패하면 나머지를 돌려주고 그 구간을 `failed`에 적는다. 전부 실패하면 던진다.
 */
export async function loadCalendarRange<K extends CalendarRowKind>(
    kind: K,
    range: CalendarDateRange
): Promise<CalendarRange<K>> {
    const weeks = weeksIn(range);
    const settled = await Promise.allSettled(
        weeks.map(monday => loadWeek(kind, monday))
    );
    const loaded = settled.map((result, index) => {
        const monday = weeks[index];
        const sunday = addUtcIsoDays(monday, DAYS_PER_WEEK - 1);
        return {
            result,
            span: {
                from: later(monday, range.from),
                to: earlier(sunday, range.to),
            },
        };
    });
    const failed = loaded.flatMap(({ result, span }) =>
        result.status === 'rejected' ? [{ span, reason: result.reason }] : []
    );
    const [firstFailure] = failed;
    if (firstFailure !== undefined) {
        console.error(
            `[market-calendar] ${kind} week load failed:`,
            redactDbErrorForLog(firstFailure.reason)
        );
        if (failed.length === loaded.length) throw firstFailure.reason;
    }
    const cut = loaded.flatMap(({ result }, index) => {
        if (result.status === 'rejected') return [];
        const monday = weeks[index];
        const missing = firstMissingSpan(kind, monday, result.value);
        if (missing === null) return [];
        console.warn(
            `[market-calendar] ${kind} week looks cut, not cached: monday=${monday} rows=${result.value.length}`
        );
        return missing.to < range.from || missing.from > range.to
            ? []
            : [
                  {
                      from: later(missing.from, range.from),
                      to: earlier(missing.to, range.to),
                  },
              ];
    });
    const dateOf = DATE_OF[kind];
    return {
        rows: loaded
            .flatMap(({ result }) =>
                result.status === 'fulfilled' ? result.value : []
            )
            .filter(
                row => range.from <= dateOf(row) && dateOf(row) <= range.to
            ),
        failed: [...failed.map(({ span }) => span), ...cut],
        empty: loaded.flatMap(({ result, span }) =>
            result.status === 'fulfilled' && result.value.length === 0
                ? [span]
                : []
        ),
    };
}
