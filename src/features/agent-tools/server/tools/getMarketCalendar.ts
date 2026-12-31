import 'server-only';
import { isIsoDate } from '@y0ngha/siglens-core';
import { loadEarningsHintBounded } from '@/entities/analyst-views/server/loadEarningsHint';
import {
    type CalendarDateRange,
    type CalendarRange,
    type CalendarRowKind,
    loadCalendarRange,
} from '@/entities/market-calendar/api/loadCalendarRange';
import { earningsTimingFromHint } from '@/entities/market-calendar/lib/earningsTiming';
import { EARNINGS_TIMING_LOOKUP_LIMIT } from '@/entities/market-calendar/lib/selectNotable';
import type { EarningsTiming } from '@/entities/market-calendar/model';
import { ET_TIME_ZONE } from '@/entities/options-chain/lib/etTimeZone';
import { getTickerDisplayNames } from '@/entities/ticker/server/koreanNameStore';
import { DrizzleWatchlistRepository } from '@/entities/watchlist/api';
import {
    type CalendarSelection,
    isForeignOtcSymbol,
    isFundLaunchName,
    isPopularSymbol,
    selectCalendarRows,
} from '@/features/agent-tools/lib/calendarSelection';
import { shortenListName } from '@/features/agent-tools/lib/instrumentName';
import type { ToolExecutor } from '@/features/agent-tools/model';
import { boundedStep } from '@/features/agent-tools/server/boundedStep';
import {
    CALENDAR_DEFAULT_DAYS,
    CALENDAR_ITEMS_MAX,
    CALENDAR_KINDS,
    CALENDAR_MAX_DAYS,
    CALENDAR_REACH_DAYS,
    CALENDAR_SCOPES,
    type CalendarKind,
    type CalendarScope,
    GET_MARKET_CALENDAR_TOOL,
    MARKET_CALENDAR_NOTES,
} from '@/features/agent-tools/spec/getMarketCalendar';
import type {
    FmpDividendsCalendarRow,
    FmpEarningsCalendarRow,
    FmpIposCalendarRow,
} from '@/shared/api/fmp/marketCalendarClient';
import { isKrEquitySymbol } from '@/shared/config/marketProfile/registry';
import { MS_PER_DAY, MS_PER_SECOND } from '@/shared/config/time';
import { getDatabaseClient } from '@/shared/db/client';
import { isGuestSubject } from '@/shared/lib/guestSubject';
import { addUtcIsoDays } from '@/shared/lib/isoDate';
import { logToolDegrade } from '@/shared/lib/logToolDegrade';
import { zonedDate } from '@/shared/lib/marketSessionDate';
import { withTimeout } from '@/shared/lib/withTimeout';

/**
 * 시간 예산(SERVER.md#CC-7): 관심종목 3초 + 일정 20초 + 이름과 장전·장후를 함께 읽는 마지막 단계 4초 = 27초로 core 도구
 * 제한(30초) 안이다. 장전·장후 조회의 상한은 `EARNINGS_HINT_BUDGET_MS`가 갖고 있고(종목마다, 한꺼번에) 이름 상한보다 짧다.
 * 넘긴 읽기는 뒤에서 마저 돌아 캐시를 채운다.
 */
const LOAD_TIMEOUT_MS = 20 * MS_PER_SECOND;
/** 한 회원의 행만 읽는 DB 조회라 짧게 잡는다. 이 목록 없이는 답할 수 없어 넘기면 실패로 답한다. */
const WATCHLIST_TIMEOUT_MS = 3 * MS_PER_SECOND;
/** 이름은 없어도 일정이 나가는 보강이라, 남은 예산 안에서만 기다린다. */
const NAMES_TIMEOUT_MS = 4 * MS_PER_SECOND;

const TIMING_LABEL: Readonly<
    Record<EarningsTiming, 'before_market' | 'after_market'>
> = { bmo: 'before_market', amc: 'after_market' };

interface InvalidArgs {
    error: 'invalid_args';
    argument: 'kind' | 'from' | 'to' | 'scope';
    reason: string;
}

const invalid = (
    argument: InvalidArgs['argument'],
    reason: string
): InvalidArgs => ({ error: 'invalid_args', argument, reason });

const isKind = (value: unknown): value is CalendarKind =>
    CALENDAR_KINDS.some(kind => kind === value);
const isScope = (value: unknown): value is CalendarScope =>
    CALENDAR_SCOPES.some(scope => scope === value);
const isDate = (value: unknown): value is string =>
    typeof value === 'string' && isIsoDate(value);

