import 'server-only';
import { revalidateTag, unstable_cache } from 'next/cache';
import { cache } from 'react';
import { isOfflineBuild } from '@/shared/api/offlineBuild';
import { RELEASE_ID } from '@/shared/config/release';
import { SECONDS_PER_DAY, SECONDS_PER_HOUR } from '@/shared/config/time';
import { getDatabaseClient } from '@/shared/db/client';
import type {
    MarketArticleKindValue,
    MarketArticleMarketValue,
} from '@/shared/db/constants';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import {
    archiveMonthKey,
    archiveMonthRange,
    type ArchiveMonth,
} from '@/shared/lib/archiveMonth';
import { parseArticleDateParam } from '../lib/articlePaths';
import { latestIndexableArticle } from '../lib/isArticleIndexable';
import {
    KR_CLOSE_KO_SCOPE,
    KR_PREOPEN_KO_SCOPE,
    US_CLOSE_KO_SCOPE,
    US_PREOPEN_KO_SCOPE,
    type KrCloseArticleRecord,
    type KrPreopenArticleRecord,
    type MarketArticleAdjacent,
    type MarketArticleIndexEntry,
    type MarketArticleListItem,
    type MarketArticleMonthCount,
    type MarketArticleRecord,
    type MarketArticleScope,
    type PreopenArticleRecord,
} from '../model';
import { DrizzleMarketArticleRepository } from './marketArticleRepository';

/** 시장 글을 읽는 모든 데이터 캐시의 태그. 발행이 이 태그를 무효화한다. */
export const MARKET_ARTICLE_CACHE_TAG = 'market-article';

/** 세션 하나의 글만 무효화하는 태그. 발행·재검증이 그 날짜 페이지만 새로 굽게 한다. */
export function marketArticleDateTag(
    sessionDate: string,
    market: MarketArticleMarketValue = 'us'
): string {
    return `${MARKET_ARTICLE_CACHE_TAG}:${market}:${sessionDate}`;
}

/** 장 시작 전 글 하나의 태그. 같은 날짜의 마감 글 태그와 갈라, 한쪽 발행이 다른 쪽 페이지를 다시 굽게 하지 않는다. */
export function marketPreopenDateTag(
    sessionDate: string,
    market: MarketArticleMarketValue = 'us'
): string {
    return `${MARKET_ARTICLE_CACHE_TAG}:${market}:${sessionDate}:preopen`;
}

/**
 * 발행 경로는 `market_articles`를 upsert한 **직후마다** 이 함수를 불러야 한다. 글 읽기는 상태와 무관하게(`found`면
 * `published`든 `failed`든) 24시간 캐시되므로, 무효화가 없으면 낡은 행이 그 시간만큼 남는다(SERVER.md#DC-9:
 * 허용하는 낡음의 창 = 이 TTL). 허브 목록 태그와 그 날짜 태그를 함께 만료시킨다.
 */
export function revalidateMarketArticle(
    sessionDate: string,
    kind: MarketArticleKindValue = 'close',
    market: MarketArticleMarketValue = 'us'
): void {
    revalidateTag(MARKET_ARTICLE_CACHE_TAG, 'max');
    revalidateTag(
        kind === 'preopen'
            ? marketPreopenDateTag(sessionDate, market)
            : marketArticleDateTag(sessionDate, market),
        'max'
    );
}

/**
 * 정적 캐시 읽기 결과. `null` 하나로 "글이 없다"와 "읽지 못했다"를 합치면, 일시적인 DB 오류가 ISR 페이지의
 * 404로 하루 동안 굳는다. 호출부는 `missing`만 `notFound()`로 보내고 `degraded`는 준비 중 화면으로 낮춘다.
 */
export type MarketArticleLoad<T> =
    | { status: 'found'; value: T }
    | { status: 'missing' }
    | { status: 'degraded' };

