import type { FmpEarningsCalendarRow } from '@/shared/api/fmp/marketCalendarClient';
import {
    EARNINGS_OUTCOME_LIMIT,
    EARNINGS_OUTCOME_MIN_MARKET_CAP_USD,
} from '@/shared/config/marketArticle';
import type {
    EarningsOutcome,
    EarningsOutcomeMode,
    EarningsReaction,
    EarningsTiming,
} from '../model';
import { EXCLUDED_FUND_SYMBOLS, rankOf } from './selectNotable';

/** 시가총액을 읽을 후보 수 상한. 후보마다 프로필 한 번이라 묶는다(`topCandidates`가 이 두 배까지만 남긴다). */
export const EARNINGS_OUTCOME_CANDIDATE_LIMIT = 20;

/** 한국 거래소 접미사. 이 일정은 미국 세션의 것이라 한국 종목은 싣지 않는다. */
const KR_SYMBOL_SUFFIX = /\.(KS|KQ)$/;

/**
 * 거래소에 상장되지 않은 해외 보통주·ADR(OTC) 심볼 꼴: 다섯 글자에 끝이 `F`(해외 보통주)나 `Y`(ADR)다(`SKHSF`, `SUTNY`).
 * 시가총액이 커도 미국 주요 종목 실적이 아니라 하한을 넘어 와도 거른다.
 */
const OTC_SYMBOL_SHAPE = /^[A-Z]{4}[FY]$/;

/**
 * 시가총액을 읽기 전의 후보 순서. 앱이 주요 종목으로 아는 심볼(`POPULAR_TICKERS` 순서)이 먼저고, 그 밖의 종목은 매출 예상치가 큰
 * 순이다(시가총액을 모르는 단계에서 규모를 가늠하는 값이다 — `AZO`처럼 인기 목록에는 없지만 시가총액이 하한을 넘는 종목이 후보에
 * 들게 한다). 예상치가 없으면 맨 뒤, 같으면 심볼 순이다.
 */
/** 규모 가늠값: 매출 예상치, 없으면 `-1`(0 이상인 모든 예상치보다 뒤). */
const revenueOf = (row: FmpEarningsCalendarRow): number =>
    row.revenueEstimated ?? -1;

function compareCandidates(
    a: FmpEarningsCalendarRow,
    b: FmpEarningsCalendarRow
): number {
    return (
        rankOf(a.symbol) - rankOf(b.symbol) ||
        revenueOf(b) - revenueOf(a) ||
        a.symbol.localeCompare(b.symbol)
    );
}

/**
 * 실제치가 나온 행만: 주당순이익이나 매출 중 하나라도 있어야 "발표됐다"고 쓸 수 있다. 한국 종목·펀드·OTC 심볼은 빼고 같은
 * 심볼은 처음 행만 쓴다. 인기 목록 밖의 종목도 남기고 시가총액으로 거르는 일은 호출부가 한다. `date`는 발표일(ET)이다.
 * `compareCandidates` 순으로 내보내 뒤에서 자르는 값이 FMP 응답 순서에 기대지 않게 한다.
 */
export function reportedCandidates(
    rows: readonly FmpEarningsCalendarRow[],
    date: string
): FmpEarningsCalendarRow[] {
    return rows
        .filter(
            row =>
                row.date === date &&
                (row.epsActual !== null || row.revenueActual !== null) &&
                !KR_SYMBOL_SUFFIX.test(row.symbol) &&
                !OTC_SYMBOL_SHAPE.test(row.symbol) &&
                !EXCLUDED_FUND_SYMBOLS.has(row.symbol)
        )
        .filter(
            (row, index, all) =>
                all.findIndex(other => other.symbol === row.symbol) === index
        )
        .toSorted(compareCandidates);
}

/** 여러 날짜의 후보를 합쳐 다시 `compareCandidates` 순으로 `limit`건까지 자른다. */
export function topCandidates(
    rows: readonly FmpEarningsCalendarRow[],
    limit: number
): FmpEarningsCalendarRow[] {
    return rows.toSorted(compareCandidates).slice(0, limit);
}

/** 시가총액이 하한 이상인 것만 큰 순(같으면 심볼 순)으로. 시가총액을 못 읽은 종목은 뺀다. */
export function rankByMarketCap<T extends { symbol: string }>(
    rows: readonly T[],
    caps: ReadonlyMap<string, number>,
    minCap: number = EARNINGS_OUTCOME_MIN_MARKET_CAP_USD
): T[] {
    return rows
        .filter(row => (caps.get(row.symbol) ?? 0) >= minCap)
        .toSorted(
            (a, b) =>
                (caps.get(b.symbol) ?? 0) - (caps.get(a.symbol) ?? 0) ||
                a.symbol.localeCompare(b.symbol)
        );
}

