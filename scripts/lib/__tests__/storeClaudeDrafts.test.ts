import { describe, expect, it, vi } from 'vitest';
import type {
    ExplainerArticle,
    TopicExplainerResult,
} from '@/app/api/cron/explainer/writeTopicExplainer';
import type { ExplainerTopic } from '@/entities/macro-explainer/model';
import type { DumpedInput } from '../claudeBatch';
import { storeClaudeDrafts, type StoreDraftsDeps } from '../storeClaudeDrafts';
import { GOOD_DRAFT, INPUT } from './claudeBatchFixtures';

function topic(key: string, aliases: string[] = []): ExplainerTopic {
    return {
        key,
        slug: key,
        titleKo: `${key} 제목`,
        market: 'us',
        aliases,
        calendarPattern: /(?!)/,
        related: [],
        sources: [],
    };
}

const DUMPED: DumpedInput = { key: 'x', input: INPUT, truncatedSourceIds: [] };
const GOOD = JSON.stringify(GOOD_DRAFT);
const BAD_NUMBER = JSON.stringify({
    ...GOOD_DRAFT,
    sections: [
        {
            ...GOOD_DRAFT.sections[0],
            body: '전년 대비 3.7퍼센트 올랐다고 밝혔어요.',
        },
        GOOD_DRAFT.sections[1],
    ],
});

function published(key: string, indexable = true): TopicExplainerResult {
    return {
        status: 'published',
        topic: key,
        indexable,
        draft: {
            guide: {} as never,
            auditNotes: '',
            seoReasons: indexable ? [] : ['description_length'],
            similarity: null,
        },
    };
}

function harness(
    drafts: Record<string, string>,
    overrides: Partial<StoreDraftsDeps> = {},
    stored: { slugs?: string[] } = {}
) {
    const store = vi.fn(
        async (t: ExplainerTopic, _a: ExplainerArticle, _n: Date) =>
            published(t.key)
    );
    const deps: StoreDraftsDeps = {
        readDraft: key => drafts[key] ?? null,
        readInput: () => DUMPED,
        loadExistingNames: async () => ({
            slugs: new Set(stored.slugs ?? []),
            names: new Set(),
        }),
        store,
        now: () => new Date('2026-12-11T00:00:00Z'),
        ...overrides,
    };
    return { deps, store };
}

describe('storeClaudeDrafts', () => {
    it('점검을 통과한 초안은 Claude 기록과 함께 저장 경로로 넘긴다', async () => {
        const { deps, store } = harness({ cpi: GOOD });
        const result = await storeClaudeDrafts([topic('cpi')], deps, {
            dryRun: false,
        });
        expect(result.lines).toMatchObject([
            { status: 'stored', detail: 'indexable' },
        ]);
        expect(result.outcomes).toHaveLength(1);
        expect(result.outcomes[0]).toMatchObject({
            status: 'published',
            attempts: 1,
        });
        expect(store).toHaveBeenCalledTimes(1);
        const [passedTopic, article, now] = store.mock.calls.find(
            call => call[0].key === 'cpi'
        ) ?? [undefined, undefined, undefined];
        expect(passedTopic?.key).toBe('cpi');
        expect(now).toEqual(new Date('2026-12-11T00:00:00Z'));
        expect(article).toMatchObject({
            verified: true,
            record: {
                model: 'claude',
                promptVersions: {
                    write: 'claude-batch-2026-12-11',
                    verify: 'claude-batch-2026-12-11',
                },
                audit: { model: 'claude', ok: true },
            },
        });
    });

    it('막는 이슈가 있는 초안은 저장하지 않는다', async () => {
        const { deps, store } = harness({ cpi: BAD_NUMBER });
        const result = await storeClaudeDrafts([topic('cpi')], deps, {
            dryRun: false,
        });
        expect(result.lines[0]?.status).toBe('blocked');
        expect(result.lines[0]?.detail).toContain('ungrounded_number');
        expect(store).not.toHaveBeenCalled();
        expect(result.outcomes).toEqual([]);
    });

    it('초안·덤프가 없거나 깨졌거나 이미 저장된 주제는 저장하지 않는다', async () => {
        const { deps, store } = harness(
            { a: 'garbage', b: GOOD, c: GOOD, d: GOOD },
            {
                readInput: key => (key === 'b' ? null : DUMPED),
            },
            { slugs: ['d'] }
        );
        const result = await storeClaudeDrafts(
            [topic('a'), topic('b'), topic('c-missing'), topic('d')],
            deps,
            { dryRun: false }
        );
        expect(result.lines.map(line => line.status)).toEqual([
            'bad_draft',
            'no_input',
            'no_draft',
            'already_stored',
        ]);
        expect(store).not.toHaveBeenCalled();
    });

    it('--dry-run은 점검만 하고 저장하지 않는다', async () => {
        const { deps, store } = harness({ cpi: GOOD });
        const result = await storeClaudeDrafts([topic('cpi')], deps, {
            dryRun: true,
        });
        expect(result.lines[0]?.status).toBe('would_store');
        expect(store).not.toHaveBeenCalled();
        expect(result.outcomes).toEqual([]);
    });

    it('noindex로 저장되면 사유를 싣는다', async () => {
        const { deps } = harness(
            { cpi: GOOD },
            { store: async t => published(t.key, false) }
        );
        const result = await storeClaudeDrafts([topic('cpi')], deps, {
            dryRun: false,
        });
        expect(result.lines[0]).toMatchObject({
            status: 'stored',
            detail: 'noindex: description_length',
        });
    });

    it('저장이 던지거나 이미 있으면 결과 줄로 남기고 계속한다', async () => {
        const { deps } = harness(
            { a: GOOD, b: GOOD, c: GOOD },
            {
                store: async t => {
                    if (t.key === 'a') throw new Error('db down');
                    if (t.key === 'b') return { status: 'exists', topic: 'b' };
                    return published(t.key);
                },
            }
        );
        const result = await storeClaudeDrafts(
            [topic('a'), topic('b'), topic('c')],
            deps,
            { dryRun: false }
        );
        expect(result.lines.map(line => [line.status, line.detail])).toEqual([
            ['not_stored', 'db down'],
            ['already_stored', ''],
            ['stored', 'indexable'],
        ]);
        expect(result.outcomes.map(outcome => outcome.topic.key)).toEqual([
            'c',
        ]);
    });
});
