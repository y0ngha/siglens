import 'server-only';
import { revalidateTag, unstable_cache } from 'next/cache';
import { cache } from 'react';
import { isOfflineBuild } from '@/shared/api/offlineBuild';
import {
    MARKET_ISSUE_MARKETS,
    type MarketIssueMarket,
} from '@/shared/config/marketIssues';
import { RELEASE_ID } from '@/shared/config/release';
import {
    SECONDS_PER_DAY,
    SECONDS_PER_HOUR,
    SECONDS_PER_QUARTER_DAY,
} from '@/shared/config/time';
import { getDatabaseClient } from '@/shared/db/client';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import {
    archiveMonthKey,
    archiveMonthRange,
    type ArchiveMonth,
} from '@/shared/lib/archiveMonth';
import {
    MARKET_ISSUES_CACHE_TAG,
    marketIssueCacheTag,
} from '../lib/issueCacheTags';
import { isValidIssueSlug } from '../lib/issuePaths';
import {
    toActiveSummary,
    toListItem,
    toSitemapItems,
    type ActiveIssueSummary,
    type IssueListItem,
    type IssueSitemapItem,
} from '../lib/issueSummaries';
import { isIssuePublic } from '../lib/issueVisibility';
import {
    MARKET_ISSUE_ACTIVE_LIMIT,
    type IssueTimelineArticle,
    type MarketIssueRecord,
} from '../model';
import { DrizzleMarketIssueRepository } from './marketIssueRepository';

/**
 * 이슈 페이지의 데이터 캐시 수명(초). 페이지의 `revalidate`(1800)와 같아야 한다 — 다르면 더 짧은 쪽이 페이지 재생성
 * 주기를 끌어내린다(`src/app/CLAUDE.md#AP-1`). 라우트 파일은 리터럴이어야 해서 이 값을 import하지 못하므로 테스트가 둘의
 * 일치를 지킨다.
 */
export const MARKET_ISSUE_PAGE_CACHE_SECONDS = 1800;

/**
 * 활성 이슈 목록(띠)의 수명(24시간). 띠가 놓인 `/news`의 `revalidate`가 24시간이라, 이보다 짧으면 캐시 항목의 수명이 그
 * 페이지의 재생성 주기를 끌어내린다(`src/app/CLAUDE.md#AP-1`). 이슈가 공개되거나 내려갈 때마다 크론이 목록 태그를
 * 무효화하므로 이 값은 안전망일 뿐이고 목록을 새로 굽는 주체는 태그다. 홈·`/market`(1시간)은 이미 더 짧다.
 */
const ACTIVE_LIST_CACHE_SECONDS = SECONDS_PER_DAY;

/**
 * 사이트맵 목록의 수명(6시간). 사이트맵은 띠가 놓인 페이지가 아니라 자기 라우트가 있어 `/news`의 주기에 묶이지 않는다.
 * 태그 무효화가 주 동력이고 이 값은 안전망이다.
 */
const SITEMAP_LIST_CACHE_SECONDS = SECONDS_PER_QUARTER_DAY;

/** 사이트맵에 싣는 이슈를 읽는 상한. 90일에 주 2~5건이라 한참 위다. */
const SITEMAP_ISSUE_LIMIT = 500;

/**
 * 공개 슬러그를 읽는 상한. 슬러그만 읽는 가벼운 쿼리라 넉넉히 잡았다. 기간 제한이 없어 공개 이슈가 이 수를 넘으면 가장
 * 오래된 이슈부터 집합에서 빠지고, 그 이슈를 가리키는 옛 시장 글의 링크는 닫힌다(404로 가는 링크보다 낫다).
 */
const PUBLIC_SLUGS_LIMIT = 2000;

