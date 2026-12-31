import { isKrEquitySymbol } from '@/shared/config/marketProfile/registry';
import { POPULAR_TICKERS } from '@/shared/config/popular-tickers';

/** 인기 종목의 순서(작을수록 앞). 이 일정은 미국 시장이라 한국 종목은 넣지 않는다. */
const POPULAR_RANK: ReadonlyMap<string, number> = new Map(
    POPULAR_TICKERS.filter(symbol => !isKrEquitySymbol(symbol)).map(
        (symbol, rank) => [symbol, rank] as const
    )
);

/** 시그렌즈의 미국 인기 종목인가. */
export const isPopularSymbol = (symbol: string): boolean =>
    POPULAR_RANK.has(symbol);

const rankOf = (symbol: string): number =>
    POPULAR_RANK.get(symbol) ?? Number.MAX_SAFE_INTEGER;

/** 미국 장외에서 거래되는 외국 회사의 심볼 모양: 다섯 글자에 끝이 F(보통주)나 Y(예탁증서). */
const FOREIGN_OTC_RE = /^[A-Z]{4}[FY]$/;

/** 미국 장외에 올라온 외국 회사 줄인가. 추정 매출이 자국 통화라 미국 회사와 크기를 견줄 수 없다. */
export const isForeignOtcSymbol = (symbol: string): boolean =>
    FOREIGN_OTC_RE.test(symbol);

const FUND_NAME_RE = /\b(?:ETFs?|ETNs?|Funds?|Portfolios)\b/i;
/** 이름에 펀드라는 말이 있어도 회사인 것(`… Fund Services, Inc.`). */
const COMPANY_NAME_RE =
    /\b(?:Corp|Corporation|Inc|Incorporated|Ltd|Limited|Co|Company|PLC|LLC)\.?$/i;

/**
 * 상장 일정의 이름이 새 펀드나 ETF인가. 확실한 말이 있을 때만 그렇다고 한다. 회사 이름에도 쓰이는 말(`Trust`, `Portfolio`)과
 * `… Income Fund, Inc.` 같은 이름은 표시하지 않으므로, 표시가 없다고 펀드가 아닌 것은 아니다.
 */
export const isFundLaunchName = (name: string | null): boolean =>
    name !== null &&
    FUND_NAME_RE.test(name) &&
    !COMPANY_NAME_RE.test(name.trim());

/** 하루의 일정. */
interface CalendarDay<T> {
    date: string;
    /** 그날의 모든 행 수. `rows`에 싣지 못한 것까지 센다. */
    count: number;
    rows: T[];
}

/** 날짜별로 고른 행과, 상한 때문에 뺀 행의 수. */
export interface CalendarSelection<T> {
    days: CalendarDay<T>[];
    total: number;
    trimmed: number;
}

/** 고르는 데 필요한 것. */
interface CalendarKey {
    symbol: string;
    date: string;
    /** 인기 종목이 아닌 행 가운데 뒤로 미룬다. */
    isMinor: boolean;
    /** 인기 순위가 없는 행끼리의 순서(클수록 앞, 모르면 `null`). */
    size: number | null;
}

interface Keyed<T> {
    row: T;
    key: CalendarKey;
}

const byPriority = (a: CalendarKey, b: CalendarKey): number =>
    rankOf(a.symbol) - rankOf(b.symbol) ||
    Number(a.isMinor) - Number(b.isMinor) ||
    (b.size ?? -1) - (a.size ?? -1) ||
    a.symbol.localeCompare(b.symbol);

/**
 * `limit`개를 고른다. 인기 종목이 먼저(인기 순서)이고, 남은 자리는 날짜마다 하나씩 돌아가며 채운다. 한 날짜의 행만으로 상한이 차서
 * 다른 날이 비어 보이지 않게 하려는 것이다. 한 날짜 안에서는 `isMinor`가 아닌 행, `size`가 큰 행, 심볼 순이다. 같은 날짜의 같은
 * 심볼은 처음 것만 쓴다. 고른 행이 없는 날도 행 수와 함께 남는다.
 */
export function selectCalendarRows<T>(
    rows: readonly T[],
    keyOf: (row: T) => CalendarKey,
    limit: number
): CalendarSelection<T> {
    const byDayAndSymbol = new Map(
        rows
            .map((row): Keyed<T> => ({ row, key: keyOf(row) }))
            .toReversed()
            .map(item => [`${item.key.date}|${item.key.symbol}`, item] as const)
    );
    const unique = [...byDayAndSymbol.values()];
    const dates = [...new Set(unique.map(({ key }) => key.date))].toSorted();
    const days = dates.map(date =>
        unique
            .filter(({ key }) => key.date === date)
            .toSorted((a, b) => byPriority(a.key, b.key))
    );
    const popular = unique
        .filter(({ key }) => isPopularSymbol(key.symbol))
        .toSorted((a, b) => byPriority(a.key, b.key));
    const others = days
        .flatMap(day =>
            day
                .filter(({ key }) => !isPopularSymbol(key.symbol))
                .map((item, turn) => ({ item, turn }))
        )
        // 안정 정렬이라 같은 차례 안에서는 날짜순이 남는다.
        .toSorted((a, b) => a.turn - b.turn)
        .map(({ item }) => item);
    const kept = new Set([...popular, ...others].slice(0, limit));
    return {
        total: unique.length,
        trimmed: unique.length - kept.size,
        days: days.map((day, index) => ({
            date: dates[index],
            count: day.length,
            rows: day.filter(item => kept.has(item)).map(({ row }) => row),
        })),
    };
}
