import {
    type MacroExplainerDraft,
    type RunMacroExplainerResult,
} from '@y0ngha/siglens-core';
import type { ExplainerTopic } from '@/entities/macro-explainer/model';
import { defined } from '@/shared/test-utils/defined';
import {
    storeExplainerArticle,
    writeTopicExplainer,
    type ExplainerArticle,
    type ExplainerDeps,
    type TopicExplainerOptions,
} from '../writeTopicExplainer';

const NOW = new Date('2026-12-14T04:30:00Z');

const TOPIC: ExplainerTopic = {
    key: 'cpi',
    slug: 'cpi',
    titleKo: '소비자물가지수(CPI)',
    market: 'us',
    aliases: ['CPI'],
    calendarPattern: /cpi/i,
    related: ['pce'],
    sources: ['https://www.bls.gov/cpi/', 'https://www.bls.gov/cpi/faq.htm'],
};

const DRAFT: MacroExplainerDraft = {
    titleKo: '소비자물가지수(CPI)란',
    summaryKo:
        'CPI는 소비자가 사는 상품과 서비스 가격의 평균 변화를 재는 지표예요. 매달 발표돼요.',
    sections: [
        { heading: '무엇인가요', body: '물가 변화를 재요.', sourceIds: ['s1'] },
    ],
    sourcesUsed: ['s1'],
};

function result(
    overrides: Partial<RunMacroExplainerResult> = {}
): RunMacroExplainerResult {
    return {
        status: 'verified',
        draft: DRAFT,
        reasons: [],
        softIssues: [],
        verification: { draft: DRAFT, check: null, sentences: [] },
        audit: { ok: true, notes: '' },
        truncatedSourceIds: [],
        model: 'deepseek-v4.1-pro',
        promptVersions: { write: 'w1', verify: 'v1' },
        ...overrides,
    };
}

function document(url: string) {
    return {
        ok: true as const,
        document: {
            url,
            publisher: '미국 노동통계국',
            title: `문서 ${url}`,
            text: `${url} 본문`,
        },
    };
}

interface Harness {
    deps: ExplainerDeps;
    repository: {
        loadExistingNames: ReturnType<typeof vi.fn>;
        loadAttempts: ReturnType<typeof vi.fn>;
        recordAttempt: ReturnType<typeof vi.fn>;
        listRecentGeneratedBodies: ReturnType<typeof vi.fn>;
        insertGenerated: ReturnType<typeof vi.fn>;
    };
    fetchSource: ReturnType<typeof vi.fn>;
    run: ReturnType<typeof vi.fn>;
    createAudit: ReturnType<typeof vi.fn>;
    revalidate: ReturnType<typeof vi.fn>;
    enqueueIndexNow: ReturnType<typeof vi.fn>;
}

function harness(): Harness {
    const repository = {
        loadExistingNames: vi.fn().mockResolvedValue({
            slugs: new Set<string>(),
            names: new Set<string>(),
        }),
        loadAttempts: vi.fn().mockResolvedValue(new Map<string, number>()),
        recordAttempt: vi.fn().mockResolvedValue(undefined),
        listRecentGeneratedBodies: vi.fn().mockResolvedValue([]),
        insertGenerated: vi.fn().mockResolvedValue(true),
    };
    const fetchSource = vi.fn(async (url: string) => document(url));
    const run = vi.fn().mockResolvedValue(result());
    const createAudit = vi.fn().mockReturnValue(vi.fn());
    const revalidate = vi.fn();
    const enqueueIndexNow = vi.fn().mockResolvedValue(1);
    const deps: ExplainerDeps = {
        repository,
        fetchSource,
        runExplainer: run,
        createAudit,
        auditModel: 'deepseek-v4.1-flash',
        revalidate,
        enqueueIndexNow,
    };
    return {
        deps,
        repository,
        fetchSource,
        run,
        createAudit,
        revalidate,
        enqueueIndexNow,
    };
}

function options(): TopicExplainerOptions {
    return { now: NOW, signal: new AbortController().signal };
}

