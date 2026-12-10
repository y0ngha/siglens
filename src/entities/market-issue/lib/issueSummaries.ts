import type { MarketIssueRecord } from '../model';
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

/** 사이트맵이 읽는 이슈의 작은 모양. */
export interface IssueSitemapItem {
    slug: string;
    lastSeen: string;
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

/** 색인 대상 이슈만 사이트맵 항목으로. 페이지의 robots와 같은 술어(`isIssueIndexable`)다. */
export function toSitemapItems(
    issues: readonly MarketIssueRecord[]
): IssueSitemapItem[] {
    return issues.flatMap(issue =>
        isIssueIndexable(issue)
            ? [{ slug: issue.slug, lastSeen: issue.lastSeen }]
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
