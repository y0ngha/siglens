import { describe, expect, it, vi } from 'vitest';
import type {
    TopicExplainerOptions,
    TopicExplainerResult,
} from '@/app/api/cron/explainer/writeTopicExplainer';
import type { ExplainerTopic } from '@/entities/macro-explainer/model';
import {
    describeResult,
    generateAllExplainers as generateAllRun,
    planBatch,
    type BatchDeps,
} from '../generateAllExplainers';

function topic(key: string): ExplainerTopic {
    return {
        key,
        slug: key,
        titleKo: `${key} 제목`,
        market: 'us',
        aliases: [`${key} 별칭`],
        calendarPattern: /(?!)/,
        related: [],
        sources: ['https://www.bls.gov/cpi/'],
    };
}

const PUBLISHED = (key: string): TopicExplainerResult => ({
    status: 'published',
    topic: key,
    indexable: true,
    draft: {
        guide: {} as never,
        auditNotes: '',
        seoReasons: [],
        similarity: null,
    },
});

const FAILED_AUDIT = (key: string): TopicExplainerResult => ({
    status: 'audit_failed',
    topic: key,
    draft: {
        guide: {} as never,
        auditNotes: '근거에 없는 수치',
        seoReasons: [],
        similarity: null,
    },
});

function harness(
    results: Record<string, TopicExplainerResult[]>,
    stored: { slugs?: string[]; names?: string[] } = {}
) {
    const queues = new Map(
        Object.entries(results).map(([key, list]) => [key, [...list]])
    );
    const write = vi.fn(
        async (t: ExplainerTopic, _o: TopicExplainerOptions) => {
            const next = queues.get(t.key)?.shift();
            if (next === undefined) throw new Error(`no result for ${t.key}`);
            return next;
        }
    );
    const deps: BatchDeps = {
        loadExistingNames: async () => ({
            slugs: new Set(stored.slugs ?? []),
            names: new Set(stored.names ?? []),
        }),
        write,
        now: () => new Date('2026-12-11T00:00:00Z'),
        attemptSignal: () => new AbortController().signal,
        log: vi.fn(),
    };
    return { deps, write };
}

const generateAllExplainers = async (
    ...args: Parameters<typeof generateAllRun>
) => (await generateAllRun(...args)).outcomes;

describe('generateAllExplainers 중단·계획', () => {
    const fails = (key: string): TopicExplainerResult[] => [
        { status: 'no_sources', topic: key, failures: ['http'] },
        { status: 'no_sources', topic: key, failures: ['http'] },
        { status: 'no_sources', topic: key, failures: ['http'] },
    ];

    it('주제가 3개 연달아 끝내 실패하면 남은 주제를 시도하지 않고 멈춘다', async () => {
        const { deps, write } = harness({
            a: fails('a'),
            b: fails('b'),
            c: fails('c'),
            d: [PUBLISHED('d')],
        });

        const run = await generateAllRun(
            [topic('a'), topic('b'), topic('c'), topic('d')],
            deps
        );

        expect(run).toMatchObject({ aborted: true, notRun: ['d'] });
        expect(run.outcomes.map(o => o.topic.key)).toEqual(['a', 'b', 'c']);
        expect(write).toHaveBeenCalledTimes(9);
    });

    it('중간에 발행하면 연속 실패 세기가 처음부터다', async () => {
        const { deps } = harness({
            a: fails('a'),
            b: fails('b'),
            c: [PUBLISHED('c')],
            d: fails('d'),
            e: fails('e'),
            f: [PUBLISHED('f')],
        });

        const run = await generateAllRun(
            ['a', 'b', 'c', 'd', 'e', 'f'].map(topic),
            deps
        );

        expect(run.aborted).toBe(false);
        expect(run.outcomes).toHaveLength(6);
    });

    it('planBatch는 모델 없이 쓸 주제와 건너뛸 주제를 나눈다', async () => {
        const plan = await planBatch(
            [topic('a'), topic('b'), topic('c')],
            async () => ({ slugs: new Set(['a']), names: new Set<string>() }),
            new Set(['a', 'b'])
        );

        expect(plan.map(line => [line.topic.key, line.action])).toEqual([
            ['a', 'skip_stored'],
            ['b', 'write'],
        ]);
    });
});