describe('writeTopicExplainer', () => {
    describe('근거 문서', () => {
        it('주제의 모든 근거 주소를 받아 s1, s2 id로 코어에 넘긴다', async () => {
            const h = harness();

            await writeTopicExplainer(h.deps, TOPIC, options());

            expect(h.fetchSource.mock.calls.map(call => call[0])).toEqual(
                TOPIC.sources
            );
            const [input] = defined(h.run.mock.lastCall) as [
                {
                    kind: string;
                    topic: unknown;
                    sources: { id: string; url: string; publisher: string }[];
                },
            ];
            expect(input.kind).toBe('term');
            expect(input.topic).toEqual({
                titleKo: TOPIC.titleKo,
                slug: 'cpi',
            });
            expect(
                input.sources.map(source => [source.id, source.url])
            ).toEqual([
                ['s1', 'https://www.bls.gov/cpi/'],
                ['s2', 'https://www.bls.gov/cpi/faq.htm'],
            ]);
        });

        it('일부 주소가 실패하면 받은 문서만 넘기고 id는 원래 자리를 지킨다', async () => {
            const h = harness();
            h.fetchSource.mockImplementation(async (url: string) =>
                url.endsWith('faq.htm')
                    ? document(url)
                    : { ok: false, reason: 'http' }
            );

            await writeTopicExplainer(h.deps, TOPIC, options());

            const [input] = defined(h.run.mock.lastCall) as [
                { sources: { id: string }[] },
            ];
            expect(input.sources.map(source => source.id)).toEqual(['s2']);
        });

        it('하나도 못 받으면 모델을 부르지 않고 no_sources 시도만 센다', async () => {
            const h = harness();
            h.fetchSource.mockResolvedValue({ ok: false, reason: 'timeout' });

            const out = await writeTopicExplainer(h.deps, TOPIC, options());

            expect(out).toEqual({
                status: 'no_sources',
                topic: 'cpi',
                failures: ['timeout', 'timeout'],
            });
            expect(h.run).not.toHaveBeenCalled();
            expect(h.repository.insertGenerated).not.toHaveBeenCalled();
            expect(h.repository.recordAttempt).toHaveBeenCalledWith(
                'cpi',
                'no_sources',
                [
                    '근거 문서를 받지 못했어요: timeout',
                    '근거 문서를 받지 못했어요: timeout',
                ],
                NOW
            );
        });

        it('코어에는 호출자의 신호와 받은 근거로 만든 감사 훅을 넘긴다', async () => {
            const h = harness();
            const audit = vi.fn();
            h.createAudit.mockReturnValue(audit);
            const opts = options();

            await writeTopicExplainer(h.deps, TOPIC, opts);

            const [, coreOptions] = defined(h.run.mock.lastCall) as [
                unknown,
                { signal: AbortSignal; audit: unknown },
            ];
            expect(coreOptions.signal).toBe(opts.signal);
            expect(coreOptions.audit).toBe(audit);
            expect(h.createAudit).toHaveBeenCalledTimes(1);
        });
    });

    describe('검증을 통과한 글', () => {
        it('감사 통과 시각을 지금으로 저장하고 캐시를 비운다', async () => {
            const h = harness();

            const out = await writeTopicExplainer(h.deps, TOPIC, options());

            expect(out).toMatchObject({
                status: 'published',
                topic: 'cpi',
                indexable: true,
            });
            expect(h.repository.insertGenerated).toHaveBeenCalledTimes(1);
            const saved = h.repository.insertGenerated.mock.lastCall?.[0];
            expect(saved.auditPassedAt).toEqual(NOW);
            expect(saved.now).toEqual(NOW);
            expect(saved.guide).toMatchObject({
                slug: 'cpi',
                title: '소비자물가지수(CPI)란',
                bodyMd: expect.stringContaining('## 출처'),
            });
            expect(h.repository.recordAttempt).toHaveBeenCalledWith(
                'cpi',
                'verified',
                [],
                NOW
            );
            expect(h.revalidate).toHaveBeenCalledTimes(1);
        });

        it('검토용으로 글 값과 감사 메모를 결과에 싣는다', async () => {
            const h = harness();
            h.run.mockResolvedValue(
                result({ audit: { ok: true, notes: '근거와 맞아요' } })
            );

            const out = await writeTopicExplainer(h.deps, TOPIC, options());

            expect(out).toMatchObject({
                draft: {
                    auditNotes: '근거와 맞아요',
                    seoReasons: [],
                    guide: { slug: 'cpi' },
                },
            });
        });

        it('색인 대상인 새 해설 주소를 IndexNow 대기열에 넣는다(가이드 항목 주기 + 여유)', async () => {
            const h = harness();

            await writeTopicExplainer(h.deps, TOPIC, options());

            expect(h.enqueueIndexNow).toHaveBeenCalledWith(
                [
                    {
                        url: 'https://siglens.io/guide/macro/cpi',
                        notBeforeMs:
                            NOW.getTime() + 24 * 3_600_000 + 15 * 60_000,
                    },
                ],
                NOW
            );
        });

        it('대기열 적재가 던져도 발행은 성공이다', async () => {
            const h = harness();
            h.enqueueIndexNow.mockRejectedValue(new Error('redis down'));
            const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

            const out = await writeTopicExplainer(h.deps, TOPIC, options());

            expect(out).toMatchObject({ status: 'published', indexable: true });
            expect(spy).toHaveBeenCalledWith(
                '[explainer] indexnow enqueue failed:',
                expect.anything()
            );
            spy.mockRestore();
        });

        it('감사가 돌지 않았으면 검증 기록의 audit은 null이다', async () => {
            const h = harness();
            h.run.mockResolvedValue(result({ audit: null }));

            await writeTopicExplainer(h.deps, TOPIC, options());

            const { generation } =
                h.repository.insertGenerated.mock.lastCall?.[0].guide;
            expect(generation.audit).toBeNull();
        });

        it('검증 기록에 모델·프롬프트 버전·근거·감사 결과(감사 모델 포함)를 남긴다', async () => {
            const h = harness();

            await writeTopicExplainer(h.deps, TOPIC, options());

            const { generation } =
                h.repository.insertGenerated.mock.lastCall?.[0].guide;
            expect(generation).toMatchObject({
                model: 'deepseek-v4.1-pro',
                promptVersions: { write: 'w1', verify: 'v1' },
                audit: { model: 'deepseek-v4.1-flash', ok: true },
            });
            expect(generation.sources.map((s: { id: string }) => s.id)).toEqual(
                ['s1', 's2']
            );
        });

        it('같은 slug가 이미 있으면 exists이고 시도·캐시는 건드리지 않는다', async () => {
            const h = harness();
            h.repository.insertGenerated.mockResolvedValue(false);

            const out = await writeTopicExplainer(h.deps, TOPIC, options());

            expect(out).toEqual({ status: 'exists', topic: 'cpi' });
            expect(h.revalidate).not.toHaveBeenCalled();
            expect(h.repository.recordAttempt).not.toHaveBeenCalled();
        });
    });

    describe('SEO 자가 점검', () => {
        it('설명이 너무 짧으면 공개는 하되 색인하지 않고 IndexNow에도 넣지 않는다', async () => {
            const h = harness();
            h.run.mockResolvedValue(
                result({ draft: { ...DRAFT, summaryKo: '물가 지표예요.' } })
            );

            const out = await writeTopicExplainer(h.deps, TOPIC, options());

            const saved = h.repository.insertGenerated.mock.lastCall?.[0];
            expect({
                status: out.status,
                indexable: out.status === 'published' && out.indexable,
                auditPassedAt: saved.auditPassedAt,
                seo: saved.guide.generation.seo,
                revalidated: h.revalidate.mock.calls.length,
                indexNow: h.enqueueIndexNow.mock.calls.length,
            }).toEqual({
                status: 'published',
                indexable: false,
                auditPassedAt: NOW,
                seo: { reasons: ['description_length'], similarity: null },
                revalidated: 1,
                indexNow: 0,
            });
        });

        it('직전 해설 본문을 읽지 못해도 비교 없이 발행한다', async () => {
            const h = harness();
            h.repository.listRecentGeneratedBodies.mockRejectedValue(
                new Error('db')
            );
            const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

            const out = await writeTopicExplainer(h.deps, TOPIC, options());

            expect(out).toMatchObject({ status: 'published', indexable: true });
            spy.mockRestore();
        });
    });

    describe('감사 실패', () => {
        it('저장하지 않고 audit_failed 시도만 센다(다음 시도가 같은 slug로 다시 쓸 수 있다)', async () => {
            const h = harness();
            h.run.mockResolvedValue(
                result({
                    status: 'audit_failed',
                    audit: { ok: false, notes: '2문단 수치가 근거에 없어요' },
                })
            );

            const out = await writeTopicExplainer(h.deps, TOPIC, options());

            expect(out).toMatchObject({
                status: 'audit_failed',
                topic: 'cpi',
                draft: { auditNotes: '2문단 수치가 근거에 없어요' },
            });
            expect(h.repository.insertGenerated).not.toHaveBeenCalled();
            expect(h.revalidate).not.toHaveBeenCalled();
            expect(h.enqueueIndexNow).not.toHaveBeenCalled();
            expect(h.repository.recordAttempt).toHaveBeenCalledWith(
                'cpi',
                'audit_failed',
                ['2문단 수치가 근거에 없어요'],
                NOW
            );
        });
    });

    describe('검증이 거절한 글', () => {
        it('저장하지 않고 이유를 줄로 돌려주며 rejected 시도를 센다', async () => {
            const h = harness();
            h.run.mockResolvedValue(
                result({
                    status: 'rejected',
                    draft: null,
                    reasons: [
                        {
                            where: 's1',
                            kind: 'unsupported',
                            excerpt: '2%',
                            reason: '근거 없음',
                        },
                    ] as never,
                })
            );

            const out = await writeTopicExplainer(h.deps, TOPIC, options());

            expect(out).toEqual({
                status: 'rejected',
                topic: 'cpi',
                reasons: ['unsupported/s1: 2% (근거 없음)'],
            });
            expect(h.repository.insertGenerated).not.toHaveBeenCalled();
            expect(h.repository.recordAttempt).toHaveBeenCalledWith(
                'cpi',
                'rejected',
                ['unsupported/s1: 2% (근거 없음)'],
                NOW
            );
        });
    });

    describe('거절 판정의 두 신호', () => {
        it('status가 rejected면 draft가 있어도 저장하지 않는다', async () => {
            const h = harness();
            h.run.mockResolvedValue(result({ status: 'rejected' }));

            const out = await writeTopicExplainer(h.deps, TOPIC, options());

            expect(out.status).toBe('rejected');
            expect(h.repository.insertGenerated).not.toHaveBeenCalled();
        });

        it('draft가 null이면 status가 rejected가 아니어도 저장하지 않는다', async () => {
            const h = harness();
            h.run.mockResolvedValue(
                result({ status: 'verified', draft: null })
            );

            const out = await writeTopicExplainer(h.deps, TOPIC, options());

            expect(out.status).toBe('rejected');
            expect(h.repository.insertGenerated).not.toHaveBeenCalled();
        });
    });

    describe('호출이 던질 때', () => {
        it('던지지 않고 error로 돌려주며 시도를 센다', async () => {
            const h = harness();
            h.run.mockRejectedValue(new Error('timeout'));
            const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

            const out = await writeTopicExplainer(h.deps, TOPIC, options());

            expect(out).toEqual({
                status: 'error',
                topic: 'cpi',
                message: 'timeout',
            });
            expect(h.repository.recordAttempt).toHaveBeenCalledWith(
                'cpi',
                'error',
                ['모델 호출이나 저장이 실패했어요.'],
                NOW
            );
            spy.mockRestore();
        });

        it('시도 기록 저장이 실패해도 결과는 그대로 돌려준다', async () => {
            const h = harness();
            h.fetchSource.mockResolvedValue({ ok: false, reason: 'http' });
            h.repository.recordAttempt.mockRejectedValue(new Error('db'));
            const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

            const out = await writeTopicExplainer(h.deps, TOPIC, options());

            expect(out.status).toBe('no_sources');
            expect(spy).toHaveBeenCalledWith(
                '[explainer] attempt record failed:',
                expect.anything()
            );
            spy.mockRestore();
        });
    });
});