/** 캐시 **안쪽**에서 "없음"을 알리는 신호. 던지면 데이터 캐시가 아무것도 저장하지 않는다. */
class NothingToCacheError extends Error {
    constructor() {
        super('nothing to cache');
        this.name = 'NothingToCacheError';
    }
}

/**
 * 허브가 보이는 글 수이자 허브·RSS·홈·`/market` 카드가 공유하는 목록 크기. 같은 `limit`이면 같은 데이터 캐시
 * 항목(`loadRecentMarketArticlesStatic`)을 읽는다 — 크기를 따로 두면 항목이 갈라져 DB 읽기가 늘어난다.
 */
export const MARKET_ARTICLE_LIST_LIMIT = 60;

/**
 * 읽기 본체는 `unstable_cache` 안에서 한다 — 글 페이지는 ISR 정적 렌더라 캐시 밖 DB 조회는 렌더를 동적으로 바꾼다
 * (`src/app/CLAUDE.md` 축 1). 없음과 오류는 **캐시 밖**에서 가른다: 안에서 `null`을 돌려주면 "아직 안 나왔다"가
 * 하루 동안, 장애가 하루 동안 캐시된다.
 */
async function readThroughCache<T>(
    keyParts: readonly string[],
    revalidate: number,
    tags: readonly string[],
    read: () => Promise<T | null>,
    logLabel: string
): Promise<MarketArticleLoad<T>> {
    if (isOfflineBuild()) return { status: 'degraded' };
    try {
        const value = await unstable_cache(
            async () => {
                const found = await read();
                if (found === null) throw new NothingToCacheError();
                return found;
            },
            [MARKET_ARTICLE_CACHE_TAG, ...keyParts, RELEASE_ID],
            { revalidate, tags: [...tags] }
        )();
        return { status: 'found', value };
    } catch (error) {
        if (error instanceof NothingToCacheError) return { status: 'missing' };
        console.error(
            `[market-article] ${logLabel}`,
            redactDbErrorForLog(error)
        );
        return { status: 'degraded' };
    }
}

/**
 * `sessionDate`(ET `YYYY-MM-DD`)의 한국어 미국 장 마감 글. 페이지 revalidate(24시간)와 TTL을 맞췄고, 발행이
 * `marketArticleDateTag`로 바로 무효화한다. 오프라인 빌드·테이블 없음(마이그레이션 전)·DB 오류는 `degraded`다.
 *
 * 글이 없거나 비어 있으면 `missing`이고 캐시에 남지 않는다(발행 직후 첫 요청이 곧바로 새 글을 읽는다).
 */
export const loadMarketArticleStatic = cache(
    (sessionDate: string): Promise<MarketArticleLoad<MarketArticleRecord>> =>
        // 형식·달력·범위가 틀린 추측 주소는 DB를 읽지 않는다(`missing`은 캐시되지 않아 읽기가 무한정 늘 수 있다).
        parseArticleDateParam(sessionDate, new Date()) === null
            ? Promise.resolve({ status: 'missing' })
            : readThroughCache(
                  ['close', 'us', 'ko', sessionDate],
                  SECONDS_PER_DAY,
                  [MARKET_ARTICLE_CACHE_TAG, marketArticleDateTag(sessionDate)],
                  () =>
                      new DrizzleMarketArticleRepository(
                          getDatabaseClient().db
                      ).findBySlug({ ...US_CLOSE_KO_SCOPE, slug: sessionDate }),
                  `article fetch failed (${sessionDate})`
              )
);

/**
 * `sessionDate`(ET)의 한국어 미국 장 시작 전 글. 마감 글(`loadMarketArticleStatic`)과 같은 규칙(24시간 TTL, 발행 태그
 * 무효화, 없음·오류 분리, 추측 주소는 DB 전에 거른다)을 따르고 캐시 키·태그만 종류로 갈린다.
 */