/**
 * 이슈 목록(`/market/issues`와 월별 보관함, 사이트맵의 보관함 줄)의 수명(1시간). 그 페이지들의 `revalidate`(3600)와 같아야 한다 —
 * 다르면 더 짧은 쪽이 페이지 재생성 주기를 끌어내린다(`src/app/CLAUDE.md#AP-1`). 라우트 파일은 리터럴이라 이 값을 import하지 못해
 * 테스트가 일치를 지킨다. 이슈가 공개되거나 내려가면 목록 태그가 바로 새로 굽는다.
 */
export const ISSUE_LIST_CACHE_SECONDS = SECONDS_PER_HOUR;

/** 공개 이슈 목록을 읽는 상한. 주 2~5건이라 한참 위이고 항목이 가벼워 데이터 캐시 한도(2MB)에 든다. */
export const ISSUE_LIST_LIMIT = 1000;

/** 이슈 한 건의 페이지 데이터. */
export interface IssuePageData {
    issue: MarketIssueRecord;
    articles: IssueTimelineArticle[];
}

/**
 * 정적 캐시 읽기 결과. `null` 하나로 "이슈가 없다"와 "읽지 못했다"를 합치면 일시적인 DB 오류가 ISR 페이지의 404로
 * 굳는다. 호출부는 `missing`만 404로 보내고 `degraded`는 짧은 재생성으로 낮춘다(`marketArticleStaticCache`와 같다).
 */
export type MarketIssueLoad<T> =
    | { status: 'found'; value: T }
    | { status: 'missing' }
    | { status: 'degraded' };

/** 목록 캐시 항목의 모양. 빈 목록도 `{ items: [] }`라는 값이라 데이터 캐시에 저장된다(`null`이나 던짐은 저장되지 않는다). */
interface CachedList<T> {
    items: T[];
}

/** 캐시 **안쪽**에서 "없음"을 알리는 신호. 던지면 데이터 캐시가 아무것도 저장하지 않는다. */
class NothingToCacheError extends Error {
    constructor() {
        super('nothing to cache');
        this.name = 'NothingToCacheError';
    }
}

/**
 * 이슈를 새로 굽게 한다: 그 이슈의 페이지 태그와 목록 태그. 크론이 브리프를 저장한 **직후** 불러야 한다. 목록 태그는 띠가
 * 놓인 페이지(`/news`·홈·`/market`)의 HTML도 함께 새로 굽는다.
 */
export function revalidateMarketIssue(slug: string): void {
    revalidateTag(marketIssueCacheTag(slug), 'max');
    revalidateTag(MARKET_ISSUES_CACHE_TAG, 'max');
}

/** 목록만 새로 굽게 한다(이슈가 내려갔을 때). */
export function revalidateMarketIssueList(): void {
    revalidateTag(MARKET_ISSUES_CACHE_TAG, 'max');
}

async function readThroughCache<T>(
    keyParts: readonly string[],
    revalidate: number,
    tags: readonly string[],
    read: () => Promise<T | null>,
    logLabel: string
): Promise<MarketIssueLoad<T>> {
    if (isOfflineBuild()) return { status: 'degraded' };
    try {
        const value = await unstable_cache(
            async () => {
                const found = await read();
                if (found === null) throw new NothingToCacheError();
                return found;
            },
            [MARKET_ISSUES_CACHE_TAG, ...keyParts, RELEASE_ID],
            { revalidate, tags: [...tags] }
        )();
        return { status: 'found', value };
    } catch (error) {
        if (error instanceof NothingToCacheError) return { status: 'missing' };
        console.error(`[market-issue] ${logLabel}`, redactDbErrorForLog(error));
        return { status: 'degraded' };
    }
}

/**
 * 목록 읽기. 빈 목록도 정상 결과로 캐시한다: 이슈가 없는 날에 요청마다 DB를 읽지 않게 한다(던지면 데이터 캐시가 아무것도
 * 저장하지 않는다). 이슈가 공개되거나 내려가면 크론이 목록 태그를 무효화하므로 빈 결과가 낡은 채 남지 않는다. 그래서 목록
 * 로더는 `missing`을 돌려주지 않는다: `found`(빈 배열 포함) 아니면 `degraded`다.
 */