const daysBetween = (from: string, to: string): number =>
    (Date.parse(to) - Date.parse(from)) / MS_PER_DAY;

interface Request extends CalendarDateRange {
    kind: CalendarKind;
    scope: CalendarScope;
}

function parseArgs(
    args: Record<string, unknown>,
    today: string
): Request | InvalidArgs {
    const { kind, scope = 'popular', from = today } = args;
    if (!isKind(kind))
        return invalid(
            'kind',
            `kind must be one of ${CALENDAR_KINDS.join(', ')}`
        );
    if (!isScope(scope))
        return invalid(
            'scope',
            `scope must be one of ${CALENDAR_SCOPES.join(', ')}`
        );
    if (!isDate(from))
        return invalid('from', 'from must be a real date as YYYY-MM-DD');
    const { to = addUtcIsoDays(from, CALENDAR_DEFAULT_DAYS - 1) } = args;
    if (!isDate(to))
        return invalid('to', 'to must be a real date as YYYY-MM-DD');
    if (from > to) return invalid('from', 'from is after to');
    if (daysBetween(from, to) >= CALENDAR_MAX_DAYS)
        return invalid(
            'to',
            `the range is at most ${CALENDAR_MAX_DAYS} days including both ends`
        );
    if (
        Math.abs(daysBetween(today, from)) > CALENDAR_REACH_DAYS ||
        Math.abs(daysBetween(today, to)) > CALENDAR_REACH_DAYS
    )
        return invalid(
            'from',
            `dates must be within ${CALENDAR_REACH_DAYS} days of today (${today})`
        );
    // 상장 예정 회사는 인기 목록에도 관심종목에도 없으므로 늘 전체를 본다.
    return { kind, scope: kind === 'ipos' ? 'all' : scope, from, to };
}

type ScopeFilter =
    | { ok: true; includes: (symbol: string) => boolean; notes: string[] }
    | { ok: false; reason: string; note?: string };

/** 회원의 관심종목 심볼. 읽지 못하면 `null`. */
const readWatchlist = (userId: string): Promise<string[] | null> =>
    boundedStep<string[] | null>(
        GET_MARKET_CALENDAR_TOOL,
        'watchlist read',
        async () => {
            const rows = await new DrizzleWatchlistRepository(
                getDatabaseClient().db
            ).findByUser(userId);
            return rows.map(row => row.symbol.toUpperCase());
        },
        WATCHLIST_TIMEOUT_MS,
        null
    );

async function filterFor(
    scope: CalendarScope,
    userId: string
): Promise<ScopeFilter> {
    if (scope === 'all') return { ok: true, includes: () => true, notes: [] };
    if (scope === 'popular')
        return { ok: true, includes: isPopularSymbol, notes: [] };
    if (isGuestSubject(userId))
        return {
            ok: false,
            reason: 'login_required',
            note: MARKET_CALENDAR_NOTES.guestWatchlist,
        };
    const symbols = await readWatchlist(userId);
    if (symbols === null) return { ok: false, reason: 'provider_failed' };
    if (symbols.length === 0)
        return {
            ok: false,
            reason: 'empty_watchlist',
            note: MARKET_CALENDAR_NOTES.emptyWatchlist,
        };
    const watched = new Set(symbols);
    const koreanCount = symbols.filter(isKrEquitySymbol).length;
    return {
        ok: true,
        includes: symbol => watched.has(symbol),
        notes:
            koreanCount > 0
                ? [MARKET_CALENDAR_NOTES.watchlistKorean(koreanCount)]
                : [],
    };
}

/** `null`인 값은 싣지 않는다. 40줄에 빈 칸을 되풀이하지 않게 하고, 없는 필드의 뜻은 도구 설명이 말한다. */
const present = (fields: Record<string, unknown>): Record<string, unknown> =>
    Object.fromEntries(
        Object.entries(fields).filter(([, value]) => value !== null)
    );

type Selected = CalendarSelection<Record<string, unknown>>;

/** 고른 행을 줄로 바꾼다. 날짜와 행 수는 그대로다. */
const toLines = <T>(
    selection: CalendarSelection<T>,
    lineOf: (row: T) => Record<string, unknown>
): Selected => ({
    ...selection,
    days: selection.days.map(day => ({ ...day, rows: day.rows.map(lineOf) })),
});

const rowsOf = <T>(selection: CalendarSelection<T>): T[] =>
    selection.days.flatMap(day => day.rows);