export const loadMarketPreopenArticleStatic = cache(
    (sessionDate: string): Promise<MarketArticleLoad<PreopenArticleRecord>> =>
        parseArticleDateParam(sessionDate, new Date()) === null
            ? Promise.resolve({ status: 'missing' })
            : readThroughCache(
                  ['preopen', 'us', 'ko', sessionDate],
                  SECONDS_PER_DAY,
                  [MARKET_ARTICLE_CACHE_TAG, marketPreopenDateTag(sessionDate)],
                  () =>
                      new DrizzleMarketArticleRepository(
                          getDatabaseClient().db
                      ).findPreopenBySlug({
                          market: US_PREOPEN_KO_SCOPE.market,
                          locale: US_PREOPEN_KO_SCOPE.locale,
                          slug: sessionDate,
                      }),
                  `preopen article fetch failed (${sessionDate})`
              )
);

/**
 * 허브용 최근 글(최신순, 표 스냅샷 없음). TTL은 1시간이다 — 찾은 목록은 허브 페이지(5분)가 더 자주 다시 구워도 DB를 다시
 * 읽지 않고, 발행이 `MARKET_ARTICLE_CACHE_TAG`로 바로 무효화한다. 글이 하나도 없으면
 * `missing`(허브는 빈 화면으로 noindex)이고 캐시에 남지 않는다.
 */
export const loadRecentMarketArticlesStatic = cache(
    (limit: number): Promise<MarketArticleLoad<MarketArticleListItem[]>> =>
        readThroughCache(
            ['recent', 'close', 'us', 'ko', String(limit)],
            SECONDS_PER_HOUR,
            [MARKET_ARTICLE_CACHE_TAG],
            async () => {
                const rows = await new DrizzleMarketArticleRepository(
                    getDatabaseClient().db
                ).listRecent(limit);
                return rows.length === 0 ? null : rows;
            },
            'recent articles fetch failed'
        )
);

/**
 * 사이트맵·RSS·허브 lastmod가 쓰는 색인 대상 글(`published`이고 `indexable`, 세션 날짜가 `sinceDate` 이상, 최신순).
 * 정적 사이트맵 라우트가 1시간마다 읽으므로 그 주기에 TTL을 맞췄고, 발행이 `MARKET_ARTICLE_CACHE_TAG`로 바로 무효화한다.
 * 키에 `sinceDate`가 들어 있어 날짜가 바뀌면 새 항목이다. 하나도 없으면 `missing`이고 캐시에 남지 않는다.
 */
export const loadIndexableArticleEntriesStatic = cache(
    (
        sinceDate: string
    ): Promise<MarketArticleLoad<MarketArticleIndexEntry[]>> =>
        readThroughCache(
            ['indexable', 'close', 'us', 'ko', sinceDate],
            SECONDS_PER_HOUR,
            [MARKET_ARTICLE_CACHE_TAG],
            async () => {
                const rows = await new DrizzleMarketArticleRepository(
                    getDatabaseClient().db
                ).listIndexableSince(sinceDate);
                return rows.length === 0 ? null : rows;
            },
            'indexable articles fetch failed'
        )
);

/** 허브용 최근 장 시작 전 글. `loadRecentMarketArticlesStatic`과 같은 규칙이고 캐시 키만 종류로 갈린다. */
export const loadRecentPreopenArticlesStatic = cache(
    (limit: number): Promise<MarketArticleLoad<MarketArticleListItem[]>> =>
        readThroughCache(
            ['recent', 'preopen', 'us', 'ko', String(limit)],
            SECONDS_PER_HOUR,
            [MARKET_ARTICLE_CACHE_TAG],
            async () => {
                const rows = await new DrizzleMarketArticleRepository(
                    getDatabaseClient().db
                ).listRecent(limit, US_PREOPEN_KO_SCOPE);
                return rows.length === 0 ? null : rows;
            },
            'recent preopen articles fetch failed'
        )
);