async function readListThroughCache<T>(
    keyParts: readonly string[],
    revalidate: number,
    read: () => Promise<T[]>,
    logLabel: string
): Promise<MarketIssueLoad<T[]>> {
    const load = await readThroughCache<CachedList<T>>(
        keyParts,
        revalidate,
        [MARKET_ISSUES_CACHE_TAG],
        async () => ({ items: await read() }),
        logLabel
    );
    return load.status === 'found'
        ? { status: 'found', value: load.value.items }
        : load;
}

function repository(): DrizzleMarketIssueRepository {
    return new DrizzleMarketIssueRepository(getDatabaseClient().db);
}

/**
 * 슬러그의 이슈 페이지 데이터. **공개 이슈만**(`isIssuePublic`) 찾는다: 후보, 브리프 미검증, 없는 슬러그는 모두
 * `missing`이다(빈 화면 200 금지). 모양이 틀린 슬러그는 DB를 읽지 않는다.
 *
 * 한 요청 안의 `generateMetadata`와 페이지가 같은 결과를 보도록 `react.cache`로 감쌌다.
 */
export const loadIssuePageStatic = cache(
    (slug: string): Promise<MarketIssueLoad<IssuePageData>> =>
        isValidIssueSlug(slug)
            ? readThroughCache(
                  ['page', slug],
                  MARKET_ISSUE_PAGE_CACHE_SECONDS,
                  [marketIssueCacheTag(slug)],
                  async () => {
                      const repo = repository();
                      const issue = await repo.findBySlug(slug);
                      if (issue === null || !isIssuePublic(issue)) return null;
                      const articles = await repo.listIssueArticles(issue.id);
                      return { issue, articles };
                  },
                  `page fetch failed (${slug})`
              )
            : Promise.resolve({ status: 'missing' })
);

/**
 * 띠가 보일 `market`의 활성 이슈(검증된 브리프가 있는 발행 이슈, 최대 3건, 최근 순). 없으면 빈 배열로 `found`다(캐시에
 * 저장된다). 읽지 못하면 `degraded`이고 호출부는 띠를 그리지 않는다. 시장은 **항상 명시**한다: 미국 화면이 한국 이슈를
 * 싣거나 그 반대가 되는 일을 호출부 실수로 만들지 않는다(캐시 키에도 시장이 들어 있다).
 */
export const loadActiveIssuesStatic = cache(
    (
        market: MarketIssueMarket
    ): Promise<MarketIssueLoad<ActiveIssueSummary[]>> =>
        readListThroughCache(
            ['active', market, String(MARKET_ISSUE_ACTIVE_LIMIT)],
            ACTIVE_LIST_CACHE_SECONDS,
            async () => {
                const issues = await repository().listActivePublic(
                    market,
                    MARKET_ISSUE_ACTIVE_LIMIT,
                    new Date()
                );
                return issues.flatMap(issue => {
                    const summary = toActiveSummary(issue);
                    return summary === null ? [] : [summary];
                });
            },
            'active issues fetch failed'
        )
);

/**
 * 지금 공개 중인 이슈의 슬러그 전부(`isIssuePublic`과 같은 조건: 발행됐거나 발행 뒤 내려갔고 브리프가 검증됨). 이미 나간
 * 시장 글이 가리키는 이슈 링크가 아직 열리는지 가르는 데 쓴다. 활성 목록(`loadActiveIssuesStatic`)은 최근 3건뿐이라 이 용도로
 * 쓰면 내려간 뒤에도 열리는 이슈의 링크까지 지운다. 수명은 활성 목록과 같은 24시간이고 태그가 새로 굽는다.
 */