/** 종목 이름. 한국어 답에는 한글명을, 아니면 영문명을 쓴다. 없거나 읽지 못하면 `null`이고 일정은 그대로 나간다. */
async function namesOf(
    symbols: readonly string[],
    locale: string
): Promise<(symbol: string) => string | null> {
    const names = await boundedStep<
        Awaited<ReturnType<typeof getTickerDisplayNames>>
    >(
        GET_MARKET_CALENDAR_TOOL,
        'names read',
        () => getTickerDisplayNames([...new Set(symbols)]),
        NAMES_TIMEOUT_MS,
        {}
    );
    return symbol => {
        const entry = names[symbol];
        const name =
            (locale === 'ko' ? entry?.koreanName : null) || entry?.name;
        return name ? shortenListName(name) : null;
    };
}

/**
 * 장전·장후. FMP 일정에는 이 구분이 없어, 아직 발표하지 않은 앞쪽 종목만 Yahoo 힌트(12시간 캐시)로 채운다. 종목마다 Yahoo를
 * 부르므로 수를 묶고, 비공식 출처를 쓸 수 없는 경로에서는 부르지 않는다.
 */
async function timingsOf(
    rows: readonly FmpEarningsCalendarRow[],
    allowUnofficial: boolean
): Promise<ReadonlyMap<FmpEarningsCalendarRow, EarningsTiming | null>> {
    if (!allowUnofficial) return new Map();
    const unreported = rows
        .filter(row => row.epsActual === null)
        .slice(0, EARNINGS_TIMING_LOOKUP_LIMIT);
    return new Map(
        await Promise.all(
            unreported.map(
                async row =>
                    [
                        row,
                        earningsTimingFromHint(
                            await loadEarningsHintBounded(row.symbol),
                            row.date
                        ),
                    ] as const
            )
        )
    );
}

async function earningsItems(
    all: readonly FmpEarningsCalendarRow[],
    locale: string,
    allowUnofficial: boolean
): Promise<Selected> {
    const selection = selectCalendarRows(
        all,
        row => ({
            symbol: row.symbol,
            date: row.date,
            isMinor: isForeignOtcSymbol(row.symbol),
            size: row.revenueEstimated,
        }),
        CALENDAR_ITEMS_MAX
    );
    const rows = rowsOf(selection);
    const [nameOf, timings] = await Promise.all([
        namesOf(
            rows.map(row => row.symbol),
            locale
        ),
        timingsOf(rows, allowUnofficial),
    ]);
    return toLines(selection, row => {
        const timing = timings.get(row) ?? null;
        return present({
            symbol: row.symbol,
            name: nameOf(row.symbol),
            timing: timing === null ? null : TIMING_LABEL[timing],
            epsEstimated: row.epsEstimated,
            revenueEstimated: row.revenueEstimated,
            epsActual: row.epsActual,
            revenueActual: row.revenueActual,
        });
    });
}

async function dividendItems(
    all: readonly FmpDividendsCalendarRow[],
    locale: string
): Promise<Selected> {
    const selection = selectCalendarRows(
        all,
        row => ({
            symbol: row.symbol,
            date: row.exDate,
            isMinor: isForeignOtcSymbol(row.symbol),
            size: null,
        }),
        CALENDAR_ITEMS_MAX
    );
    const nameOf = await namesOf(
        rowsOf(selection).map(row => row.symbol),
        locale
    );
    return toLines(selection, row =>
        present({
            symbol: row.symbol,
            name: nameOf(row.symbol),
            amount: row.amount,
            paymentDate: row.paymentDate,
        })
    );
}

/** 새 펀드와 ETF의 출시는 회사의 상장 뒤로 미루고 `fund`로 표시한다. */
function ipoItems(all: readonly FmpIposCalendarRow[]): Selected {
    const selection = selectCalendarRows(
        all,
        row => ({
            symbol: row.symbol,
            date: row.date,
            isMinor: isFundLaunchName(row.company),
            size: null,
        }),
        CALENDAR_ITEMS_MAX
    );
    return toLines(selection, row =>
        present({
            symbol: row.symbol,
            company: row.company === null ? null : shortenListName(row.company),
            fund: isFundLaunchName(row.company) ? true : null,
            exchange: row.exchange,
            priceRange: row.priceRange,
            status: row.status,
        })
    );
}

const rangeText = (ranges: readonly CalendarDateRange[]): string =>
    ranges.map(({ from, to }) => `${from} to ${to}`).join(', ');

