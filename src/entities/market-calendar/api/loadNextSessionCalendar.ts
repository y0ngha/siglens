import 'server-only';
import { loadEarningsHintBounded } from '@/entities/analyst-views/server/loadEarningsHint';
import { getTickerDisplayNames } from '@/entities/ticker/server/koreanNameStore';
import {
    fetchDividendsCalendar,
    fetchEarningsCalendar,
} from '@/shared/api/fmp/marketCalendarClient';
import { getOrSetCache } from '@/shared/cache/getOrSetCache';
import { CURATED_KOREAN_NAMES } from '@/shared/config/popular-tickers';
import { SECONDS_PER_HOUR } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { earningsTimingFromHint } from '../lib/earningsTiming';
import {
    EARNINGS_TIMING_LOOKUP_LIMIT,
    selectNotableDividends,
    selectNotableEarnings,
} from '../lib/selectNotable';
import type {
    NextSessionCalendar,
    NotableEarning,
    NotableExDividend,
} from '../model';

/** FMP 캘린더는 하루에 몇 번 갱신될 뿐이라 6시간이면 글 한 편이 쓰기에 충분하다. */
export const NEXT_SESSION_CALENDAR_TTL_SECONDS = 6 * SECONDS_PER_HOUR;

const EARNINGS_CACHE_KEY_PREFIX = 'market-calendar:earnings:v1';
const DIVIDENDS_CACHE_KEY_PREFIX = 'market-calendar:ex-dividends:v1';

/** 장전·장후 구분을 아직 붙이지 않은 주요 실적. 이 값만 캐시한다(구분은 12h 힌트 캐시가 따로 든다). */
type EarningsWithoutTiming = Omit<NotableEarning, 'timing'>;

/**
 * 한글명: 저장된 한글명(`korean_tickers`, 정본 오버라이드 포함) → 큐레이션 한글명 → 심볼.
 * 이름 조회가 실패해도(`{}`) 일정은 나가야 하므로 마지막은 심볼이다.
 */
async function koreanNamesFor(
    symbols: readonly string[]
): Promise<ReadonlyMap<string, string>> {
    const stored = await getTickerDisplayNames(symbols);
    return new Map(
        symbols.map(symbol => [
            symbol,
            // `||`다: 빈 문자열 한글명도 "이름 없음"으로 본다(`??`면 빈 라벨이 글에 실린다).
            stored[symbol]?.koreanName ||
                CURATED_KOREAN_NAMES.get(symbol) ||
                symbol,
        ])
    );
}

/**
 * 빈 목록은 캐시하지 않는다. 평일 미국 시장에는 주요 종목 일정이 거의 늘 있어서, 빈 결과는 FMP가 200으로 빈
 * 본문을 준 순간일 수 있고 그것이 6시간 굳으면 글이 "일정 없음"으로 발행된다. 진짜 빈 날은 호출마다 FMP 한 번이다.
 */
function hasRows(rows: readonly unknown[]): boolean {
    return rows.length > 0;
}

/**
 * 거래일에는 실적·배당락 행이 늘 있다(2026-12-10: 실적 84건·배당락 235건). FMP가 `200 []`를 주면 "일정 없음"이
 * 아니라 실패다(SERVER.md#SA-18): 던져서 그 목록을 `null`로 만들고 글이 `missing`에 적게 한다.
 * "행은 있는데 주요 종목이 없음"만 `[]`로 남는다.
 */
function requireRawRows<T>(rows: readonly T[], label: string): readonly T[] {
    if (rows.length === 0)
        throw new Error(
            `[market-calendar] FMP ${label} calendar returned an empty response`
        );
    return rows;
}

/** FMP가 실패하면 던진다 — `getOrSetCache`가 쓰기를 건너뛰어 빈 일정이 6시간 굳지 않는다. */
async function fetchNotableEarnings(
    date: string
): Promise<EarningsWithoutTiming[]> {
    const rows = selectNotableEarnings(
        requireRawRows(await fetchEarningsCalendar(date, date), 'earnings'),
        date
    );
    const names = await koreanNamesFor(rows.map(row => row.symbol));
    return rows.map(row => ({
        symbol: row.symbol,
        nameKo: names.get(row.symbol) ?? row.symbol,
        epsEstimated: row.epsEstimated,
    }));
}

async function fetchNotableExDividends(
    date: string
): Promise<NotableExDividend[]> {
    const rows = selectNotableDividends(
        requireRawRows(await fetchDividendsCalendar(date, date), 'ex-dividend'),
        date
    );
    const names = await koreanNamesFor(rows.map(row => row.symbol));
    return rows.map(row => ({
        symbol: row.symbol,
        nameKo: names.get(row.symbol) ?? row.symbol,
        amount: row.amount,
    }));
}

/**
 * 앞쪽 `EARNINGS_TIMING_LOOKUP_LIMIT`개만 Yahoo 힌트로 장전·장후를 채우고 나머지는 `null`이다.
 * 힌트는 실패·시간 초과도 `null`이라 이 단계는 던지지 않는다.
 */
async function withTiming(
    date: string,
    earnings: readonly EarningsWithoutTiming[]
): Promise<NotableEarning[]> {
    return Promise.all(
        earnings.map(async (earning, index) => ({
            ...earning,
            timing:
                index < EARNINGS_TIMING_LOOKUP_LIMIT
                    ? earningsTimingFromHint(
                          await loadEarningsHintBounded(earning.symbol),
                          date
                      )
                    : null,
        }))
    );
}

/**
 * `date`(ET `YYYY-MM-DD`)에 발표하는 주요 종목 실적. FMP가 실패하면 던진다.
 */
export async function loadNextSessionEarnings(
    date: string
): Promise<NotableEarning[]> {
    const earnings = await getOrSetCache(
        `${EARNINGS_CACHE_KEY_PREFIX}:${date}`,
        NEXT_SESSION_CALENDAR_TTL_SECONDS,
        () => fetchNotableEarnings(date),
        hasRows
    );
    return withTiming(date, earnings);
}

/** `date`에 배당락인 주요 종목. FMP가 실패하면 던진다. */
export function loadNextSessionExDividends(
    date: string
): Promise<NotableExDividend[]> {
    return getOrSetCache(
        `${DIVIDENDS_CACHE_KEY_PREFIX}:${date}`,
        NEXT_SESSION_CALENDAR_TTL_SECONDS,
        () => fetchNotableExDividends(date),
        hasRows
    );
}

/**
 * 다음 거래일의 주요 실적·배당락. 한쪽만 실패해도 다른 쪽은 돌려주고, 실패한 목록만 `null`이다 —
 * 호출부가 그 목록을 `missing`에 적어 글이 "일정 없음"이라고 거짓 서술하지 않게 한다.
 */
export async function loadNextSessionCalendar(
    date: string
): Promise<NextSessionCalendar> {
    const [earnings, exDividends] = await Promise.allSettled([
        loadNextSessionEarnings(date),
        loadNextSessionExDividends(date),
    ]);
    if (earnings.status === 'rejected')
        console.error(
            '[market-calendar] earnings calendar fetch failed',
            redactDbErrorForLog(earnings.reason)
        );
    if (exDividends.status === 'rejected')
        console.error(
            '[market-calendar] ex-dividend calendar fetch failed',
            redactDbErrorForLog(exDividends.reason)
        );
    return {
        date,
        earnings: earnings.status === 'fulfilled' ? earnings.value : null,
        exDividends:
            exDividends.status === 'fulfilled' ? exDividends.value : null,
    };
}
