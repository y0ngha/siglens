import 'server-only';
import { revalidateTag, unstable_cache } from 'next/cache';
import { cache } from 'react';
import { isOfflineBuild } from '@/shared/api/offlineBuild';
import { RELEASE_ID } from '@/shared/config/release';
import { SECONDS_PER_DAY, SECONDS_PER_HOUR } from '@/shared/config/time';
import { getDatabaseClient } from '@/shared/db/client';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { parseArticleDateParam } from '../lib/articlePaths';
import {
    US_CLOSE_KO_SCOPE,
    type MarketArticleListItem,
    type MarketArticleRecord,
} from '../model';
import { DrizzleMarketArticleRepository } from './marketArticleRepository';

/** 시장 글을 읽는 모든 데이터 캐시의 태그. 발행이 이 태그를 무효화한다. */
export const MARKET_ARTICLE_CACHE_TAG = 'market-article';

/** 세션 하나의 글만 무효화하는 태그. 발행·재검증이 그 날짜 페이지만 새로 굽게 한다. */
export function marketArticleDateTag(sessionDate: string): string {
    return `${MARKET_ARTICLE_CACHE_TAG}:us:${sessionDate}`;
}

/**
 * 발행 경로는 `market_articles`를 upsert한 **직후마다** 이 함수를 불러야 한다. 글 읽기는 상태와 무관하게(`found`면
 * `published`든 `failed`든) 24시간 캐시되므로, 무효화가 없으면 낡은 행이 그 시간만큼 남는다(SERVER.md#DC-9:
 * 허용하는 낡음의 창 = 이 TTL). 허브 목록 태그와 그 날짜 태그를 함께 만료시킨다.
 */
export function revalidateMarketArticle(sessionDate: string): void {
    revalidateTag(MARKET_ARTICLE_CACHE_TAG, 'max');
    revalidateTag(marketArticleDateTag(sessionDate), 'max');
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
 * 허브용 최근 글(최신순, 표 스냅샷 없음). 허브 페이지 revalidate(1시간)와 TTL을 맞췄다. 글이 하나도 없으면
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