/** 사이트맵·RSS용 색인 대상 장 시작 전 글. `loadIndexableArticleEntriesStatic`과 같은 규칙이다. */
export const loadIndexablePreopenEntriesStatic = cache(
    (
        sinceDate: string
    ): Promise<MarketArticleLoad<MarketArticleIndexEntry[]>> =>
        readThroughCache(
            ['indexable', 'preopen', 'us', 'ko', sinceDate],
            SECONDS_PER_HOUR,
            [MARKET_ARTICLE_CACHE_TAG],
            async () => {
                const rows = await new DrizzleMarketArticleRepository(
                    getDatabaseClient().db
                ).listIndexableSince(sinceDate, US_PREOPEN_KO_SCOPE);
                return rows.length === 0 ? null : rows;
            },
            'indexable preopen articles fetch failed'
        )
);

/**
 * 홈과 `/market`의 "가장 최근 마감 시황" 카드가 가리킬 글. 색인 대상 글만 고른다 — 표만 있는 글은 카드로 권하지 않는다.
 * 허브와 같은 목록 캐시를 읽으므로 DB를 더 치지 않는다. 읽지 못하거나 글이 없으면 `null`이라 카드가 그려지지 않는다.
 */
export async function loadLatestIndexableArticleStatic(): Promise<MarketArticleListItem | null> {
    const load = await loadRecentMarketArticlesStatic(
        MARKET_ARTICLE_LIST_LIMIT
    );
    return load.status === 'found' ? latestIndexableArticle(load.value) : null;
}

/**
 * `/economy`·`/news`(미국)와 `/economy/kr`(한국, `market`)가 가리킬 그 시장의 가장 최근 마감 글의 링크 정보(주소·제목·요약). 세 페이지의
 * revalidate(24시간)와 TTL을 맞춘 따로의 데이터 캐시다 — 허브 목록 캐시(1시간)를 읽으면 페이지의 재생성 주기가 1시간으로 끌려 내려간다
 * (`src/app/CLAUDE.md#AP-1`). 새 글이 발행되면 `MARKET_ARTICLE_CACHE_TAG`가 바로 비우므로 링크가 낡은 채 남지 않는다.
 * 색인 대상 글이 없거나 읽지 못하면 `null`이다: 링크는 보강이라 페이지의 재생성 주기를 낮추지 않는다.
 */
export const loadLatestArticleLinkStatic = cache(
    async (
        market: MarketArticleMarketValue = 'us'
    ): Promise<Pick<
        MarketArticleListItem,
        'slug' | 'title' | 'summary'
    > | null> => {
        const load = await readThroughCache(
            ['latest-link', 'close', market, 'ko'],
            SECONDS_PER_DAY,
            [MARKET_ARTICLE_CACHE_TAG],
            async () => {
                const rows = await new DrizzleMarketArticleRepository(
                    getDatabaseClient().db
                ).listRecent(
                    MARKET_ARTICLE_LIST_LIMIT,
                    market === 'kr' ? KR_CLOSE_KO_SCOPE : US_CLOSE_KO_SCOPE
                );
                const latest = latestIndexableArticle(rows);
                return latest === null
                    ? null
                    : {
                          slug: latest.slug,
                          title: latest.title,
                          summary: latest.summary,
                      };
            },
            `latest ${market} article link fetch failed`
        );
        return load.status === 'found' ? load.value : null;
    }
);

/**
 * `sessionDate`(KST)의 한국어 한국 장 마감 글. 미국 글(`loadMarketArticleStatic`)과 같은 규칙(24시간 TTL, 발행 태그 무효화,
 * 없음·오류 분리, 추측 주소는 DB 전에 거른다)이고, 날짜 판정이 KST라 한국 오전에도 오늘 글이 미래로 걸리지 않는다.
 */
export const loadKrMarketArticleStatic = cache(
    (sessionDate: string): Promise<MarketArticleLoad<KrCloseArticleRecord>> =>
        parseArticleDateParam(sessionDate, new Date(), 'kr') === null
            ? Promise.resolve({ status: 'missing' })
            : readThroughCache(
                  ['close', 'kr', 'ko', sessionDate],
                  SECONDS_PER_DAY,
                  [
                      MARKET_ARTICLE_CACHE_TAG,
                      marketArticleDateTag(sessionDate, 'kr'),
                  ],
                  () =>
                      new DrizzleMarketArticleRepository(
                          getDatabaseClient().db
                      ).findKrCloseBySlug(sessionDate),
                  `kr article fetch failed (${sessionDate})`
              )
);