describe('generateAllExplainers', () => {
    it('저장되지 않은 주제마다 한 번씩 만들고 발행하면 시도를 멈춘다', async () => {
        const { deps, write } = harness({
            a: [PUBLISHED('a')],
            b: [PUBLISHED('b')],
        });

        const out = await generateAllExplainers([topic('a'), topic('b')], deps);

        expect(out.map(o => [o.topic.key, o.status, o.attempts])).toEqual([
            ['a', 'published', 1],
            ['b', 'published', 1],
        ]);
        expect(write).toHaveBeenCalledTimes(2);
    });

    it('이미 저장된 주제(slug 또는 제목)는 모델을 부르지 않고 건너뛴다', async () => {
        const { deps, write } = harness(
            { c: [PUBLISHED('c')] },
            { slugs: ['a'], names: ['b제목'] }
        );

        const out = await generateAllExplainers(
            [topic('a'), topic('b'), topic('c')],
            deps
        );

        expect(out.map(o => [o.topic.key, o.status, o.attempts])).toEqual([
            ['a', 'already_stored', 0],
            ['b', 'already_stored', 0],
            ['c', 'published', 1],
        ]);
        expect(write).toHaveBeenCalledTimes(1);
    });

    it('실패하면 같은 주제를 다시 시도하고, 성공한 시도에서 멈춘다', async () => {
        const { deps, write } = harness({
            a: [FAILED_AUDIT('a'), PUBLISHED('a')],
        });

        const [outcome] = await generateAllExplainers([topic('a')], deps);

        expect(outcome).toMatchObject({ status: 'published', attempts: 2 });
        expect(outcome?.results.map(r => r.status)).toEqual([
            'audit_failed',
            'published',
        ]);
        expect(write).toHaveBeenCalledTimes(2);
    });

    it('세 번 모두 실패하면 포기하고 다음 주제로 간다', async () => {
        const { deps, write } = harness({
            a: [FAILED_AUDIT('a'), FAILED_AUDIT('a'), FAILED_AUDIT('a')],
            b: [PUBLISHED('b')],
        });

        const out = await generateAllExplainers([topic('a'), topic('b')], deps);

        expect(out.map(o => [o.topic.key, o.status, o.attempts])).toEqual([
            ['a', 'failed', 3],
            ['b', 'published', 1],
        ]);
        expect(write).toHaveBeenCalledTimes(4);
    });

    it('다른 곳이 먼저 저장했다(exists)면 다시 쓰지 않고 이미 저장됨으로 센다', async () => {
        const { deps, write } = harness({
            a: [{ status: 'exists', topic: 'a' }],
        });

        const [outcome] = await generateAllExplainers([topic('a')], deps);

        expect(outcome).toMatchObject({
            status: 'already_stored',
            attempts: 1,
        });
        expect(write).toHaveBeenCalledTimes(1);
    });

    it('only가 있으면 그 키의 주제만 본다', async () => {
        const { deps, write } = harness({ b: [PUBLISHED('b')] });

        const out = await generateAllExplainers(
            [topic('a'), topic('b')],
            deps,
            new Set(['b'])
        );

        expect(out.map(o => o.topic.key)).toEqual(['b']);
        expect(write).toHaveBeenCalledTimes(1);
    });

    it('시도마다 지금 시각과 새 신호를 넘긴다', async () => {
        const signals: AbortSignal[] = [];
        const { deps, write } = harness({
            a: [FAILED_AUDIT('a'), PUBLISHED('a')],
        });
        const withSignals: BatchDeps = {
            ...deps,
            attemptSignal: () => {
                const signal = new AbortController().signal;
                signals.push(signal);
                return signal;
            },
        };

        await generateAllExplainers([topic('a')], withSignals);

        expect(signals).toHaveLength(2);
        expect(write.mock.calls.map(call => call[1])).toEqual([
            { now: new Date('2026-12-11T00:00:00Z'), signal: signals[0] },
            { now: new Date('2026-12-11T00:00:00Z'), signal: signals[1] },
        ]);
    });
});

describe('describeResult', () => {
    it.each([
        [PUBLISHED('a'), 'published'],
        [
            {
                status: 'published',
                topic: 'a',
                indexable: false,
                draft: {
                    guide: {},
                    auditNotes: '',
                    seoReasons: ['description_length'],
                    similarity: null,
                },
            } as never,
            'published (noindex: description_length)',
        ],
        [
            { status: 'no_sources', topic: 'a', failures: ['http', 'timeout'] },
            'no_sources (http,timeout)',
        ],
        [
            { status: 'rejected', topic: 'a', reasons: ['x', 'y', 'z'] },
            'rejected (x | y)',
        ],
        [FAILED_AUDIT('a'), 'audit_failed (근거에 없는 수치)'],
        [{ status: 'exists', topic: 'a' }, 'exists'],
        [{ status: 'error', topic: 'a', message: 'boom' }, 'error (boom)'],
    ] as const)('%j', (result, expected) => {
        expect(describeResult(result as TopicExplainerResult)).toBe(expected);
    });
});
