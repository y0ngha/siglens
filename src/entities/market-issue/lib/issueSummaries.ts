import type { MarketIssueMarket } from '@/shared/config/marketIssues';
import type { MarketIssueRecord } from '../model';
import { issueModifiedAt } from './issuePublishedAt';
import { isIssueIndexable, isIssuePublic } from './issueVisibility';

/** 띠와 llms.txt가 읽는 이슈의 작은 모양. 반응·검증 기록 같은 큰 필드는 데이터 캐시에 싣지 않는다. */
export interface ActiveIssueSummary {
    slug: string;
    titleKo: string;
    summaryKo: string;
    lastSeen: string;
    /** 색인 대상인가(`isIssueIndexable`). 띠는 상관없이 보이고, llms.txt는 색인 대상만 싣는다. */
    indexable: boolean;
}

/**
 * `/market/issues`와 월별 보관함이 읽는 이슈의 작은 모양. 반응·검증 기록 같은 큰 필드는 데이터 캐시에 싣지 않는다. 목록이
 * 공개 이슈 전체를 담으므로(수백 건) 항목을 가볍게 둔다.
 */
export interface IssueListItem {
    /** 이슈가 속한 시장. 목록은 시장마다 따로 읽어 이 값을 붙이므로 인덱스·보관함·RSS가 시장을 가른다. */
    market: MarketIssueMarket;
    slug: string;
    titleKo: string;
    summaryKo: string;
    /** 보관함이 달을 가르는 기준(첫 기사 시각, ISO). 이슈가 이어져도 바뀌지 않는다. */
    firstSeen: string;
    lastSeen: string;
    /**
     * 페이지가 마지막으로 바뀐 시각(ISO, `issueModifiedAt`): 마지막 기사·브리프 검증·해설 중 가장 늦은 것. 사이트맵 lastmod와
     * 보관함의 달별 변경 시각이 읽는다. `lastSeen`은 "최근 이슈" 창(60일)을 가르는 데만 쓴다.
     */
    modifiedAt: string;
    /**
     * 브리프가 검증돼 독자에게 처음 열린 시각(ISO). RSS 항목의 `pubDate`다 — 이슈는 기사가 이어지는 동안 같은 주소가 갱신되므로
     * 마지막 기사 시각이 아니라 처음 열린 시각이어야 같은 이슈가 피드에 다시 새 글로 뜨지 않는다. 브리프 기록이 없는 옛 행은
     * 첫 기사 시각이다.
     */
    publishedAt: string;
    /** 색인 대상인가(`isIssueIndexable`). 목록에는 보이지만 구조화 데이터·사이트맵에는 색인 대상만 싣는다. */
    indexable: boolean;
}

/** 사이트맵이 읽는 이슈의 작은 모양. */
export interface IssueSitemapItem {
    slug: string;
    lastSeen: string;
    /** 페이지가 마지막으로 바뀐 시각(`issueModifiedAt`). 사이트맵 lastmod다. */
    modifiedAt: string;
}

/**
 * 공개 이슈(`isIssuePublic`: 브리프가 검증됐고 요약이 있다)의 요약. 미검증 이슈는 `null`이다 — 띠·llms.txt가 읽는 작은
 * 모양에는 검증 표식이 없으므로, 거름이 여기서 끝나야 미검증 이슈가 저장소가 잘못 준 행으로도 화면에 오르지 않는다.
 */
export function toActiveSummary(
    issue: MarketIssueRecord
): ActiveIssueSummary | null {
    if (!isIssuePublic(issue) || issue.summaryKo === null) return null;
    return {
        slug: issue.slug,
        titleKo: issue.titleKo,
        summaryKo: issue.summaryKo,
        lastSeen: issue.lastSeen,
        indexable: isIssueIndexable(issue),
    };
}

/**
 * 공개 이슈(`isIssuePublic`)를 목록 항목으로. 미검증 이슈는 `null`이다(`toActiveSummary`와 같은 거름). `market`은 읽은 쪽이 넘긴다
 * (저장된 `market` 열은 문자열이라 좁히지 않고, 시장을 명시해 읽은 호출부의 값을 그대로 쓴다).
 */
export function toListItem(
    issue: MarketIssueRecord,
    market: MarketIssueMarket
): IssueListItem | null {
    if (!isIssuePublic(issue) || issue.summaryKo === null) return null;
    return {
        market,
        slug: issue.slug,
        titleKo: issue.titleKo,
        summaryKo: issue.summaryKo,
        firstSeen: issue.firstSeen,
        lastSeen: issue.lastSeen,
        modifiedAt: issueModifiedAt(issue),
        publishedAt: issue.verification.brief?.lastAttemptAt ?? issue.firstSeen,
        indexable: isIssueIndexable(issue),
    };
}

/** 색인 대상 이슈만 사이트맵 항목으로. 페이지의 robots와 같은 술어(`isIssueIndexable`)다. */
export function toSitemapItems(
    issues: readonly MarketIssueRecord[]
): IssueSitemapItem[] {
    return issues.flatMap(issue =>
        isIssueIndexable(issue)
            ? [
                  {
                      slug: issue.slug,
                      lastSeen: issue.lastSeen,
                      modifiedAt: issueModifiedAt(issue),
                  },
              ]
            : []
    );
}

/**
 * 띠 카드의 한 줄 요약: 요약의 첫 문장. 요약은 줄바꿈으로 나뉜 짧은 문장들이라 첫 줄 안에서 첫 문장을 자른다.
 * 문장 끝을 못 찾으면 첫 줄을 그대로 쓴다.
 */
export function firstSentence(summary: string): string {
    const firstLine =
        summary.split('\n').find(line => line.trim() !== '') ?? '';
    const match = /^.*?[.!?](?=\s|$)/.exec(firstLine.trim());
    return (match?.[0] ?? firstLine).trim();
}
