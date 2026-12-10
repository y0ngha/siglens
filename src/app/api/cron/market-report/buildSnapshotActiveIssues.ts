import type { SnapshotActiveIssue } from '@/entities/market-article/model';
import { firstSentence } from '@/entities/market-issue/lib/issueSummaries';
import { isIssuePublic } from '@/entities/market-issue/lib/issueVisibility';
import {
    MARKET_ISSUE_ACTIVE_LIMIT,
    type MarketIssueRecord,
} from '@/entities/market-issue/model';

/**
 * 글에 박제할 활성 이슈. 공개 이슈(`isIssuePublic`: 브리프가 검증됐고 요약이 있다)만 싣고, 저장소가 잘못 준 미검증 행이
 * 섞여 와도 여기서 한 번 더 거른다. 요약은 첫 문장 한 줄이다. 순서는 읽은 그대로(마지막 기사가 최근인 순)이고 상한은
 * 띠와 같다. 하나도 없으면 빈 배열이고 호출부가 필드를 생략한다.
 */
export function buildSnapshotActiveIssues(
    issues: readonly MarketIssueRecord[]
): SnapshotActiveIssue[] {
    return issues
        .flatMap((issue): SnapshotActiveIssue[] => {
            if (!isIssuePublic(issue) || issue.summaryKo === null) return [];
            const summary = firstSentence(issue.summaryKo);
            if (summary === '') return [];
            return [
                {
                    slug: issue.slug,
                    title: issue.titleKo,
                    summary,
                    topic: issue.topic,
                    firstSeenAt: issue.firstSeen,
                },
            ];
        })
        .slice(0, MARKET_ISSUE_ACTIVE_LIMIT);
}