export interface OutcomeBase {
    row: FmpEarningsCalendarRow;
    nameKo: string;
    timing: EarningsTiming | null;
    /** 마감 글의 전 거래일 발표 행(`isPriorDayReport`). 한 번 정해 표시까지 그대로 쓴다. */
    reportedPriorDay?: true;
}

/**
 * 마감 글이 싣는 행인가. 글 날짜(`latestDate`)의 실적은 다 싣고, 전 거래일 실적은 장후(`amc`) 발표만 싣는다 — 전 거래일 장전·장중
 * 발표는 그날 마감 글이 이미 다뤘고, 시점을 모르는 행은 오늘 정규장 등락이 실적 반응인지 알 수 없다. 장 시작 전 글은 거르지 않는다.
 */
export function belongsToArticle(
    base: OutcomeBase,
    mode: EarningsOutcomeMode,
    latestDate: string
): boolean {
    return (
        mode !== 'close' ||
        base.row.date === latestDate ||
        base.timing === 'amc'
    );
}

/** 마감 글에서 전 거래일 장후 발표 행인가(실적 줄에 `전 거래일 장후 발표`로 적는다). */
export function isPriorDayReport(
    row: FmpEarningsCalendarRow,
    mode: EarningsOutcomeMode,
    latestDate: string
): boolean {
    return mode === 'close' && row.date !== latestDate;
}

/** 한 종목의 반응 시세: 주 반응(마감 글은 정규장, 장 시작 전 글은 프리마켓)과 마감 글의 시간외. */
export interface SymbolReactions {
    reaction: EarningsReaction | null;
    afterHoursReaction: EarningsReaction | null;
}

/** 후보와 반응을 합쳐 스냅샷 값으로. 상위 `limit`건만. 시간외 반응은 있을 때만 필드를 둔다. */
export function toOutcomes(
    bases: readonly OutcomeBase[],
    reactions: ReadonlyMap<string, SymbolReactions>,
    limit: number = EARNINGS_OUTCOME_LIMIT
): EarningsOutcome[] {
    return bases
        .slice(0, limit)
        .map(({ row, nameKo, timing, reportedPriorDay }) => {
            const found = reactions.get(row.symbol);
            const afterHours = found?.afterHoursReaction ?? null;
            return {
                symbol: row.symbol,
                nameKo,
                timing,
                epsActual: row.epsActual,
                epsEstimated: row.epsEstimated,
                revenueActual: row.revenueActual,
                revenueEstimated: row.revenueEstimated,
                reaction: found?.reaction ?? null,
                ...(afterHours === null
                    ? {}
                    : { afterHoursReaction: afterHours }),
                ...(reportedPriorDay === true ? { reportedPriorDay } : {}),
            };
        });
}

/**
 * 발표 시점(`timing`)이 가리키는 세션의 등락률만 실적 반응이다. 시점을 모르면 반응을 싣지 않는다: 정규장 등락을 실적 반응처럼 쓰면
 * 장후 발표 종목의 "실적 전" 움직임이 실적 때문이라는 문장이 된다.
 *
 * - 마감 글: 장전(`bmo`)은 그날 정규장, 장후(`amc`)는 마감 뒤 시간외다. 전 거래일(`date`가 `latestDate`가 아닌 날) 장후
 *   발표는 글 날짜의 정규장이 첫 반응이다.
 * - 장 시작 전 글: 장후는 프리마켓이다. 장전은 `date`가 글의 날짜(`latestDate`)일 때만 프리마켓이고, 전 거래일 장전 발표는
 *   그 날 정규장에서 이미 반응했으므로 프리마켓 등락이 반응이 아니다.
 *
 * 해당 세션의 값(`regularPct`·`extendedPct`)이 없으면 `null`이다.
 */
export function pickReaction(args: {
    timing: EarningsTiming | null;
    mode: EarningsOutcomeMode;
    date: string;
    latestDate: string;
    regularPct: number | null;
    extendedPct: number | null;
}): EarningsReaction | null {
    const { timing, mode, date, latestDate, regularPct, extendedPct } = args;
    if (timing === null) return null;
    if (mode === 'close') {
        if (timing === 'bmo' || date !== latestDate)
            return regularPct === null
                ? null
                : { session: 'regular', changePct: regularPct };
        return extendedPct === null
            ? null
            : { session: 'after-hours', changePct: extendedPct };
    }
    if (timing === 'bmo' && date !== latestDate) return null;
    return extendedPct === null
        ? null
        : { session: 'pre-market', changePct: extendedPct };
}