/** 고른 행 수와 별개로, 무엇을 읽지 못했거나 목록이 비었는지. */
function notesFor(
    request: Request,
    loaded: Pick<CalendarRange<CalendarRowKind>, 'failed' | 'empty'>,
    counts: {
        listed: number;
        matched: number;
        total: number;
        trimmed: number;
    }
): string[] {
    const { scope } = request;
    const { failed, empty } = loaded;
    const notes: (string | false)[] = [
        failed.length > 0 &&
            MARKET_CALENDAR_NOTES.rangeFailed(rangeText(failed)),
        empty.length > 0 &&
            MARKET_CALENDAR_NOTES.providerEmpty(rangeText(empty)),
        scope !== 'all' &&
            counts.listed > 0 &&
            counts.matched === 0 &&
            MARKET_CALENDAR_NOTES.noneInScope(scope, counts.listed),
        counts.trimmed > 0 &&
            MARKET_CALENDAR_NOTES.trimmed(request.kind, scope, counts),
    ];
    return notes.filter(note => note !== false);
}

/** 구간을 읽고 묶음에 맞는 행만 골라 줄로 만든다. 읽지 못하면 던지거나 `null`(시간 초과)이다. */
async function loadSelected(
    request: Request,
    includes: (symbol: string) => boolean,
    locale: string,
    allowUnofficial: boolean
): Promise<{
    selected: Selected;
    range: CalendarRange<CalendarRowKind>;
    matched: number;
} | null> {
    const range = { from: request.from, to: request.to };
    const load = <K extends CalendarRowKind>(
        kind: K
    ): Promise<CalendarRange<K> | null> =>
        withTimeout<CalendarRange<K> | null>(
            loadCalendarRange(kind, range),
            LOAD_TIMEOUT_MS,
            null
        );
    switch (request.kind) {
        case 'earnings': {
            const loaded = await load('earnings');
            if (loaded === null) return null;
            const rows = loaded.rows.filter(row => includes(row.symbol));
            return {
                range: loaded,
                matched: rows.length,
                selected: await earningsItems(rows, locale, allowUnofficial),
            };
        }
        case 'dividends': {
            const loaded = await load('dividends');
            if (loaded === null) return null;
            const rows = loaded.rows.filter(row => includes(row.symbol));
            return {
                range: loaded,
                matched: rows.length,
                selected: await dividendItems(rows, locale),
            };
        }
        case 'ipos': {
            const loaded = await load('ipos');
            return loaded === null
                ? null
                : {
                      range: loaded,
                      matched: loaded.rows.length,
                      selected: ipoItems(loaded.rows),
                  };
        }
        default: {
            const exhausted: never = request.kind;
            throw new Error(`Unknown calendar kind: ${String(exhausted)}`);
        }
    }
}

/**
 * 미국 시장의 실적·배당락·상장 일정을 날짜별로. 기본은 인기 종목만이고, 관심종목 묶음은 회원만 쓴다. 상한을 넘으면 인기 종목과
 * 큰 회사부터 싣고 뺀 수를 알린다.
 */
export const getMarketCalendarTool: ToolExecutor = async (
    args,
    ctx,
    runtime
) => {
    const now = new Date();
    const request = parseArgs(args, zonedDate(now, ET_TIME_ZONE));
    if ('error' in request) return request;
    const { kind, scope, from, to } = request;
    const unavailable = (reason: string, note?: string) => ({
        kind,
        scope,
        available: false,
        reason,
        ...(note === undefined ? {} : { notes: [note] }),
    });

    const filter = await filterFor(scope, ctx.userId);
    if (!filter.ok) return unavailable(filter.reason, filter.note);
    const loaded = await loadSelected(
        request,
        filter.includes,
        ctx.locale,
        runtime.allowUnofficialSources !== false
    ).catch((error: unknown) => {
        logToolDegrade(GET_MARKET_CALENDAR_TOOL, 'calendar read', error);
        return null;
    });
    if (loaded === null) return unavailable('provider_failed');
    const { selected, range, matched } = loaded;
    return {
        asOf: now.toISOString(),
        source: 'market data provider calendar',
        kind,
        scope,
        from,
        to,
        total: selected.total,
        trimmed: selected.trimmed,
        days: selected.days.map(({ date, count, rows }) => ({
            date,
            count,
            items: rows,
        })),
        notes: [
            ...notesFor(request, range, {
                listed: range.rows.length,
                matched,
                total: selected.total,
                trimmed: selected.trimmed,
            }),
            ...filter.notes,
        ],
    };
};
