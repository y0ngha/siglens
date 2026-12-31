import type {
    AgentRoutingRow,
    AgentToolDefinition,
} from '@y0ngha/siglens-core';

/** 도구 이름 — 실행기 등록·공개 API 제외 목록·라우팅 줄이 같은 값을 쓴다. */
export const GET_MARKET_CALENDAR_TOOL = 'get_market_calendar';

/** 일정의 종류. */
export const CALENDAR_KINDS = ['earnings', 'dividends', 'ipos'] as const;
/** {@link CALENDAR_KINDS} 중 하나. */
export type CalendarKind = (typeof CALENDAR_KINDS)[number];

/** 어느 종목의 일정을 볼지. */
export const CALENDAR_SCOPES = ['popular', 'watchlist', 'all'] as const;
/** {@link CALENDAR_SCOPES} 중 하나. */
export type CalendarScope = (typeof CALENDAR_SCOPES)[number];

/** 한 번에 볼 수 있는 날 수(양 끝 포함). */
export const CALENDAR_MAX_DAYS = 14;
/** `to`를 주지 않았을 때 보는 날 수(양 끝 포함). */
export const CALENDAR_DEFAULT_DAYS = 7;
/** 오늘에서 이보다 먼 날짜는 받지 않는다. */
export const CALENDAR_REACH_DAYS = 366;
/** 결과에 싣는 줄 수의 상한. */
export const CALENDAR_ITEMS_MAX = 40;

/**
 * `get_market_calendar` 도구 명세: 모델이 읽는 설명과 인자 스키마.
 * 결과 필드를 바꾸면 같은 PR에서 이 설명도 고치고 `AGENT_TOOLSET_VERSION`을 올린다.
 */
export const GET_MARKET_CALENDAR_SPEC: AgentToolDefinition = {
    name: GET_MARKET_CALENDAR_TOOL,
    description: `US market dates across many companies: \`kind\` earnings, dividends (ex-dividend dates) or ipos. \`scope\`: popular (default), watchlist (the signed-in user's own; a guest gets reason login_required: follow \`notes\`) or all; ipos has no scope. Returns {asOf, kind, scope, from, to, total, trimmed, days [{date, count, items}], notes}. \`total\` and \`count\` (per day) cover entries within \`scope\` only, not the whole market; \`items\` can hold just part of them. Earnings items: symbol, name, epsEstimated, revenueEstimated (in the company's reporting currency), timing (before_market or after_market; absent when not known, so never guess it), and epsActual, revenueActual once reported. Dividend items: symbol, name, amount per share, paymentDate; \`date\` is the ex-dividend date. IPO items: symbol, company, exchange, priceRange, status; \`fund\` true marks a fund or ETF launch, not a company going public; an untagged row may still be a fund. At most ${CALENDAR_ITEMS_MAX} items: \`trimmed\` counts the rest. A missing field is not known yet. Dates ahead can still change: say so once. available false with reason provider_failed: never say that nothing is scheduled. Error invalid_args names the argument to fix.`,
    costClass: 'cached',
    inputSchema: {
        type: 'object',
        properties: {
            kind: {
                type: 'string',
                enum: CALENDAR_KINDS,
                description:
                    'earnings (실적 발표), dividends (배당락) or ipos (신규 상장)',
            },
            from: {
                type: 'string',
                description:
                    'First date, YYYY-MM-DD in New York time; default today',
            },
            to: {
                type: 'string',
                description: `Last date, at most ${CALENDAR_MAX_DAYS} days including both ends; default ${CALENDAR_DEFAULT_DAYS} days from \`from\``,
            },
            scope: {
                type: 'string',
                enum: CALENDAR_SCOPES,
                description:
                    'popular (popular US stocks on SIGLENS), watchlist (내 관심종목) or all',
            },
        },
        required: ['kind'],
        additionalProperties: false,
    },
};

/** 상한에 걸렸을 때 무엇부터 실었는지. 크기 순서는 미국 상장끼리만이고 통화가 다를 수 있는 외국 회사는 뒤로 민다. */
const TRIM_ORDER: Readonly<
    Record<CalendarKind | 'popular' | 'watchlist', string>
> = {
    popular: 'They were picked in the order of popularity on SIGLENS.',
    watchlist:
        'Stocks popular on SIGLENS were picked first, then the rest day by day, not by size.',
    earnings:
        'Popular stocks were picked first, then US listings of each day by estimated revenue, and over-the-counter lines of foreign companies last (their revenue is in other currencies), so this is not a ranking by size.',
    dividends:
        'Popular stocks were picked first, then the other entries of each day in alphabetical order with over-the-counter lines of foreign companies last, not by size or yield.',
    ipos: 'Companies were picked before funds, in alphabetical order within each day, not by size.',
};

/** `get_market_calendar` 결과의 `notes`. */
export const MARKET_CALENDAR_NOTES = {
    /** 공급자 목록 자체가 빈 구간. */
    providerEmpty: (range: string): string =>
        `The provider listed nothing for ${range}. That can mean the dates are not published yet, so say nothing was found there, never that nothing is scheduled.`,
    /** 일부 구간을 못 읽었다. */
    rangeFailed: (ranges: string): string =>
        `These dates could not be read in full this time: ${ranges}. Say entries there can be missing from the list and the counts.`,
    /** 시장에는 일정이 있는데 고른 묶음에는 없다. */
    noneInScope: (scope: 'popular' | 'watchlist', listed: number): string =>
        scope === 'popular'
            ? `None of the popular stocks is on the list for these dates, though ${listed} other entries are; scope all shows them.`
            : `None of the watchlist stocks is on the list for these dates.`,
    /** 상한에 걸렸다. 무엇부터 실었는지와 날짜별 전체 수를 읽는 법을 함께 말한다. */
    trimmed: (
        kind: CalendarKind,
        scope: CalendarScope,
        { total, trimmed }: { total: number; trimmed: number }
    ): string =>
        `Only ${total - trimmed} of ${total} entries within \`scope\` ${scope} are listed, so \`items\` is part of each day and \`count\` is every entry of that day within the scope: give the counts, never call a day empty or the list complete, and offer a shorter date range. ${TRIM_ORDER[kind === 'ipos' || scope === 'all' ? kind : scope]}`,
    /** 관심종목 중 미국 일정에 없는 시장의 종목. */
    watchlistKorean: (count: number): string =>
        `${count} Korean stocks in the watchlist are not covered: this calendar is US only.`,
    emptyWatchlist:
        'The watchlist is empty: say so, and offer the popular list instead.',
    guestWatchlist:
        'A guest watchlist is saved only in the visitor’s own browser on siglens.io and is not visible here. Say it needs logging in, and offer the popular list instead.',
} as const;

/** 도구 선택 표의 줄. 한 종목의 실적일은 펀더멘털 줄이, 경제 지표 일정은 경제 줄이 맡는다. */
export const GET_MARKET_CALENDAR_ROUTING_ROW: AgentRoutingRow = {
    requires: [GET_MARKET_CALENDAR_TOOL],
    text: available =>
        `Which companies report earnings, go ex-dividend or list their shares over some days (이번 주 실적 발표 뭐 있어?, 다음 주 배당락 종목, 곧 상장하는 회사 있어?, 내 관심종목 중 이번 주 실적) → get_market_calendar.${available.has('get_fundamentals') ? " One stock's own earnings date or dividend is the get_fundamentals row." : ''}${available.has('get_economy') ? ' Economic releases are the get_economy row.' : ''}`,
};
