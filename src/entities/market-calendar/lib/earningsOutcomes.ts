import type { FmpEarningsCalendarRow } from '@/shared/api/fmp/marketCalendarClient';
import {
    EARNINGS_OUTCOME_LIMIT,
    EARNINGS_OUTCOME_MIN_MARKET_CAP_USD,
} from '@/shared/config/marketArticle';
import type {
    EarningsOutcome,
    EarningsReaction,
    EarningsTiming,
} from '../model';
import { isNotableSymbol, rankOf } from './selectNotable';

/** 시가총액을 읽을 후보 수 상한. 후보마다 프로필 한 번이라 묶는다(대형주는 `POPULAR_TICKERS`가 앞서 거른다). */
export const EARNINGS_OUTCOME_CANDIDATE_LIMIT = 20;

/**
 * 실제치가 나온 행만: 주당순이익이나 매출 중 하나라도 있어야 "발표됐다"고 쓸 수 있다. 앱이 주요 종목으로 아는 심볼만 남기고
 * (한국 종목·펀드 제외) 같은 심볼은 처음 행만 쓴다. `date`는 발표일(ET)이다. 주요 종목 우선순위(같으면 심볼) 순으로 내보내
 * 뒤에서 자르는 값이 FMP 응답 순서에 기대지 않게 한다.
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
                isNotableSymbol(row.symbol)
        )
        .filter(
            (row, index, all) =>
                all.findIndex(other => other.symbol === row.symbol) === index
        )
        .toSorted(
            (a, b) =>
                rankOf(a.symbol) - rankOf(b.symbol) ||
                a.symbol.localeCompare(b.symbol)
        );
}

/** 여러 날짜의 후보를 합쳐 다시 주요 종목 우선순위(같으면 심볼) 순으로 `limit`건까지 자른다. */
export function topCandidates(
    rows: readonly FmpEarningsCalendarRow[],
    limit: number
): FmpEarningsCalendarRow[] {
    return rows
        .toSorted(
            (a, b) =>
                rankOf(a.symbol) - rankOf(b.symbol) ||
                a.symbol.localeCompare(b.symbol)
        )
        .slice(0, limit);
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
    return bases.slice(0, limit).map(({ row, nameKo, timing }) => {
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
            ...(afterHours === null ? {} : { afterHoursReaction: afterHours }),
        };
    });
}