/** `sessionDate`(KST)의 한국어 한국 장 시작 전 글. `loadKrMarketArticleStatic`과 같은 규칙이고 키·태그만 종류로 갈린다. */
export const loadKrMarketPreopenArticleStatic = cache(
    (
        sessionDate: string
    ): Promise<MarketArticleLoad<KrPreopenArticleRecord>> =>
        parseArticleDateParam(sessionDate, new Date(), 'kr') === null
            ? Promise.resolve({ status: 'missing' })
            : readThroughCache(
                  ['preopen', 'kr', 'ko', sessionDate],
                  SECONDS_PER_DAY,
                  [
                      MARKET_ARTICLE_CACHE_TAG,
                      marketPreopenDateTag(sessionDate, 'kr'),
                  ],
                  () =>
                      new DrizzleMarketArticleRepository(
                          getDatabaseClient().db
                      ).findKrPreopenBySlug(sessionDate),
                  `kr preopen article fetch failed (${sessionDate})`
              )
);

/** 허브용 최근 한국 글(`scope`의 종류). `loadRecentMarketArticlesStatic`과 같은 규칙이다. */
function loadRecentKr(
    scope: MarketArticleScope,
    limit: number
): Promise<MarketArticleLoad<MarketArticleListItem[]>> {
    return readThroughCache(
        ['recent', scope.kind, 'kr', 'ko', String(limit)],
        SECONDS_PER_HOUR,
        [MARKET_ARTICLE_CACHE_TAG],
        async () => {
            const rows = await new DrizzleMarketArticleRepository(
                getDatabaseClient().db
            ).listRecent(limit, scope);
            return rows.length === 0 ? null : rows;
        },
        `recent kr ${scope.kind} articles fetch failed`
    );
}

export const loadRecentKrArticlesStatic = cache((limit: number) =>
    loadRecentKr(KR_CLOSE_KO_SCOPE, limit)
);

export const loadRecentKrPreopenArticlesStatic = cache((limit: number) =>
    loadRecentKr(KR_PREOPEN_KO_SCOPE, limit)
);

/**
 * `/market/kr`의 "가장 최근 마감 시황" 카드가 가리킬 한국 마감 글. 미국 글(`loadLatestIndexableArticleStatic`)과 같은 규칙으로
 * 색인 대상 글만 고르고, 한국 허브와 같은 목록 캐시를 읽어 DB를 더 치지 않는다. 읽지 못하거나 글이 없으면 `null`이다.
 */
export async function loadLatestIndexableKrArticleStatic(): Promise<MarketArticleListItem | null> {
    const load = await loadRecentKrArticlesStatic(MARKET_ARTICLE_LIST_LIMIT);
    return load.status === 'found' ? latestIndexableArticle(load.value) : null;
}

/** 사이트맵·RSS용 색인 대상 한국 글(`scope`의 종류). `loadIndexableArticleEntriesStatic`과 같은 규칙이다. */
function loadIndexableKr(
    scope: MarketArticleScope,
    sinceDate: string
): Promise<MarketArticleLoad<MarketArticleIndexEntry[]>> {
    return readThroughCache(
        ['indexable', scope.kind, 'kr', 'ko', sinceDate],
        SECONDS_PER_HOUR,
        [MARKET_ARTICLE_CACHE_TAG],
        async () => {
            const rows = await new DrizzleMarketArticleRepository(
                getDatabaseClient().db
            ).listIndexableSince(sinceDate, scope);
            return rows.length === 0 ? null : rows;
        },
        `indexable kr ${scope.kind} articles fetch failed`
    );
}

