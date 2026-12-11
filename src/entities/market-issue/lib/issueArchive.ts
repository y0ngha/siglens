import {
    MARKET_ISSUE_MARKETS,
    type MarketIssueMarket,
} from '@/shared/config/marketIssues';
import { MS_PER_DAY } from '@/shared/config/time';
import {
    archiveMonthKey,
    archiveMonthOfDate,
    parseArchiveMonthKey,
    parseArchiveMonthSegments,
    type ArchiveMonth,
} from '@/shared/lib/archiveMonth';
import type { IssueListItem } from './issueSummaries';

/** `/market/issues`가 "최근"으로 보여 주는 기간(일): 마지막 기사가 이 안에 있는 이슈. 그 앞은 월별 보관함이 맡는다. */
export const ISSUE_INDEX_RECENT_DAYS = 60;

/** 이슈 보관함이 있을 수 있는 가장 이른 달. 이보다 앞선 주소는 DB를 읽지 않고 없는 주소로 본다. */
export const MARKET_ISSUE_EARLIEST_MONTH = '2026-12';

/**
 * 이슈 보관함 경로의 연·월 조각을 달로 푼다. 연은 네 자리, 월은 두 자리 `01`~`12`이고 미래의 달이거나 가장 이른 달
 * (`MARKET_ISSUE_EARLIEST_MONTH`)보다 앞선 달이면 `null`이다. 추측한 주소가 DB 읽기로 번지지 않게 하는 입구다.
 * 이슈는 시장 글과 달리 UTC로 달을 가른다(`firstSeen`이 UTC 시각이다).
 */
export function parseIssueArchiveMonthParams(
    year: string,
    month: string,
    now: Date
): ArchiveMonth | null {
    const archive = parseArchiveMonthSegments(year, month);
    if (archive === null) return null;
    const key = archiveMonthKey(archive);
    if (key < MARKET_ISSUE_EARLIEST_MONTH) return null;
    if (key > now.toISOString().slice(0, 7)) return null;
    return archive;
}

function monthKeyOf(item: Pick<IssueListItem, 'firstSeen'>): string {
    return archiveMonthKey(archiveMonthOfDate(item.firstSeen.slice(0, 10)));
}

/** 한 시장의 이슈 묶음. */
export interface IssueMarketGroup {
    readonly market: MarketIssueMarket;
    readonly items: IssueListItem[];
}

/**
 * 이슈를 시장별로 묶는다(미국, 한국 순, 항목이 있는 시장만). 한 시장 안의 순서는 입력 그대로다. 인덱스와 월별 보관함이 시장마다
 * 구역을 나눌 때 쓴다.
 */
export function groupIssuesByMarket(
    items: readonly IssueListItem[]
): IssueMarketGroup[] {
    return MARKET_ISSUE_MARKETS.flatMap(market => {
        const marketItems = items.filter(item => item.market === market);
        return marketItems.length === 0 ? [] : [{ market, items: marketItems }];
    });
}

/** 이슈 보관함의 한 달: 이슈 수, 그중 색인 대상 수, 색인 대상 이슈의 가장 늦은 변경 시각(`modifiedAt`). */
export interface IssueMonthCount {
    readonly archive: ArchiveMonth;
    readonly total: number;
    readonly indexable: number;
    /** 색인 대상 이슈가 없으면 `null`. */
    readonly lastChangedAt: string | null;
}

/** 이슈가 있는 달 전부(최근 달이 먼저). 이슈 인덱스의 달 링크와 사이트맵의 보관함 줄이 읽는다. */
export function issueMonthCounts(
    items: readonly IssueListItem[]
): IssueMonthCount[] {
    const byMonth = Map.groupBy(items, monthKeyOf);
    return [...byMonth.entries()]
        .toSorted(([a], [b]) => (a < b ? 1 : -1))
        .flatMap(([key, monthItems]) => {
            const archive = parseArchiveMonthKey(key);
            if (archive === null) return [];
            const indexable = monthItems.filter(item => item.indexable);
            const lastChangedAt = indexable.reduce<string | null>(
                (latest, item) =>
                    latest === null || item.modifiedAt > latest
                        ? item.modifiedAt
                        : latest,
                null
            );
            return [
                {
                    archive,
                    total: monthItems.length,
                    indexable: indexable.length,
                    lastChangedAt,
                },
            ];
        });
}

/** `/market/issues`가 보여 주는 두 묶음. */
export interface IssueIndexSections {
    /** 지금 이어지는 이슈(활성 목록 순서 그대로). */
    readonly active: IssueListItem[];
    /** 활성이 아닌 이슈 중 마지막 기사가 최근 `ISSUE_INDEX_RECENT_DAYS`일 안인 것(최근 순). */
    readonly recent: IssueListItem[];
}

/**
 * 인덱스의 활성·최근 구역. 활성 이슈는 `activeSlugs`(활성 목록)이 정하고 목록에 있는 항목을 그대로 쓴다 — 활성 목록에는 있는데
 * 전체 목록(캐시가 달라 한 박자 늦을 수 있다)에 아직 없으면 그 이슈는 빠진다. 같은 이슈를 두 구역에 두지 않는다.
 */
export function buildIssueIndexSections(
    items: readonly IssueListItem[],
    activeSlugs: readonly string[],
    now: Date
): IssueIndexSections {
    const bySlug = new Map(items.map(item => [item.slug, item]));
    const active = activeSlugs.flatMap(slug => {
        const item = bySlug.get(slug);
        return item === undefined ? [] : [item];
    });
    const activeSet = new Set(active.map(item => item.slug));
    const since = new Date(
        now.getTime() - ISSUE_INDEX_RECENT_DAYS * MS_PER_DAY
    ).toISOString();
    const recent = items
        .filter(item => !activeSet.has(item.slug) && item.lastSeen >= since)
        .toSorted((a, b) => (a.lastSeen < b.lastSeen ? 1 : -1));
    return { active, recent };
}

/**
 * `/market/issues` 인덱스가 색인을 받는 조건이자 사이트맵 lastmod: 최근 `ISSUE_INDEX_RECENT_DAYS`일 안에 마지막 기사가 있는
 * **색인 대상** 이슈 중 가장 늦은 변경 시각(`modifiedAt`, ISO; 창은 마지막 기사 시각 `lastSeen`으로 가른다). 없으면 `null`이고 그때 인덱스는 noindex이며 사이트맵에 싣지 않는다.
 * 활성 이슈는 모두 이 창 안이라(조용한 지 48시간이면 내려간다) 활성 구역과 최근 구역을 따로 보지 않아도 같은 판정이다. 페이지의
 * robots·구조화 데이터와 사이트맵이 이 한 함수를 본다.
 */
export function latestIndexableIssueChange(
    items: readonly IssueListItem[],
    now: Date
): string | null {
    const since = new Date(
        now.getTime() - ISSUE_INDEX_RECENT_DAYS * MS_PER_DAY
    ).toISOString();
    return items.reduce<string | null>(
        (latest, item) =>
            item.indexable &&
            item.lastSeen >= since &&
            (latest === null || item.modifiedAt > latest)
                ? item.modifiedAt
                : latest,
        null
    );
}
