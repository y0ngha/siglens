import {
    truncateExplainerSources,
    type MacroExplainerDraft,
    type MacroExplainerSource,
    type RunMacroExplainerResult,
} from '@y0ngha/siglens-core';
import { MAX_ATTEMPTS_PER_TOPIC } from '@/entities/macro-explainer/lib/selectExplainerTopic';
import type { ExplainerTopic } from '@/entities/macro-explainer/model';
import { defined } from '@/shared/test-utils/defined';
import {
    EXPLAINER_WINDOW_MS,
    runExplainer,
    type ExplainerDeps,
    type ExplainerRunOptions,
} from '../runExplainer';

const NOW = new Date('2026-12-14T04:30:00Z');

const TOPIC: ExplainerTopic = {
    key: 'cpi',
    slug: 'cpi',
    titleKo: '소비자물가지수(CPI)',
    aliases: ['CPI'],
    calendarPattern: /cpi/i,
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
        countGeneratedSince: ReturnType<typeof vi.fn>;
        listRecentGeneratedBodies: ReturnType<typeof vi.fn>;
        insertGenerated: ReturnType<typeof vi.fn>;
    };
    fetchSource: ReturnType<typeof vi.fn>;
    run: ReturnType<typeof vi.fn>;
    createAudit: ReturnType<typeof vi.fn>;
    revalidate: ReturnType<typeof vi.fn>;
    enqueueIndexNow: ReturnType<typeof vi.fn>;
    notify: ReturnType<typeof vi.fn>;
}

function harness(overrides: Partial<ExplainerDeps> = {}): Harness {
    const repository = {
        loadExistingNames: vi.fn().mockResolvedValue({
            slugs: new Set<string>(),
            names: new Set<string>(),
        }),
        loadAttempts: vi.fn().mockResolvedValue(new Map<string, number>()),
        recordAttempt: vi.fn().mockResolvedValue(undefined),
        countGeneratedSince: vi.fn().mockResolvedValue(0),
        listRecentGeneratedBodies: vi.fn().mockResolvedValue([]),
        insertGenerated: vi.fn().mockResolvedValue(true),
    };
    const fetchSource = vi.fn(async (url: string) => document(url));
    const run = vi.fn().mockResolvedValue(result());
    const audit = vi.fn();
    const createAudit = vi.fn().mockReturnValue(audit);
    const revalidate = vi.fn();
    const enqueueIndexNow = vi.fn().mockResolvedValue(1);
    const notify = vi.fn().mockResolvedValue(true);
    const deps: ExplainerDeps = {
        repository,
        topics: [TOPIC],
        loadCalendarBases: vi.fn().mockResolvedValue(['CPI MoM']),
        loadTopicDemand: vi.fn().mockResolvedValue([]),
        fetchSource,
        runExplainer: run,
        createAudit,
        auditModel: 'deepseek-v4.1-flash',
        revalidate,
        enqueueIndexNow,
        notify,
        ...overrides,
    };
    return {
        deps,
        repository,
        fetchSource,
        run,
        createAudit,
        revalidate,
        enqueueIndexNow,
        notify,
    };
}

function options(
    overrides: Partial<ExplainerRunOptions> = {}
): ExplainerRunOptions {
    return {
        now: NOW,
        isDeadlineReached: () => false,
        deadlineSignal: new AbortController().signal,
        ...overrides,
    };
}

