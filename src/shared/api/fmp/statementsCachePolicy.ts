import type { StatementPeriod } from '@y0ngha/siglens-core';
import {
    FMP_STATEMENTS_CACHE_TTL_SECONDS,
    FMP_STATEMENTS_SETTLED_CACHE_TTL_SECONDS,
    ISO_DATE_LENGTH,
    MS_PER_DAY,
    SECONDS_PER_DAY,
} from '@/shared/config/time';
import { addUtcIsoDays } from '@/shared/lib/isoDate';

/*
 * 재무제표 6종 Redis 캐시의 TTL 규칙 — 이 파일 전체의 정책.
 *
 * 재무제표는 회사가 새 결산을 낼 때만 바뀐다. 그래서 새 결산이 나올 수 없는 동안은 길게(7일) 두고,
 * 나올 수 있는 동안은 하루만 둔다. "발표되면 캐시를 비운다"가 아니라 "발표를 넘기는 TTL을 주지
 * 않는다"로 푸는 이유: FMP가 새 재무제표를 올리는 시각은 문서에 없다. 발표보다 늦으면, 발표 순간에
 * 한 번 비우는 방식은 옛 표를 다시 받아 7일 더 굳힌다.
 *
 * - 가장 최근 결산의 다음 결산일이 아직 안 지났다 → 7일. 결산일 직전에 저장한 값은 결산일을 며칠
 *   넘기지만, 회사가 결산을 정리해 발표하기까지는 보통 몇 주가 걸린다.
 * - 다음 결산일이 지났고 그 결산의 발표 예정일을 안다 → 예정일 7일 전까지(최대 7일). 앞의 7일은
 *   회사가 발표를 앞당기거나 FMP의 추정일이 실제보다 늦은 경우를 위한 여유다.
 * - 그 밖(예정일을 모른다, 이미 발표했는데 FMP 재무제표가 아직 옛것이다, 빈 응답) → 하루.
 *
 * **감수하는 지연:** 같은 결산을 회사가 정정하면 최대 7일 늦게 보인다. 예정일보다 7일 넘게 앞당겨
 * 발표해도 그렇다.
 */

/**
 * 한 결산에서 다음 결산까지의 일수. 52·53주 회계연도는 결산일이 해마다 며칠 움직이지만, 결산일부터
 * 발표까지 몇 주가 걸리므로 그 차이로 새 결산을 놓치지는 않는다.
 */
const PERIOD_DAYS: Record<StatementPeriod, number> = {
    annual: 365,
    quarter: 91,
};

/**
 * 결산일 뒤 이 일수 안에 잡힌 실적일만 그 결산의 발표로 본다. 더 뒤의 실적일은 다음 분기 발표이므로,
 * 기다리던 결산은 이미 발표됐다는 뜻이다. 연간 결산도 다음 분기 결산 전에 발표되므로 같은 값을 쓴다.
 */
const REPORT_WINDOW_DAYS = PERIOD_DAYS.quarter;

/** 발표 예정일 이만큼 전부터는 하루 TTL로 돌아간다(파일 상단 규칙의 여유). */
const EARNINGS_GUARD_DAYS = 7;

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** 앞 10자가 `YYYY-MM-DD`면 그 날짜, 아니면 `null`(FMP가 날짜를 비워 보낸 행은 `''`다). */
function isoDateOrNull(value: string | null): string | null {
    const date = value?.slice(0, ISO_DATE_LENGTH) ?? '';
    return ISO_DATE_PATTERN.test(date) ? date : null;
}

/** 가장 최근 결산의 **다음** 결산일. 결산일을 모르면 `null`. */
function nextPeriodEnd(
    latestPeriodEnd: string | null,
    period: StatementPeriod
): string | null {
    const latest = isoDateOrNull(latestPeriodEnd);
    return latest === null ? null : addUtcIsoDays(latest, PERIOD_DAYS[period]);
}

/**
 * TTL을 정하는 데 다음 실적일이 필요한가 — 다음 결산일이 지나 새 결산을 기다리는 동안만 `true`다.
 * 실적일 조회도 FMP 호출이라, 필요 없는 동안은 부르지 않는다.
 */
export function isAwaitingNextStatement(
    latestPeriodEnd: string | null,
    period: StatementPeriod,
    today: string
): boolean {
    const nextEnd = nextPeriodEnd(latestPeriodEnd, period);
    return nextEnd !== null && nextEnd < today;
}

/**
 * 방금 받은 재무제표의 TTL(초). 규칙과 감수하는 지연은 파일 상단 주석 참고.
 *
 * @param latestPeriodEnd 받은 행 중 가장 최근 결산일. 빈 응답이거나 모르면 `null`.
 * @param nextEarningsDate 다음 실적 예정일. 없거나 조회에 실패했으면 `null`.
 * @param today 오늘(UTC) `YYYY-MM-DD`.
 */
export function statementsTtlSeconds(
    latestPeriodEnd: string | null,
    period: StatementPeriod,
    nextEarningsDate: string | null,
    today: string
): number {
    const nextEnd = nextPeriodEnd(latestPeriodEnd, period);
    if (nextEnd === null) return FMP_STATEMENTS_CACHE_TTL_SECONDS;
    if (nextEnd >= today) return FMP_STATEMENTS_SETTLED_CACHE_TTL_SECONDS;

    const earnings = isoDateOrNull(nextEarningsDate);
    if (
        earnings === null ||
        earnings >= addUtcIsoDays(nextEnd, REPORT_WINDOW_DAYS)
    ) {
        return FMP_STATEMENTS_CACHE_TTL_SECONDS;
    }
    const daysToEarnings =
        (Date.parse(earnings) - Date.parse(today)) / MS_PER_DAY;
    const untilGuard = (daysToEarnings - EARNINGS_GUARD_DAYS) * SECONDS_PER_DAY;
    return Math.min(
        FMP_STATEMENTS_SETTLED_CACHE_TTL_SECONDS,
        Math.max(FMP_STATEMENTS_CACHE_TTL_SECONDS, untilGuard)
    );
}
