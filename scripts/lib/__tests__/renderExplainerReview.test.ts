import { describe, expect, it } from 'vitest';
import type { TopicExplainerResult } from '@/app/api/cron/explainer/writeTopicExplainer';
import type { ExplainerTopic } from '@/entities/macro-explainer/model';
import type { TopicBatchOutcome } from '../generateAllExplainers';
import { renderExplainerReview } from '../renderExplainerReview';

const TOPIC: ExplainerTopic = {
    key: 'cpi',
    slug: 'cpi',
    titleKo: '소비자물가지수(CPI)',
    market: 'us',
    aliases: [],
    calendarPattern: /(?!)/,
    related: [],
    sources: [],
};

const GUIDE = {
    title: 'CPI란',
    summary: '물가를 재는 지표예요.',
    bodyMd: '## 무엇인가요\n\n물가 변화를 재요.',
    generation: {
        sources: [
            {
                id: 's1',
                publisher: '미국 노동통계국',
                url: 'https://www.bls.gov/cpi/',
                title: 'CPI',
            },
        ],
    },
} as never;

const published: TopicExplainerResult = {
    status: 'published',
    topic: 'cpi',
    indexable: true,
    draft: {
        guide: GUIDE,
        auditNotes: '근거와 맞아요',
        seoReasons: [],
        similarity: 0.12,
    },
};

const STARTED = new Date('2026-12-11T01:02:03Z');

function out(
    status: TopicBatchOutcome['status'],
    results: TopicExplainerResult[]
): TopicBatchOutcome {
    return { topic: TOPIC, status, attempts: results.length, results };
}

describe('renderExplainerReview', () => {
    it('요약 줄에 상태별 개수를 싣는다', () => {
        const text = renderExplainerReview(
            [out('published', [published]), out('already_stored', [])],
            STARTED
        );

        expect(text).toContain('발행 1, 실패 0, 이미 저장됨 1 (전체 2)');
        expect(text).toContain('2026-12-11T01:02:03.000Z');
    });

    it('발행한 글은 제목·요약·본문·근거·감사 메모·SEO 점검을 싣는다', () => {
        const text = renderExplainerReview(
            [out('published', [published])],
            STARTED
        );

        expect(text).toContain('## 소비자물가지수(CPI) (`cpi`, us)');
        expect(text).toContain('**제목**: CPI란');
        expect(text).toContain('**요약**: 물가를 재는 지표예요.');
        expect(text).toContain('물가 변화를 재요.');
        expect(text).toContain('미국 노동통계국 https://www.bls.gov/cpi/');
        expect(text).toContain('**감사 메모**: 근거와 맞아요');
        expect(text).toContain('**SEO 점검**: 통과 (직전 해설과의 유사도 12%)');
    });

    it('감사에 실패한 마지막 시도는 쓰인 글과 감사 메모를 싣는다', () => {
        const audit: TopicExplainerResult = {
            status: 'audit_failed',
            topic: 'cpi',
            draft: {
                guide: GUIDE,
                auditNotes: '수치가 근거에 없어요',
                seoReasons: [],
                similarity: null,
            },
        };

        const text = renderExplainerReview([out('failed', [audit])], STARTED);

        expect(text).toContain('상태: **failed**, 이번 실행 시도 1회');
        expect(text).toContain('- 시도 1: audit_failed (수치가 근거에 없어요)');
        expect(text).toContain('**감사 메모**: 수치가 근거에 없어요');
        expect(text).toContain('비교할 글 없음');
    });

    it('검증이 거절하면 이유를 줄로 싣는다', () => {
        const rejected: TopicExplainerResult = {
            status: 'rejected',
            topic: 'cpi',
            reasons: ['unsupported/s1: 2% (근거 없음)'],
        };

        const text = renderExplainerReview(
            [out('failed', [rejected])],
            STARTED
        );

        expect(text).toContain('검증이 거절한 이유:');
        expect(text).toContain('- unsupported/s1: 2% (근거 없음)');
    });

    it('시도 결과가 없는 주제(이미 저장됨)는 글을 싣지 않는다', () => {
        const text = renderExplainerReview(
            [out('already_stored', [])],
            STARTED
        );

        expect(text).toContain('상태: **already_stored**, 이번 실행 시도 0회');
        expect(text).not.toContain('**제목**');
    });
});

describe('renderExplainerReview DB 누적 시도', () => {
    it('DB에 기록된 누적 시도 횟수를 상태 줄에 싣는다', () => {
        const text = renderExplainerReview(
            [out('failed', [])],
            new Date('2026-12-11T00:00:00Z'),
            new Map([['cpi', 4]])
        );

        expect(text).toContain('이번 실행 시도 0회, DB 누적 시도 4회');
    });
});