export const loadPublicIssueSlugsStatic = cache(
    (market: MarketIssueMarket): Promise<MarketIssueLoad<string[]>> =>
        readListThroughCache(
            ['public-slugs', market],
            ACTIVE_LIST_CACHE_SECONDS,
            () => repository().listPublicSlugs(market, PUBLIC_SLUGS_LIMIT),
            'public issue slugs fetch failed'
        )
);

/**
 * 사이트맵에 싣는 색인 대상 이슈(`sinceDate`(YYYY-MM-DD) 이후 마지막 기사, 최근 순). 키에 날짜가 있어 날이 바뀌면 새
 * 항목이다. 없으면 빈 배열로 `found`다.
 */
export const loadIssueSitemapItemsStatic = cache(
    (
        market: MarketIssueMarket,
        sinceDate: string
    ): Promise<MarketIssueLoad<IssueSitemapItem[]>> =>
        readListThroughCache(
            ['sitemap', market, sinceDate],
            SITEMAP_LIST_CACHE_SECONDS,
            async () =>
                toSitemapItems(
                    await repository().listPublicSince(
                        market,
                        new Date(`${sinceDate}T00:00:00Z`),
                        SITEMAP_ISSUE_LIMIT
                    )
                ),
            'sitemap issues fetch failed'
        )
);

/**
 * 공개 중인 이슈 슬러그의 집합. 읽지 못하면 `null`이다 — 호출부가 링크를 그리지 않는다(알 수 없는 이슈로 가는 링크는 404일
 * 수 있어서). 이 함수 자체는 재생성 주기를 건드리지 않는다. 링크가 전부 닫힌 채 굳으면 눈에 보이는 손실이라, 호출 페이지는
 * `null`일 때 재생성 주기를 짧게 낮춰 곧 복구되게 한다(선택적 보강을 revalidate에 반영하지 않는 AP-1의 예외).
 */
export async function loadPublicIssueSlugSet(
    market: MarketIssueMarket
): Promise<ReadonlySet<string> | null> {
    const load = await loadPublicIssueSlugsStatic(market);
    return load.status === 'found' ? new Set(load.value) : null;
}

/**
 * 띠를 그릴 활성 이슈. 없거나 읽지 못하면 빈 배열이라 띠가 그려지지 않는다. 띠는 핵심 콘텐츠가 아니라 보강이므로 읽기
 * 실패가 호출 페이지의 재생성 주기를 낮추지 않는다(`src/app/CLAUDE.md#AP-1`: 선택적 보강은 revalidate를 낮추지 않는다).
 */
export async function loadActiveIssueSummaries(
    market: MarketIssueMarket
): Promise<ActiveIssueSummary[]> {
    const load = await loadActiveIssuesStatic(market);
    return load.status === 'found' ? load.value : [];
}

/**
 * 한 시장의 공개 이슈 목록(최근 마지막 기사 순, 상한 `ISSUE_LIST_LIMIT`). 인덱스(`/market/issues`)의 활성·최근 구역, 달 링크,
 * 사이트맵의 보관함 줄이 모두 이 목록에서 나온다 — 페이지와 사이트맵이 같은 입력을 보므로 색인 판정이 갈라지지 않는다. 시장은
 * **항상 명시**하고(캐시 키에도 들어 있다) 항목에도 `market`이 붙는다. 이슈가 없으면 빈 배열로 `found`다(캐시에 저장된다).
 *
 * 월별 보관함은 이 목록을 쓰지 않는다. 상한에 걸리면 옛 달이 잘려 나가므로 달마다 직접 읽는다(`loadIssueMonthStatic`).
 */
export const loadPublicIssueListStatic = cache(
    (market: MarketIssueMarket): Promise<MarketIssueLoad<IssueListItem[]>> =>
        readListThroughCache(
            ['list', market, String(ISSUE_LIST_LIMIT)],
            ISSUE_LIST_CACHE_SECONDS,
            async () => {
                const issues = await repository().listPublicSince(
                    market,
                    new Date(0),
                    ISSUE_LIST_LIMIT
                );
                return issues.flatMap(issue => {
                    const item = toListItem(issue, market);
                    return item === null ? [] : [item];
                });
            },
            `public issue list fetch failed (${market})`
        )
);

