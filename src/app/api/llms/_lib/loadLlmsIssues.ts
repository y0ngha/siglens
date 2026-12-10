import 'server-only';
import type { LlmsIssueEntry } from '@/app/api/llms/_lib/model';
import { loadActiveIssueSummaries } from '@/entities/market-issue/api/marketIssueStaticCache';
import { firstSentence } from '@/entities/market-issue/lib/issueSummaries';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';

/**
 * llms.txt에 싣는 활성 이슈. **색인 대상만** 싣는다(noindex인 페이지를 안내 파일이 권하면 색인 지시와 어긋난다). 못 읽어도
 * 던지지 않고 `[]`다 — 안내 파일 전체가 500이 되는 것보다 이슈 구역 하나가 빠지는 쪽이 낫다.
 */
export async function loadLlmsIssues(): Promise<LlmsIssueEntry[]> {
    try {
        const issues = await loadActiveIssueSummaries();
        return issues
            .filter(issue => issue.indexable)
            .map(issue => ({
                slug: issue.slug,
                title: issue.titleKo,
                note: firstSentence(issue.summaryKo),
            }));
    } catch (error) {
        console.error(
            '[llms] active issues failed:',
            redactDbErrorForLog(error)
        );
        return [];
    }
}
