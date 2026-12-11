import { isScheduledMarketEvent } from '@y0ngha/siglens-core';
import type { MarketIssueMarket } from '@/shared/config/marketIssues';
import type { MarketIssueTopic } from '../model';

/** 반응 없이 통과를 빌려줄 수 있는 큰 일정의 종류. */
export type ScheduledKind = 'fomc' | 'cpi' | 'jobs' | 'bok';

export interface ScheduledRelease {
    /** 발표 시각. */
    at: Date;
    kind: ScheduledKind;
}

/** 경제 캘린더 한 행에서 쓰는 열. `dateEt`는 FMP 원본 `YYYY-MM-DD HH:mm:ss`(존 표시 없는 UTC 벽시계)다. */
export interface CalendarRow {
    country: 'US' | 'KR';
    dateEt: string;
    event: string;
}

const US_PATTERNS: readonly (readonly [RegExp, ScheduledKind])[] = [
    [/fed interest rate decision|fomc interest rate/i, 'fomc'],
    [/\bcpi\b|^(?:core )?inflation rate (?:mom|yoy)/i, 'cpi'],
    [/non ?farm payrolls|^unemployment rate\b/i, 'jobs'],
];
const KR_RATE_DECISION = /interest rate decision/i;

/** 캘린더 이름 → 큰 일정의 종류. 큰 일정이 아니면 `null`. */
export function classifyCalendarEvent(
    country: CalendarRow['country'],
    event: string
): ScheduledKind | null {
    if (country === 'KR') return KR_RATE_DECISION.test(event) ? 'bok' : null;
    return US_PATTERNS.find(([pattern]) => pattern.test(event))?.[1] ?? null;
}

/**
 * 시장마다 통과를 빌려줄 수 있는 일정의 종류. 미국은 FOMC·CPI·고용, 한국은 금통위와 FOMC(core `MARKET_ISSUE_SCHEDULED_EVENT_NAMES`와
 * 같은 목록이다). 한국 금통위 날 미국 이슈가, 미국 CPI 날 한국 이슈가 통과를 빌리지 못하게 시장별로 가른다.
 */
const KINDS_BY_MARKET: Record<MarketIssueMarket, readonly ScheduledKind[]> = {
    us: ['fomc', 'cpi', 'jobs'],
    kr: ['bok', 'fomc'],
};

/**
 * 캘린더 행 → 그 시장의 발표 목록. 같은 (종류, 시각)은 한 번만(고용 보고서는 비농업·실업률 두 행이다). 시각을 못 읽는 행은 뺀다.
 * 한국의 FOMC는 캘린더 이름이 core의 한국 목록(`isScheduledMarketEvent('kr', …)`)에 있는 행만이다.
 */
export function toScheduledReleases(
    rows: readonly CalendarRow[],
    market: MarketIssueMarket
): ScheduledRelease[] {
    const seen = new Set<string>();
    return rows.flatMap(row => {
        const kind = classifyCalendarEvent(row.country, row.event);
        const at = new Date(`${row.dateEt.replace(' ', 'T')}Z`);
        if (
            kind === null ||
            !KINDS_BY_MARKET[market].includes(kind) ||
            !Number.isFinite(at.getTime())
        ) {
            return [];
        }
        // Stryker disable ConditionalExpression,EqualityOperator,BlockStatement: 지금은 같은 결과다 — 분류기가 FOMC로 읽는 이름은 모두 'fed interest rate'나 'fomc'를 품고 core 한국 목록도 둘 다 갖는다. 한쪽 목록이 바뀌어도 한국 FOMC가 core 판정을 따르게 두는 안전장치라 남긴다(정렬은 아래 테스트가 못 박는다).
        if (
            market === 'kr' &&
            kind === 'fomc' &&
            !isScheduledMarketEvent('kr', row.event)
        ) {
            return [];
        }
        // Stryker restore ConditionalExpression,EqualityOperator,BlockStatement
        const key = `${kind}:${at.getTime()}`;
        if (seen.has(key)) return [];
        seen.add(key);
        return [{ at, kind }];
    });
}

/** 어느 주제의 묶음이 어느 종류의 일정에 통과를 빌릴 수 있는가. */
const KINDS_BY_TOPIC: Partial<
    Record<MarketIssueTopic, readonly ScheduledKind[]>
> = {
    monetary_policy: ['fomc', 'bok'],
    macro_surprise: ['cpi', 'jobs'],
};

/**
 * 묶음의 사건 키가 그 발표를 이름으로 가리키는가. 주제만 맞는다고 빌려주지 않는다 — 한국은행 금통위 날 연준 기사가 묶음에
 * 있다고 "금통위"가 되는 것을 막는 장치다(과거 뉴스 재생에서: 주제만 볼 때 연준 기사가 한국은행 일정에 올라탔다).
 */
const KEY_WORDS: Record<ScheduledKind, RegExp> = {
    fomc: /(?:^|-)(?:fed|fomc)(?:-|$)/,
    bok: /(?:^|-)(?:bok|korea)(?:-|$)/,
    cpi: /(?:^|-)cpi(?:-|$)/,
    jobs: /(?:^|-)(?:payrolls?|nfp|nonfarm|jobs|employment)(?:-|$)/,
};

export interface FindScheduledReleaseInput {
    topic: MarketIssueTopic;
    /** 묶음의 대표 사건 키. */
    eventKey: string | null;
    articleTimes: readonly Date[];
    releases: readonly ScheduledRelease[];
    now: Date;
    /** 발표 시각부터 이 시간 안에 기사가 하나라도 있어야 한다. */
    afterMs: number;
}

/**
 * 묶음이 빌릴 수 있는 큰 일정: 주제가 맞고, 사건 키가 그 발표를 이름으로 가리키고, 발표가 이미 났고(`at <= now`),
 * 발표 시각부터 `afterMs` 안에 기사가 있는 첫 발표. 없으면 `null`.
 */
export function findScheduledRelease({
    topic,
    eventKey,
    articleTimes,
    releases,
    now,
    afterMs,
}: FindScheduledReleaseInput): ScheduledRelease | null {
    const kinds = KINDS_BY_TOPIC[topic] ?? [];
    // Stryker disable next-line ConditionalExpression: 결과가 같음 — `null`도 문자열 'null'로 정규식에 걸려 어느 키 단어에도 맞지 않아 같은 `null`이 나온다(이 분기는 타입 좁히기용이다)
    if (eventKey === null) return null;
    return (
        releases.find(
            release =>
                kinds.includes(release.kind) &&
                release.at.getTime() <= now.getTime() &&
                KEY_WORDS[release.kind].test(eventKey) &&
                articleTimes.some(
                    time =>
                        time.getTime() >= release.at.getTime() &&
                        time.getTime() <= release.at.getTime() + afterMs
                )
        ) ?? null
    );
}