describe('runExplainer', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    describe('건너뛰는 경우', () => {
        it('데드라인이 지났으면 아무것도 읽지 않는다', async () => {
            const h = harness();

            const out = await runExplainer(
                h.deps,
                options({ isDeadlineReached: () => true })
            );

            expect(out).toEqual({ status: 'skipped', reason: 'deadline' });
            expect(h.repository.countGeneratedSince).not.toHaveBeenCalled();
        });

        it('롤링 7일 안에 만든 글이 있으면 건너뛴다(기준 시각은 지금 - 7일)', async () => {
            const h = harness();
            h.repository.countGeneratedSince.mockResolvedValue(1);

            const out = await runExplainer(h.deps, options());

            expect(out).toEqual({ status: 'skipped', reason: 'weekly_limit' });
            expect(h.repository.countGeneratedSince).toHaveBeenCalledWith(
                new Date(NOW.getTime() - EXPLAINER_WINDOW_MS)
            );
            expect(h.fetchSource).not.toHaveBeenCalled();
            expect(h.run).not.toHaveBeenCalled();
        });

        it('대기열이 비면(캘린더에 없음·이미 있음·시도 상한) 건너뛴다', async () => {
            const noCalendar = harness({
                loadCalendarBases: vi.fn().mockResolvedValue(['Retail Sales']),
            });
            const exists = harness();
            exists.repository.loadExistingNames.mockResolvedValue({
                slugs: new Set(['cpi']),
                names: new Set<string>(),
            });
            const exhausted = harness();
            exhausted.repository.loadAttempts.mockResolvedValue(
                new Map([['cpi', MAX_ATTEMPTS_PER_TOPIC]])
            );

            for (const h of [noCalendar, exists, exhausted]) {
                await expect(runExplainer(h.deps, options())).resolves.toEqual({
                    status: 'skipped',
                    reason: 'no_topic',
                });
                expect(h.fetchSource).not.toHaveBeenCalled();
            }
        });
    });

    describe('가이드 용어 수요', () => {
        it('캘린더에 없어도 최근 30일에 3번 못 찾은 주제는 대기열에 올라 근거 문서를 받는다', async () => {
            const h = harness({
                loadCalendarBases: vi.fn().mockResolvedValue(['Retail Sales']),
                loadTopicDemand: vi.fn().mockResolvedValue([
                    { topicKey: 'cpi', count: 2 },
                    { topicKey: 'cpi', count: 1 },
                ]),
            });

            const run = await runExplainer(h.deps, options());

            expect(run).toMatchObject({ status: 'published', topic: 'cpi' });
            expect(h.fetchSource).toHaveBeenCalledTimes(TOPIC.sources.length);
        });

        it('2번만 못 찾았으면(임계 바로 아래) 캘린더가 없는 주제는 올리지 않는다', async () => {
            const h = harness({
                loadCalendarBases: vi.fn().mockResolvedValue(['Retail Sales']),
                loadTopicDemand: vi
                    .fn()
                    .mockResolvedValue([{ topicKey: 'cpi', count: 2 }]),
            });

            await expect(runExplainer(h.deps, options())).resolves.toEqual({
                status: 'skipped',
                reason: 'no_topic',
            });
        });

        it('실패어를 읽지 못해도 캘린더 경로로 그대로 돈다', async () => {
            const h = harness({
                loadTopicDemand: vi
                    .fn()
                    .mockRejectedValue(new Error('db down')),
            });

            const run = await runExplainer(h.deps, options());

            expect(run).toMatchObject({ status: 'published', topic: 'cpi' });
            expect(console.error).toHaveBeenCalledWith(
                '[explainer] topic demand read failed:',
                expect.anything()
            );
        });

        it('이미 가이드에 있는 주제는 많이 못 찾았어도 만들지 않는다', async () => {
            const h = harness({
                loadTopicDemand: vi
                    .fn()
                    .mockResolvedValue([{ topicKey: 'cpi', count: 9 }]),
            });
            h.repository.loadExistingNames.mockResolvedValue({
                slugs: new Set(['cpi']),
                names: new Set<string>(),
            });

            await expect(runExplainer(h.deps, options())).resolves.toEqual({
                status: 'skipped',
                reason: 'no_topic',
            });
        });
    });

    describe('근거 문서', () => {
        it('주제의 모든 근거 주소를 받아 s1, s2 id로 코어에 넘긴다', async () => {
            const h = harness();

            await runExplainer(h.deps, options());

            expect(h.fetchSource.mock.calls.map(call => call[0])).toEqual(
                TOPIC.sources
            );
            const [input] = defined(h.run.mock.lastCall) as [
                {
                    kind: string;
                    topic: unknown;
                    sources: {
                        id: string;
                        url: string;
                        publisher: string;
                        text: string;
                    }[];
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
            expect(input.sources[0]).toMatchObject({
                publisher: '미국 노동통계국',
                text: 'https://www.bls.gov/cpi/ 본문',
            });
        });

        it('일부 주소가 실패하면 받은 문서만 넘기고 id는 원래 자리를 지킨다', async () => {
            const h = harness();
            h.fetchSource.mockImplementation(async (url: string) =>
                url.endsWith('faq.htm')
                    ? document(url)
                    : { ok: false, reason: 'http' }
            );

            await runExplainer(h.deps, options());

            const [input] = defined(h.run.mock.lastCall) as [
                { sources: { id: string }[] },
            ];
            expect(input.sources.map(source => source.id)).toEqual(['s2']);
        });

        it('하나도 못 받으면 모델을 부르지 않고 no_sources 시도만 센다', async () => {
            const h = harness();
            h.fetchSource.mockResolvedValue({ ok: false, reason: 'timeout' });

            const out = await runExplainer(h.deps, options());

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
            expect(h.notify).not.toHaveBeenCalled();
        });

        it('마지막 시도에서 근거를 못 받으면 운영자에게 알린다', async () => {
            const h = harness();
            h.repository.loadAttempts.mockResolvedValue(
                new Map([['cpi', MAX_ATTEMPTS_PER_TOPIC - 1]])
            );
            h.fetchSource.mockResolvedValue({ ok: false, reason: 'http' });

            await runExplainer(h.deps, options());

            expect(h.notify).toHaveBeenCalledTimes(1);
            expect(h.notify.mock.lastCall?.[0].subject).toContain(
                '근거 문서를 받지 못했어요'
            );
            expect(h.notify.mock.lastCall?.[0].text).toContain(
                '대기열에서 빠져요'
            );
        });
    });

    describe('검증을 통과한 글', () => {
        it('색인 대상으로 저장하고(감사 통과 시각 = 지금) 캐시를 비우며 알리지 않는다', async () => {
            const h = harness();

            const out = await runExplainer(h.deps, options());

            expect(out).toEqual({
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
            expect(h.notify).not.toHaveBeenCalled();
        });

        it('색인 대상인 새 해설 주소를 IndexNow 대기열에 넣는다(가이드 항목 주기 + 여유)', async () => {
            const h = harness();

            await runExplainer(h.deps, options());

            expect(h.enqueueIndexNow).toHaveBeenCalledTimes(1);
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

            const out = await runExplainer(h.deps, options());

            expect(out).toMatchObject({ status: 'published', indexable: true });
            spy.mockRestore();
        });

        it('검증 기록에 모델·프롬프트 버전·근거·감사 결과(감사 모델 포함)를 남긴다', async () => {
            const h = harness();
            h.run.mockResolvedValue(
                result({
                    truncatedSourceIds: ['s2'],
                    softIssues: [
                        {
                            where: 'section',
                            sectionIndex: 0,
                            kind: 'writing',
                            excerpt: '문장',
                            reason: '길어요',
                        },
                    ],
                })
            );

            await runExplainer(h.deps, options());

            expect(
                h.repository.insertGenerated.mock.lastCall?.[0].guide.generation
            ).toEqual({
                model: 'deepseek-v4.1-pro',
                promptVersions: { write: 'w1', verify: 'v1' },
                sources: [
                    {
                        id: 's1',
                        publisher: '미국 노동통계국',
                        url: 'https://www.bls.gov/cpi/',
                        title: '문서 https://www.bls.gov/cpi/',
                    },
                    {
                        id: 's2',
                        publisher: '미국 노동통계국',
                        url: 'https://www.bls.gov/cpi/faq.htm',
                        title: '문서 https://www.bls.gov/cpi/faq.htm',
                    },
                ],
                truncatedSourceIds: ['s2'],
                audit: { model: 'deepseek-v4.1-flash', ok: true, notes: '' },
                softIssues: ['writing/section: 문장 (길어요)'],
                seo: { reasons: [], similarity: null },
            });
        });

        it('코어에는 같은 근거로 만든 감사 훅과 데드라인 신호를 넘긴다', async () => {
            const h = harness();
            const signal = new AbortController().signal;

            await runExplainer(h.deps, options({ deadlineSignal: signal }));

            const [input, runOptions] = defined(h.run.mock.lastCall) as [
                { sources: unknown },
                { signal: AbortSignal; audit: unknown },
            ];
            expect(h.createAudit).toHaveBeenCalledWith(input.sources);
            expect(runOptions.signal).toBe(signal);
            expect(runOptions.audit).toBe(h.createAudit.mock.results[0]?.value);
        });

        it('감사 훅에는 코어가 쓰기·검증에 보여 준 것과 같은 잘린 근거를 넘긴다', async () => {
            const longText = '공식 문서의 한 문장이에요.\n'.repeat(20_000);
            const h = harness({
                fetchSource: vi.fn(async (url: string) => ({
                    ok: true as const,
                    document: {
                        url,
                        publisher: '미국 노동통계국',
                        title: `문서 ${url}`,
                        text: longText,
                    },
                })),
            });

            await runExplainer(h.deps, options());

            const [input] = defined(h.run.mock.lastCall) as [
                { sources: { text: string }[] },
            ];
            const auditSources = defined(h.createAudit.mock.lastCall)[0] as {
                text: string;
            }[];
            expect(input.sources[0]?.text).toBe(longText);
            expect(auditSources).toEqual(
                truncateExplainerSources(
                    input.sources as MacroExplainerSource[]
                )
            );
            expect(auditSources[0]?.text.length).toBeLessThan(longText.length);
        });

        it('slug가 이미 있어 저장이 안 되면 exists이고 캐시를 비우지 않으며 시도도 세지 않는다', async () => {
            const h = harness();
            h.repository.insertGenerated.mockResolvedValue(false);

            const out = await runExplainer(h.deps, options());

            expect(out).toEqual({ status: 'exists', topic: 'cpi' });
            expect(h.revalidate).not.toHaveBeenCalled();
            expect(h.enqueueIndexNow).not.toHaveBeenCalled();
            expect(h.repository.recordAttempt).not.toHaveBeenCalled();
        });
    });

    describe('SEO 자가 점검(spec §14-5)', () => {
        const longDraft = (summaryKo: string): MacroExplainerDraft => ({
            ...DRAFT,
            summaryKo,
        });

        it('설명이 너무 짧으면 감사를 통과한 글은 공개하되(noindex 기록) 캐시를 비우고 SEO 사유로 알린다', async () => {
            const h = harness();
            h.run.mockResolvedValue(
                result({ draft: longDraft('물가 지표예요.') })
            );

            const out = await runExplainer(h.deps, options());

            const saved = h.repository.insertGenerated.mock.lastCall?.[0];
            expect({
                out,
                auditPassedAt: saved.auditPassedAt,
                seo: saved.guide.generation.seo,
                revalidated: h.revalidate.mock.calls.length,
            }).toEqual({
                out: { status: 'published', topic: 'cpi', indexable: false },
                auditPassedAt: NOW,
                seo: { reasons: ['description_length'], similarity: null },
                revalidated: 1,
            });
            expect(h.repository.recordAttempt).toHaveBeenCalledWith(
                'cpi',
                'verified',
                [],
                NOW
            );
            const mail = h.notify.mock.lastCall?.[0];
            expect(mail.subject).toBe(
                '[siglens] 소비자물가지수(CPI) 해설이 검색 점검을 통과하지 못했어요'
            );
            // noindex 글은 사이트맵에 없으니 검색엔진에 알리지 않는다.
            expect(h.enqueueIndexNow).not.toHaveBeenCalled();
        });

        it('직전 생성 해설과 본문이 거의 같으면 공개하되 이유와 유사도를 남긴다(색인 제외)', async () => {
            const h = harness();
            const first = await (async () => {
                await runExplainer(h.deps, options());
                return h.repository.insertGenerated.mock.lastCall?.[0].guide
                    .bodyMd as string;
            })();
            const second = harness();
            second.repository.listRecentGeneratedBodies.mockResolvedValue([
                first,
            ]);

            await runExplainer(second.deps, options());

            const saved = second.repository.insertGenerated.mock.lastCall?.[0];
            expect({
                auditPassedAt: saved.auditPassedAt,
                reasons: saved.guide.generation.seo.reasons,
                similarity: saved.guide.generation.seo.similarity,
            }).toEqual({
                auditPassedAt: NOW,
                reasons: ['too_similar'],
                similarity: 1,
            });
        });

        it('감사 실패와 SEO 실패가 겹치면 감사 실패 메일 하나만 보낸다', async () => {
            const h = harness();
            h.run.mockResolvedValue(
                result({
                    status: 'audit_failed',
                    draft: longDraft('짧아요.'),
                    audit: { ok: false, notes: '감사 실패' },
                })
            );

            await runExplainer(h.deps, options());

            expect(h.notify).toHaveBeenCalledTimes(1);
            expect(h.notify.mock.lastCall?.[0].subject).toContain(
                '감사를 통과하지 못했어요'
            );
        });

        it('직전 해설을 읽지 못해도 점검 없이 발행한다(던지지 않는다)', async () => {
            const h = harness();
            h.repository.listRecentGeneratedBodies.mockRejectedValue(
                new Error('db down')
            );

            const out = await runExplainer(h.deps, options());

            expect(out).toEqual({
                status: 'published',
                topic: 'cpi',
                indexable: true,
            });
        });
    });

    describe('감사 실패', () => {
        it('감사 통과 시각 없이 저장하고(공개하지 않음) 캐시는 비우지 않고 운영자에게 제목과 사유를 알린다', async () => {
            const h = harness();
            h.run.mockResolvedValue(
                result({
                    status: 'audit_failed',
                    audit: {
                        ok: false,
                        notes: '다른 모델의 읽기 감사를 돌릴 수 없어요(DEEPSEEK_API_KEY 없음).',
                    },
                })
            );

            const out = await runExplainer(h.deps, options());

            expect(out).toEqual({
                status: 'published',
                topic: 'cpi',
                indexable: false,
            });
            expect(
                h.repository.insertGenerated.mock.lastCall?.[0].auditPassedAt
            ).toBeNull();
            expect(h.repository.recordAttempt).toHaveBeenCalledWith(
                'cpi',
                'audit_failed',
                [
                    '다른 모델의 읽기 감사를 돌릴 수 없어요(DEEPSEEK_API_KEY 없음).',
                ],
                NOW
            );
            expect(h.revalidate).not.toHaveBeenCalled();
            expect(h.enqueueIndexNow).not.toHaveBeenCalled();
            expect(h.notify).toHaveBeenCalledTimes(1);
            const mail = h.notify.mock.lastCall?.[0];
            expect(mail.subject).toBe(
                '[siglens] 소비자물가지수(CPI) 해설이 감사를 통과하지 못했어요'
            );
            expect(mail.text).toContain('DEEPSEEK_API_KEY');
            expect(mail.html).toContain('<p>');
        });

        it('감사 모델이 설정돼 있지 않으면 기록의 감사 모델이 null이다', async () => {
            const h = harness({ auditModel: null });
            h.run.mockResolvedValue(
                result({
                    status: 'audit_failed',
                    audit: { ok: false, notes: 'x' },
                })
            );

            await runExplainer(h.deps, options());

            expect(
                h.repository.insertGenerated.mock.lastCall?.[0].guide.generation
                    .audit
            ).toEqual({
                model: null,
                ok: false,
                notes: 'x',
            });
        });

        it('알림 메일이 던져도 저장·시도 기록·결과는 그대로다', async () => {
            const h = harness();
            h.run.mockResolvedValue(
                result({
                    status: 'audit_failed',
                    audit: { ok: false, notes: 'x' },
                })
            );
            h.notify.mockRejectedValue(new Error('smtp down'));

            const out = await runExplainer(h.deps, options());

            expect(out).toEqual({
                status: 'published',
                topic: 'cpi',
                indexable: false,
            });
            expect(h.repository.insertGenerated).toHaveBeenCalledTimes(1);
        });
    });

    describe('검증이 거절한 글', () => {
        const rejected = () =>
            result({
                status: 'rejected',
                draft: null,
                reasons: [
                    {
                        where: 'section',
                        sectionIndex: 0,
                        kind: 'unsupported_sentence',
                        excerpt: '2020년에 시작',
                        reason: '문서에 없어요',
                    },
                ],
            });

        it('아무것도 저장·발행하지 않고 사유와 함께 시도만 센다(다음 날 다시)', async () => {
            const h = harness();
            h.run.mockResolvedValue(rejected());

            const out = await runExplainer(h.deps, options());

            expect(out).toEqual({ status: 'rejected', topic: 'cpi' });
            expect(h.repository.insertGenerated).not.toHaveBeenCalled();
            expect(h.revalidate).not.toHaveBeenCalled();
            expect(h.repository.recordAttempt).toHaveBeenCalledWith(
                'cpi',
                'rejected',
                ['unsupported_sentence/section: 2020년에 시작 (문서에 없어요)'],
                NOW
            );
            expect(h.notify).not.toHaveBeenCalled();
        });

        it('시도 상한에 닿는 번째 거절은 운영자에게 알린다', async () => {
            const h = harness();
            h.repository.loadAttempts.mockResolvedValue(
                new Map([['cpi', MAX_ATTEMPTS_PER_TOPIC - 1]])
            );
            h.run.mockResolvedValue(rejected());

            await runExplainer(h.deps, options());

            expect(h.notify).toHaveBeenCalledTimes(1);
            expect(h.notify.mock.lastCall?.[0].text).toContain('2020년에 시작');
        });

        it('draft가 null인데 상태가 거절이 아니어도 발행하지 않는다', async () => {
            const h = harness();
            h.run.mockResolvedValue(
                result({ status: 'verified', draft: null })
            );

            const out = await runExplainer(h.deps, options());

            expect(out.status).toBe('rejected');
            expect(h.repository.insertGenerated).not.toHaveBeenCalled();
        });
    });

    describe('호출이 던질 때', () => {
        it('error로 시도를 세고 저장하지 않으며 던지지 않는다', async () => {
            const h = harness();
            h.run.mockRejectedValue(new Error('provider 503'));

            const out = await runExplainer(h.deps, options());

            expect(out).toEqual({ status: 'error', topic: 'cpi' });
            expect(h.repository.insertGenerated).not.toHaveBeenCalled();
            expect(h.repository.recordAttempt).toHaveBeenCalledWith(
                'cpi',
                'error',
                ['모델 호출이나 저장이 실패했어요.'],
                NOW
            );
        });

        it('저장이 던져도 error로 센다', async () => {
            const h = harness();
            h.repository.insertGenerated.mockRejectedValue(
                new Error('db down')
            );

            const out = await runExplainer(h.deps, options());

            expect(out).toEqual({ status: 'error', topic: 'cpi' });
            expect(h.revalidate).not.toHaveBeenCalled();
        });

        it('시도 기록 자체가 실패해도 결과를 돌려준다', async () => {
            const h = harness();
            h.run.mockRejectedValue(new Error('x'));
            h.repository.recordAttempt.mockRejectedValue(new Error('db down'));

            await expect(runExplainer(h.deps, options())).resolves.toEqual({
                status: 'error',
                topic: 'cpi',
            });
        });

        it('시도 상한에 닿는 번째 실패는 알린다', async () => {
            const h = harness();
            h.repository.loadAttempts.mockResolvedValue(
                new Map([['cpi', MAX_ATTEMPTS_PER_TOPIC - 1]])
            );
            h.run.mockRejectedValue(new Error('x'));

            await runExplainer(h.deps, options());

            expect(h.notify).toHaveBeenCalledTimes(1);
        });
    });
});