/**
 * 한 시장의 한 달 보관함: 그 달에 **처음 보도된** 공개 이슈(최근 순). 인덱스용 목록(`loadPublicIssueListStatic`)은 상한이 있어 이슈가
 * 쌓이면 가장 오래된 달부터 잘리는데, 보관함이 그 목록에서 달을 거르면 옛 보관함이 조용히 비게 된다. 그래서 달마다 범위를 직접
 * 읽는다(시장 글의 `loadMonthArticlesStatic`과 같은 방식). 달은 UTC 기준이다(`firstSeen`이 UTC 시각이다). `react.cache`가 인자의
 * 동일성으로 묶으므로 달은 객체가 아니라 숫자로 받는다(메타데이터와 페이지가 한 읽기를 나눈다). 이슈가 없으면 빈 배열로 `found`다.
 */
export const loadIssueMonthStatic = cache(
    (
        market: MarketIssueMarket,
        year: number,
        month: number
    ): Promise<MarketIssueLoad<IssueListItem[]>> => {
        const archive: ArchiveMonth = { year, month };
        const { start, end } = archiveMonthRange(archive);
        return readListThroughCache(
            [
                'month',
                market,
                archiveMonthKey(archive),
                String(ISSUE_LIST_LIMIT),
            ],
            ISSUE_LIST_CACHE_SECONDS,
            async () => {
                const issues = await repository().listPublicFirstSeenBetween(
                    market,
                    new Date(`${start}T00:00:00Z`),
                    new Date(`${end}T00:00:00Z`),
                    ISSUE_LIST_LIMIT
                );
                return issues.flatMap(issue => {
                    const item = toListItem(issue, market);
                    return item === null ? [] : [item];
                });
            },
            `issue month fetch failed (${market}:${archiveMonthKey(archive)})`
        );
    }
);

/**
 * 두 시장의 읽기를 하나로 합친다: 모두 `found`면 항목을 시장 순서(`MARKET_ISSUE_MARKETS`: 미국, 한국)대로 이어 `found`, 하나라도
 * `degraded`면 `degraded`다. 한 시장만 빠진 화면은 이슈가 사라진 것처럼 읽히고 그 모습이 재생성 주기 동안 굳으므로, 페이지·사이트맵·
 * RSS가 같은 입력(전부 또는 읽기 실패)을 보게 한다. 한국 이슈가 아직 없으면(플래그가 꺼진 동안) 그 시장은 빈 배열의 `found`다.
 */
function mergeMarketLoads(
    loads: readonly MarketIssueLoad<IssueListItem[]>[]
): MarketIssueLoad<IssueListItem[]> {
    const items: IssueListItem[] = [];
    for (const load of loads) {
        if (load.status !== 'found') return { status: 'degraded' };
        items.push(...load.value);
    }
    return { status: 'found', value: items };
}

/** 두 시장의 공개 이슈 목록(미국 먼저). 인덱스·사이트맵·RSS가 읽는다. 항목마다 `market`이 있다. */
export async function loadAllPublicIssueListStatic(): Promise<
    MarketIssueLoad<IssueListItem[]>
> {
    return mergeMarketLoads(
        await Promise.all(MARKET_ISSUE_MARKETS.map(loadPublicIssueListStatic))
    );
}

/** 두 시장의 한 달 보관함(미국 먼저). 월별 보관함 페이지가 읽는다. */
export async function loadAllIssueMonthStatic(
    year: number,
    month: number
): Promise<MarketIssueLoad<IssueListItem[]>> {
    return mergeMarketLoads(
        await Promise.all(
            MARKET_ISSUE_MARKETS.map(market =>
                loadIssueMonthStatic(market, year, month)
            )
        )
    );
}