describe('storeExplainerArticle', () => {
    const SOURCES = [
        {
            id: 's1',
            publisher: '미국 노동통계국',
            url: 'https://www.bls.gov/cpi/',
            title: 'CPI 문서',
            text: '본문',
        },
    ];

    function article(
        overrides: Partial<ExplainerArticle> = {}
    ): ExplainerArticle {
        return {
            draft: DRAFT,
            sources: SOURCES,
            record: {
                model: 'claude',
                promptVersions: { write: 'cb', verify: 'cb' },
                sources: SOURCES.map(({ id, publisher, url, title }) => ({
                    id,
                    publisher,
                    url,
                    title,
                })),
                truncatedSourceIds: [],
                audit: { model: 'claude', ok: true, notes: '' },
                softIssues: [],
            },
            verified: true,
            auditNotes: '',
            ...overrides,
        };
    }

    it('감사를 통과한 글은 기록과 SEO 점검 결과를 붙여 저장하고 무효화·대기열을 부른다', async () => {
        const h = harness();

        const out = await storeExplainerArticle(h.deps, TOPIC, article(), NOW);

        expect(out.status).toBe('published');
        const [input] = defined(h.repository.insertGenerated.mock.lastCall) as [
            {
                guide: {
                    slug: string;
                    generation: {
                        model: string;
                        audit: { model: string };
                        seo: { reasons: string[] };
                    };
                };
                auditPassedAt: Date;
            },
        ];
        expect(input.guide.slug).toBe('cpi');
        expect(input.guide.generation.model).toBe('claude');
        expect(input.guide.generation.audit.model).toBe('claude');
        expect(input.guide.generation.seo.reasons).toBeInstanceOf(Array);
        expect(input.auditPassedAt).toEqual(NOW);
        expect(h.repository.recordAttempt).toHaveBeenCalledWith(
            'cpi',
            'verified',
            [],
            NOW
        );
        expect(h.revalidate).toHaveBeenCalledTimes(1);
    });

    it('감사를 통과하지 못한 글은 저장하지 않고 audit_failed 시도만 센다', async () => {
        const h = harness();

        const out = await storeExplainerArticle(
            h.deps,
            TOPIC,
            article({ verified: false, auditNotes: '근거 없음' }),
            NOW
        );

        expect(out.status).toBe('audit_failed');
        expect(h.repository.insertGenerated).not.toHaveBeenCalled();
        expect(h.repository.recordAttempt).toHaveBeenCalledWith(
            'cpi',
            'audit_failed',
            ['근거 없음'],
            NOW
        );
        expect(h.revalidate).not.toHaveBeenCalled();
    });

    it('이미 같은 slug가 있으면 exists이고 무효화하지 않는다', async () => {
        const h = harness();
        h.repository.insertGenerated.mockResolvedValue(false);

        const out = await storeExplainerArticle(h.deps, TOPIC, article(), NOW);

        expect(out).toEqual({ status: 'exists', topic: 'cpi' });
        expect(h.revalidate).not.toHaveBeenCalled();
    });

    it('저장이 실패하면 던진다(호출자가 error로 바꾼다)', async () => {
        const h = harness();
        h.repository.insertGenerated.mockRejectedValue(new Error('db'));

        await expect(
            storeExplainerArticle(h.deps, TOPIC, article(), NOW)
        ).rejects.toThrow('db');
    });
});
