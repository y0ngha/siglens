import { matchIssueCluster, type OpenMarketIssue } from '@y0ngha/siglens-core';
import type { IssueClusterArticle, MarketIssueTopic } from '../model';

/** 이미 저장된 열린 이슈와 거기 이어진 기사들(묶기가 이어 붙일 곳). */
export interface OpenIssueForClustering {
    id: string;
    eventKey: string | null;
    titleKo: string;
    topic: MarketIssueTopic;
    firstSeen: Date;
    /** 이어진 기사 전부(창 밖의 옛 기사 포함). */
    articles: readonly IssueClusterArticle[];
}

export interface IssueCluster {
    /** 저장된 이슈에 이어지면 그 id, 이번에 새로 생긴 묶음이면 `null`. */
    issueId: string | null;
    /** 묶음의 기사 전부: 이미 이어진 것 + 이번 tick에 새로 붙은 것(발행 시각 순). */
    articles: IssueClusterArticle[];
    /** 이 중 아직 이슈에 이어지지 않은(이번 tick에 새로 붙은) 기사. */
    newArticles: IssueClusterArticle[];
}

interface Working {
    id: string;
    issueId: string | null;
    titleKo: string;
    storedEventKey: string | null;
    firstSeen: Date;
    articles: IssueClusterArticle[];
    newArticles: IssueClusterArticle[];
}

const byPublished = (a: IssueClusterArticle, b: IssueClusterArticle): number =>
    a.publishedAt.getTime() - b.publishedAt.getTime() ||
    a.id.localeCompare(b.id);

/** 가장 많은 값(동률이면 먼저 나온 값). 비면 `null`. */
function mostCommon<T>(values: readonly T[]): T | null {
    const counts = values.reduce(
        (acc, value) => acc.set(value, (acc.get(value) ?? 0) + 1),
        new Map<T, number>()
    );
    return (
        [...counts].reduce<[T, number] | null>(
            (best, entry) =>
                best === null || entry[1] > best[1] ? entry : best,
            null
        )?.[0] ?? null
    );
}

/** 묶음의 다수 주제. `articles`는 비어 있지 않아야 한다. */
export function clusterTopic(
    articles: readonly IssueClusterArticle[]
): MarketIssueTopic {
    const topic = mostCommon(articles.map(article => article.topic));
    if (topic === null) throw new Error('clusterTopic needs an article');
    return topic;
}

/**
 * 묶음의 대표 사건 키: 저장된 키가 있으면 그것, 없으면 기사 키 중 가장 많은 것(같은 사건을 모델이 여러 말로 부르므로
 * 첫 기사의 키가 비어 있어도 나머지가 채운다).
 */
export function clusterEventKey(
    storedEventKey: string | null,
    articles: readonly IssueClusterArticle[]
): string | null {
    return (
        storedEventKey ??
        mostCommon(
            articles.flatMap(article =>
                article.eventKey === null ? [] : [article.eventKey]
            )
        )
    );
}

function toOpenEntry(working: Working): OpenMarketIssue {
    const primary = clusterEventKey(working.storedEventKey, working.articles);
    const others = new Set(
        working.articles.flatMap(article =>
            article.eventKey === null || article.eventKey === primary
                ? []
                : [article.eventKey]
        )
    );
    return {
        id: working.id,
        eventKey: primary,
        titleKo: working.titleKo,
        eventKeys: [...others],
        topic: clusterTopic(working.articles),
        firstSeenAt: working.firstSeen.toISOString(),
    };
}

/**
 * 창 안의 기사를 열린 이슈와 새 묶음으로 나눈다.
 *
 * - 이미 이슈에 이어진 기사는 그 이슈에 둔다(배정이 tick마다 흔들리지 않게).
 * - 나머지는 발행 시각 순으로 하나씩 core `matchIssueCluster`(사건 키 → 사건 키 단어 겹침 → 제목 3-gram 유사도)로 열린
 *   이슈나 이번 tick에 만든 새 묶음에 붙이고, 어디에도 안 맞으면 새 묶음을 연다. 한 기사를 붙일 때마다 묶음의 다수
 *   주제·사건 키 목록이 바뀌므로 목록을 그때그때 다시 만든다.
 * - 같은 입력이면 항상 같은 결과다(발행 시각, 그다음 id로 정렬).
 *
 * 기사가 하나도 안 붙은 열린 이슈도 결과에 담는다 — 새 기사가 없어도 반응이 쌓이는 동안은 다시 판정해야 한다.
 */
export function clusterIssueArticles(
    openIssues: readonly OpenIssueForClustering[],
    windowArticles: readonly IssueClusterArticle[]
): IssueCluster[] {
    const attachedIds = new Set(
        openIssues.flatMap(issue => issue.articles.map(article => article.id))
    );
    const workings: Working[] = openIssues.map(issue => ({
        id: issue.id,
        issueId: issue.id,
        titleKo: issue.titleKo,
        storedEventKey: issue.eventKey,
        firstSeen: issue.firstSeen,
        articles: [...issue.articles].sort(byPublished),
        newArticles: [],
    }));
    // CONVENTIONS.md#CP-6 예외: 앞 기사의 배정이 다음 기사의 매칭 입력이라 map/reduce로 펴면 단계마다 묶음 배열을 통째로 복사한다(O(N²)).
    for (const article of windowArticles
        .filter(candidate => !attachedIds.has(candidate.id))
        .sort(byPublished)) {
        const matchedId = matchIssueCluster(
            {
                eventKey: article.eventKey,
                titleKo: article.titleKo,
                topic: article.topic,
                publishedAt: article.publishedAt.toISOString(),
            },
            workings.map(toOpenEntry)
        );
        const target = workings.find(working => working.id === matchedId);
        if (target === undefined) {
            workings.push({
                // 새 묶음 id는 내부 식별용이라 배열 길이면 서로 겹치지 않는다(workings는 늘기만 한다).
                id: `new-${workings.length}`,
                issueId: null,
                titleKo: article.titleKo,
                storedEventKey: null,
                firstSeen: article.publishedAt,
                articles: [article],
                newArticles: [article],
            });
        } else {
            target.articles.push(article);
            target.newArticles.push(article);
        }
    }
    return workings.map(({ issueId, articles, newArticles }) => ({
        issueId,
        articles: [...articles].sort(byPublished),
        newArticles,
    }));
}
