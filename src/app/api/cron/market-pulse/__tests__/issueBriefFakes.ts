import type { RunMarketIssueBriefResult } from '@y0ngha/siglens-core';
import type { IssueLabelTranslator } from '@/entities/market-issue/lib/issueReactionLabels';
import { catalogTranslator } from '@/shared/test-utils/catalogTranslator';
import type { IssuesDeps } from '../types';

/** 브리프 단계를 쓰지 않는 테스트용: 읽기는 비어 있고 쓰기는 호출되면 안 되는 자리다. */
export function idleBriefRepo(): Pick<
    IssuesDeps['repo'],
    | 'listNeedingBrief'
    | 'listIssueArticles'
    | 'saveBrief'
    | 'saveBriefAttempt'
    | 'listPublicSince'
> {
    return {
        listNeedingBrief: vi.fn(async () => []),
        listIssueArticles: vi.fn(async () => []),
        saveBrief: vi.fn(async () => true),
        saveBriefAttempt: vi.fn(async () => true),
        listPublicSince: vi.fn(async () => []),
    };
}

export const PUBLISHED_BRIEF: RunMarketIssueBriefResult = {
    status: 'published',
    brief: {
        title: '미국 도매물가 급등',
        summary:
            '10월 도매물가가 시장 예상보다 크게 올랐어요.\n발표 뒤 지수 선물은 하락했어요.',
        sourceIds: ['news-1'],
    },
    verification: {
        attempts: [
            {
                brief: {
                    title: '미국 도매물가 급등',
                    summary: '10월 도매물가가 시장 예상보다 크게 올랐어요.',
                    sourceIds: ['news-1'],
                },
                check: { ok: true, issues: [] },
                review: { verdict: 'pass', issues: [] },
            },
        ],
    },
    model: 'deepseek-v4.1-pro',
    promptVersions: { write: '2026-12-10.1', review: '2026-12-10.1' },
};

export function idleBriefDeps(): IssuesDeps['brief'] {
    return {
        // 실제 카탈로그를 읽는다: 키 오타나 문구 변경이 브리프 입력 테스트에서 바로 드러난다.
        loadLabels: vi.fn(
            async () =>
                catalogTranslator(
                    'entities.market-issue.labels'
                ) as IssueLabelTranslator
        ),
        run: vi.fn(async () => PUBLISHED_BRIEF),
        revalidateIssue: vi.fn(),
        revalidateList: vi.fn(),
        enqueueIndexNow: vi.fn(
            async (entries: readonly unknown[]) => entries.length
        ),
    };
}
