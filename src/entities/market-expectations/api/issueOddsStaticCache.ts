import 'server-only';
import { revalidateTag, unstable_cache } from 'next/cache';
import { cache } from 'react';
import { issueOddsCacheTag } from '@/entities/market-expectations/lib/issueOddsCacheTag';
import type { IssueOddsLink } from '@/entities/market-expectations/lib/issueOddsMatch';
import { isOfflineBuild } from '@/shared/api/offlineBuild';
import { RELEASE_ID } from '@/shared/config/release';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { redisIssueOddsStore } from './issueOddsStore';

/**
 * 이슈 페이지(`revalidate = 1800`)와 같은 수명. 다르면 더 짧은 쪽이 페이지의 재생성 주기를 끌어내린다
 * (`src/app/CLAUDE.md#AP-1`). 이음이 바뀌면 크론이 태그로 먼저 비운다.
 */
export const ISSUE_ODDS_CACHE_SECONDS = 1800;

/** 이음이 바뀐 이슈의 데이터 캐시를 비운다. 이 캐시를 읽는 이슈 페이지와 시장 기대 페이지가 함께 새로 구워진다. */
export function revalidateIssueOdds(slug: string): void {
    revalidateTag(issueOddsCacheTag(slug), 'max');
}

/**
 * 시장 기대 페이지(`revalidate = 3600`)와 같은 수명. 이 페이지는 활성 이슈마다 이음을 읽으므로 1800초 항목을 읽으면 페이지의
 * 재생성 주기가 1800초로 내려간다(`src/app/CLAUDE.md#AP-1`). 같은 태그를 달아 이음이 바뀌면 두 캐시가 함께 비워진다.
 */
export const ISSUE_ODDS_EXPECTATIONS_CACHE_SECONDS = 3600;

/**
 * 이음 읽기 함수를 만든다. 빈 목록도 정상 값이라 캐시에 저장된다(이어진 시장이 없는 이슈가 요청마다 Redis를 읽지 않게).
 * 읽지 못하면 빈 목록이다 — 사건 확률은 이슈 본문의 보강이라 읽기 실패가 페이지를 막거나 재생성 주기를 낮추지 않는다
 * (`src/app/CLAUDE.md#AP-1`). 수명은 읽는 페이지의 `revalidate`와 같아야 한다.
 */
function createIssueOddsLoader(
    revalidate: number,
    keyScope: string
): (slug: string) => Promise<readonly IssueOddsLink[]> {
    return cache(async (slug: string): Promise<readonly IssueOddsLink[]> => {
        if (isOfflineBuild()) return [];
        try {
            const value = await unstable_cache(
                async () => ({
                    links: (await redisIssueOddsStore.read(slug))?.links ?? [],
                }),
                ['issue-odds', keyScope, slug, RELEASE_ID],
                { revalidate, tags: [issueOddsCacheTag(slug)] }
            )();
            return value.links;
        } catch (error) {
            console.error(
                '[market-expectations] issue odds read failed:',
                redactDbErrorForLog(error)
            );
            return [];
        }
    });
}

/** 이슈 페이지(1800초)가 읽는다. */
export const loadIssueOddsLinksStatic = createIssueOddsLoader(
    ISSUE_ODDS_CACHE_SECONDS,
    'issue'
);

/** 시장 기대 페이지(3600초)가 읽는다. */
export const loadIssueOddsLinksForExpectationsStatic = createIssueOddsLoader(
    ISSUE_ODDS_EXPECTATIONS_CACHE_SECONDS,
    'expectations'
);
