/**
 * 일괄 생성 결과의 검토 파일(마크다운, 운영자가 글을 읽어 보는 용도). 주제마다 상태·시도 기록을 싣고, 저장된 글은 제목·요약·
 * 본문·근거·감사 메모·SEO 점검 결과를, 끝내 못 낸 주제는 실패 이유와 마지막으로 쓰인 글(있다면)을 싣는다.
 */
import type { TopicExplainerResult } from '@/app/api/cron/explainer/writeTopicExplainer';
import type { TopicBatchOutcome } from './generateAllExplainers';
import { describeResult } from './generateAllExplainers';

type DraftInfo = Extract<TopicExplainerResult, { draft: unknown }>['draft'];

function draftSection(draft: DraftInfo): string[] {
    const { guide } = draft;
    return [
        `**제목**: ${guide.title}`,
        '',
        `**요약**: ${guide.summary}`,
        '',
        `**SEO 점검**: ${draft.seoReasons.length === 0 ? '통과' : draft.seoReasons.join(', ')} (직전 해설과의 유사도 ${draft.similarity === null ? '비교할 글 없음' : `${Math.round(draft.similarity * 100)}%`})`,
        '',
        `**감사 메모**: ${draft.auditNotes === '' ? '(없음)' : draft.auditNotes}`,
        '',
        `**근거**: ${guide.generation.sources.map(source => `${source.publisher} ${source.url}`).join(' / ')}`,
        '',
        '**본문**',
        '',
        guide.bodyMd,
    ];
}

export function renderExplainerReview(
    outcomes: readonly TopicBatchOutcome[],
    startedAt: Date,
    /** DB의 주제별 누적 시도 횟수(`explainer_attempts`). 이전 실행의 시도까지 센다. */
    dbAttempts: ReadonlyMap<string, number> = new Map()
): string {
    const count = (status: TopicBatchOutcome['status']) =>
        outcomes.filter(outcome => outcome.status === status).length;
    const lines: string[] = [
        `# 용어 해설 일괄 생성 검토 (${startedAt.toISOString()})`,
        '',
        `발행 ${count('published')}, 실패 ${count('failed')}, 이미 저장됨 ${count('already_stored')} (전체 ${outcomes.length})`,
        '',
    ];
    for (const outcome of outcomes) {
        lines.push(
            `## ${outcome.topic.titleKo} (\`${outcome.topic.key}\`, ${outcome.topic.market})`,
            '',
            `상태: **${outcome.status}**, 이번 실행 시도 ${outcome.attempts}회${dbAttempts.has(outcome.topic.key) ? `, DB 누적 시도 ${dbAttempts.get(outcome.topic.key)}회` : ''}`,
            ''
        );
        outcome.results.forEach((result, index) => {
            lines.push(`- 시도 ${index + 1}: ${describeResult(result)}`);
        });
        if (outcome.results.length > 0) lines.push('');
        const last = outcome.results.at(-1);
        if (last !== undefined && 'draft' in last)
            lines.push(...draftSection(last.draft), '');
        else if (last?.status === 'rejected')
            lines.push(
                '검증이 거절한 이유:',
                ...last.reasons.map(reason => `- ${reason}`),
                ''
            );
    }
    return lines.join('\n');
}