export const loadIndexableKrArticleEntriesStatic = cache((sinceDate: string) =>
    loadIndexableKr(KR_CLOSE_KO_SCOPE, sinceDate)
);

export const loadIndexableKrPreopenEntriesStatic = cache((sinceDate: string) =>
    loadIndexableKr(KR_PREOPEN_KO_SCOPE, sinceDate)
);

/**
 * 글 페이지의 "이전·다음 시황" 링크가 읽는 이웃(같은 시장·같은 종류의 색인 대상 글). 글 페이지의 revalidate(24시간)와 TTL을
 * 맞췄다 — 짧으면 이 항목의 수명이 글 페이지의 재생성 주기를 끌어내린다(`src/app/CLAUDE.md#AP-1`). 새 글이 발행되면
 * `MARKET_ARTICLE_CACHE_TAG`가 바로 비워 앞 글의 "다음" 링크가 낡은 채 남지 않는다. 이웃이 하나도 없어도 `{ previous: null,
 * next: null }`이라는 값이라 `found`다(`missing`을 돌려주지 않는다). 못 읽으면 `degraded`이고 호출부는 링크만 뺀다 — 링크는
 * 보강이라 페이지의 재생성 주기를 낮추지 않는다.
 */
export const loadAdjacentArticlesStatic = cache(
    (
        scope: MarketArticleScope,
        sessionDate: string
    ): Promise<MarketArticleLoad<MarketArticleAdjacent>> =>
        readThroughCache(
            ['adjacent', scope.kind, scope.market, scope.locale, sessionDate],
            SECONDS_PER_DAY,
            [MARKET_ARTICLE_CACHE_TAG],
            () =>
                new DrizzleMarketArticleRepository(
                    getDatabaseClient().db
                ).findAdjacentIndexable(scope, sessionDate),
            `adjacent articles fetch failed (${scope.market}:${scope.kind}:${sessionDate})`
        )
);

/**
 * 월별 보관함의 글(그 시장의 마감·개장 전 모두, 표 스냅샷 없음). 보관함 페이지 revalidate(1시간)와 TTL을 맞췄다. 그 달에
 * 글이 하나도 없으면 `missing`(404)이고 캐시에 남지 않는다.
 */
export const loadMonthArticlesStatic = cache(
    (
        market: MarketArticleMarketValue,
        year: number,
        month: number
    ): Promise<MarketArticleLoad<MarketArticleListItem[]>> => {
        // `react.cache`는 인자의 동일성으로 묶으므로 달은 객체가 아니라 숫자로 받는다(메타데이터와 페이지가 한 읽기를 나눈다).
        const archive: ArchiveMonth = { year, month };
        return readThroughCache(
            ['month', market, 'ko', archiveMonthKey(archive)],
            SECONDS_PER_HOUR,
            [MARKET_ARTICLE_CACHE_TAG],
            async () => {
                const { start, end } = archiveMonthRange(archive);
                const rows = await new DrizzleMarketArticleRepository(
                    getDatabaseClient().db
                ).listByDateRange(market, start, end);
                return rows.length === 0 ? null : rows;
            },
            `month articles fetch failed (${market}:${archiveMonthKey(archive)})`
        );
    }
);

/**
 * 한 시장의 달별 글 수. 시장 허브의 달 링크와 사이트맵의 월별 보관함 줄이 읽는다. 글이 하나도 없으면 `missing`이다.
 */
export const loadMonthCountsStatic = cache(
    (
        market: MarketArticleMarketValue
    ): Promise<MarketArticleLoad<MarketArticleMonthCount[]>> =>
        readThroughCache(
            ['month-counts', market, 'ko'],
            SECONDS_PER_HOUR,
            [MARKET_ARTICLE_CACHE_TAG],
            async () => {
                const rows = await new DrizzleMarketArticleRepository(
                    getDatabaseClient().db
                ).listMonthCounts(market);
                return rows.length === 0 ? null : rows;
            },
            `month counts fetch failed (${market})`
        )
);
