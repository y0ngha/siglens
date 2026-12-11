import type {
    MacroExplainerDraft,
    RunMacroExplainerResult,
} from '@y0ngha/siglens-core';
import { truncateExplainerSources } from '@y0ngha/siglens-core';
import {
    issueRecord,
    timelineArticles,
} from '@/__tests__/fixtures/marketIssueFixtures';
import type { IssueTimelineArticle } from '@/entities/market-issue/model';
import { MARKET_ISSUE_INDEXNOW_DELAY_MS } from '@/shared/config/marketIssues';
import { defined } from '@/shared/test-utils/defined';
import {
    runIssueExplainers,
    type IssueExplainerDeps,
    type IssueExplainerRunOptions,
} from '../runIssueExplainers';

const NOW = new Date('2026-12-11T00:00:00Z');

const DRAFT: MacroExplainerDraft = {
    titleKo: '거래 시간 변경 해설',
    summaryKo: '거래소가 거래 시간을 바꿨어요.',
    sections: [
        {
            heading: '무엇이 바뀌나요',
            body: '정규장 시간이 달라져요.',
            sourceIds: ['s1'],
        },
    ],
    sourcesUsed: ['s1'],
};

function verifiedResult(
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

function article(outlet: string, url: string): IssueTimelineArticle {
    return { ...defined(timelineArticles(1)[0]), id: url, outlet, url };
}

const STRUCTURE = () =>
    issueRecord({
        topic: 'market_structure',
        slug: 'nyse-hours-20261210',
        verification: { verdict: 'pass', reasons: [], briefVerified: true },
    });

function harness(
    overrides: {
        issues?: ReturnType<typeof STRUCTURE>[];
        articles?: IssueTimelineArticle[];
        result?: RunMacroExplainerResult;
        save?: boolean;
    } = {}
) {
    const listNeedingExplainer = vi
        .fn()
        .mockResolvedValue(overrides.issues ?? [STRUCTURE()]);
    const listIssueArticles = vi
        .fn()
        .mockResolvedValue(
            overrides.articles ?? [
                article('SEC', 'https://www.sec.gov/news/1'),
                article('Reuters', 'https://www.reuters.com/a'),
            ]
        );
    const saveExplainerResult = vi
        .fn()
        .mockResolvedValue(overrides.save ?? true);
    const fetchSource = vi.fn(async (url: string) => ({
        ok: true as const,
        document: {
            url,
            publisher: '미국 증권거래위원회',
            title: `문서 ${url}`,
            text: `${url} 본문 `.repeat(1),
        },
    }));
    const run = vi.fn().mockResolvedValue(overrides.result ?? verifiedResult());
    const audit = vi.fn();
    const createAudit = vi.fn().mockReturnValue(audit);
    const revalidateIssue = vi.fn();
    const enqueueIndexNow = vi.fn().mockResolvedValue(1);
    const notify = vi.fn().mockResolvedValue(true);
    const deps: IssueExplainerDeps = {
        repository: {
            listNeedingExplainer,
            listIssueArticles,
            saveExplainerResult,
        },
        fetchSource,
        runExplainer: run,
        createAudit,
        revalidateIssue,
        enqueueIndexNow,
        notify,
    };
    return {
        deps,
        listNeedingExplainer,
        listIssueArticles,
        saveExplainerResult,
        fetchSource,
        run,
        createAudit,
        revalidateIssue,
        enqueueIndexNow,
        notify,
    };
}

function options(
    overrides: Partial<IssueExplainerRunOptions> = {}
): IssueExplainerRunOptions {
    return {
        now: NOW,
        isDeadlineReached: () => false,
        deadlineSignal: new AbortController().signal,
        ...overrides,
    };
}

describe('runIssueExplainers', () => {
    it('공식 발행처 기사의 주소만 받아 kind issue로 코어를 부르고, 통과한 해설을 저장하고 이슈 태그를 비운다', async () => {
        const h = harness();

        const result = await runIssueExplainers(h.deps, options());

        expect(result).toEqual({
            status: 'done',
            results: [{ slug: 'nyse-hours-20261210', outcome: 'verified' }],
        });
        expect(h.fetchSource.mock.calls).toEqual([
            ['https://www.sec.gov/news/1'],
        ]);
        const [input] = defined(h.run.mock.lastCall) as [
            {
                kind: string;
                topic: { titleKo: string };
                relatedIssue?: { title: string };
            },
        ];
        expect(input.kind).toBe('issue');
        expect(input.topic.titleKo).toBe('미국 도매물가 급등');
        expect(input.relatedIssue?.title).toBe('미국 도매물가 급등');
        const [, patch] = defined(h.saveExplainerResult.mock.lastCall);
        expect(patch).toMatchObject({
            explainer: {
                titleKo: '거래 시간 변경 해설',
                generatedAt: NOW.toISOString(),
                promptVersions: 'w1/v1',
                sources: [{ id: 's1', url: 'https://www.sec.gov/news/1' }],
            },
            explainerAttempt: { attempts: 1, outcome: 'verified' },
        });
        expect(h.revalidateIssue).toHaveBeenCalledWith('nyse-hours-20261210');
    });

    it('색인 대상 이슈의 주소를 브리프 단계와 같은 지연으로 IndexNow 대기열에 넣는다', async () => {
        const h = harness();

        await runIssueExplainers(h.deps, options());

        expect(h.enqueueIndexNow).toHaveBeenCalledWith(
            [
                {
                    url: 'https://siglens.io/market/issues/nyse-hours-20261210',
                    notBeforeMs: NOW.getTime() + MARKET_ISSUE_INDEXNOW_DELAY_MS,
                },
            ],
            NOW
        );
    });

    it('색인 대상이 아닌 이슈(매체 2곳)는 해설을 붙여도 대기열에 넣지 않는다', async () => {
        const h = harness({
            issues: [
                issueRecord({
                    topic: 'market_structure',
                    slug: 'nyse-hours-20261210',
                    outletCount: 2,
                    verification: {
                        verdict: 'pass',
                        reasons: [],
                        briefVerified: true,
                    },
                }),
            ],
        });

        const result = await runIssueExplainers(h.deps, options());

        expect(result).toMatchObject({ results: [{ outcome: 'verified' }] });
        expect(h.revalidateIssue).toHaveBeenCalled();
        expect(h.enqueueIndexNow).not.toHaveBeenCalled();
    });

    it('대기열 적재가 던져도 해설 저장 결과는 verified다', async () => {
        const h = harness();
        h.enqueueIndexNow.mockRejectedValue(new Error('redis down'));
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

        const result = await runIssueExplainers(h.deps, options());

        expect(result).toMatchObject({ results: [{ outcome: 'verified' }] });
        spy.mockRestore();
    });

    it('감사 훅에는 코어가 본 것과 같은 잘린 근거를 넘기고 데드라인 신호를 함께 준다', async () => {
        const long = '공식 문서의 한 문장이에요.\n'.repeat(20_000);
        const h = harness();
        h.fetchSource.mockResolvedValue({
            ok: true as const,
            document: {
                url: 'https://www.sec.gov/news/1',
                publisher: '미국 증권거래위원회',
                title: '문서',
                text: long,
            },
        });
        const signal = new AbortController().signal;

        await runIssueExplainers(h.deps, options({ deadlineSignal: signal }));

        const [input, runOptions] = defined(h.run.mock.lastCall) as [
            { sources: { text: string }[] },
            { signal: AbortSignal; audit: unknown },
        ];
        const auditSources = defined(h.createAudit.mock.lastCall)[0] as {
            text: string;
        }[];
        expect(auditSources).toEqual(
            truncateExplainerSources(input.sources as never)
        );
        expect(auditSources[0]?.text.length).toBeLessThan(long.length);
        expect(runOptions.signal).toBe(signal);
        expect(runOptions.audit).toBe(h.createAudit.mock.results[0]?.value);
    });

    it('공식 문서 주소가 없는 이슈는 건너뛰고 시도로 세지 않는다', async () => {
        const h = harness({
            articles: [article('Reuters', 'https://www.reuters.com/a')],
        });

        const result = await runIssueExplainers(h.deps, options());

        expect(result).toEqual({ status: 'skipped', reason: 'no_issue' });
        expect(h.run).not.toHaveBeenCalled();
        expect(h.saveExplainerResult).not.toHaveBeenCalled();
    });

    it('근거 문서를 하나도 받지 못하면 모델을 부르지 않고 시도만 센다', async () => {
        const h = harness();
        h.fetchSource.mockResolvedValue({
            ok: false as const,
            reason: 'http',
        } as never);

        const result = await runIssueExplainers(h.deps, options());

        expect(result).toMatchObject({
            results: [{ outcome: 'no_sources' }],
        });
        expect(h.run).not.toHaveBeenCalled();
        const [, patch] = defined(h.saveExplainerResult.mock.lastCall);
        expect(patch).toEqual({
            explainerAttempt: {
                attempts: 1,
                lastAttemptAt: NOW.toISOString(),
                outcome: 'no_sources',
            },
        });
    });

    it('검증이 거절하면 해설 없이 시도만 센다', async () => {
        const h = harness({
            result: verifiedResult({ status: 'rejected', draft: null }),
        });

        const result = await runIssueExplainers(h.deps, options());

        expect(result).toMatchObject({ results: [{ outcome: 'rejected' }] });
        const [, patch] = defined(h.saveExplainerResult.mock.lastCall);
        expect(patch).not.toHaveProperty('explainer');
        expect(h.revalidateIssue).not.toHaveBeenCalled();
    });

    it('감사에 떨어진 글은 싣지 않고 시도만 세며 운영자에게 알린다', async () => {
        const h = harness({
            result: verifiedResult({
                status: 'audit_failed',
                audit: { ok: false, notes: '근거 없는 숫자가 있어요.' },
            }),
        });

        const result = await runIssueExplainers(h.deps, options());

        expect(result).toMatchObject({
            results: [{ outcome: 'audit_failed' }],
        });
        const [, patch] = defined(h.saveExplainerResult.mock.lastCall);
        expect(patch).not.toHaveProperty('explainer');
        expect(h.revalidateIssue).not.toHaveBeenCalled();
        expect(h.notify).toHaveBeenCalledTimes(1);
    });

    it('코어가 던지면 error로 시도를 세고 다음 호출에 영향이 없다', async () => {
        const h = harness();
        h.run.mockRejectedValue(new Error('provider down'));
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

        const result = await runIssueExplainers(h.deps, options());

        expect(result).toMatchObject({ results: [{ outcome: 'error' }] });
        spy.mockRestore();
    });

    it('저장이 이미 있어(경합) 쓰지 못하면 exists이고 태그를 비우지 않는다', async () => {
        const h = harness({ save: false });

        const result = await runIssueExplainers(h.deps, options());

        expect(result).toMatchObject({ results: [{ outcome: 'exists' }] });
        expect(h.revalidateIssue).not.toHaveBeenCalled();
        expect(h.enqueueIndexNow).not.toHaveBeenCalled();
    });

    it('저장이 던지면 save_failed로 돌려주고 태그를 비우지 않으며 운영자에게 한 번 알린다', async () => {
        const h = harness();
        h.saveExplainerResult.mockRejectedValue(new Error('db down'));
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

        const result = await runIssueExplainers(h.deps, options());

        expect(result).toMatchObject({ results: [{ outcome: 'save_failed' }] });
        expect(h.revalidateIssue).not.toHaveBeenCalled();
        expect(h.notify).toHaveBeenCalledTimes(1);
        expect(h.notify.mock.lastCall?.[0].subject).toContain(
            '저장하지 못했어요'
        );
        expect(spy).toHaveBeenCalledWith(
            '[issue-explainer] save failed:',
            expect.anything()
        );
        spy.mockRestore();
    });

    it('거절 기록을 저장하다 실패해도 save_failed다', async () => {
        const h = harness({
            result: verifiedResult({ status: 'rejected', draft: null }),
        });
        h.saveExplainerResult.mockRejectedValue(new Error('db down'));
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

        const result = await runIssueExplainers(h.deps, options());

        expect(result).toMatchObject({ results: [{ outcome: 'save_failed' }] });
        expect(h.notify).toHaveBeenCalledTimes(1);
        spy.mockRestore();
    });

    it('데드라인이 지났으면 아무것도 읽지 않는다', async () => {
        const h = harness();

        const result = await runIssueExplainers(
            h.deps,
            options({ isDeadlineReached: () => true })
        );

        expect(result).toEqual({ status: 'skipped', reason: 'deadline' });
        expect(h.listNeedingExplainer).not.toHaveBeenCalled();
    });

    it('시도 간격이 지나지 않은 이슈와 다른 주제는 후보에서 거른다', async () => {
        const recent = issueRecord({
            topic: 'market_structure',
            verification: {
                verdict: 'pass',
                reasons: [],
                briefVerified: true,
                explainerAttempt: {
                    attempts: 1,
                    lastAttemptAt: new Date(
                        NOW.getTime() - 60_000
                    ).toISOString(),
                    outcome: 'rejected',
                },
            },
        });
        const h = harness({ issues: [recent] });

        const result = await runIssueExplainers(h.deps, options());

        expect(result).toEqual({ status: 'skipped', reason: 'no_issue' });
        expect(h.listIssueArticles).not.toHaveBeenCalled();
    });

    it('한 번에 한 이슈만 쓴다', async () => {
        const second = issueRecord({
            id: '3f1c2b7a-9d54-4e0a-b6a1-6c1d2f8e9a02',
            slug: 'other-20261210',
            topic: 'monetary_policy',
            verification: { verdict: 'pass', reasons: [], briefVerified: true },
        });
        const h = harness({ issues: [STRUCTURE(), second] });

        const result = await runIssueExplainers(h.deps, options());

        expect(result).toMatchObject({ results: [{}] });
        expect(h.run).toHaveBeenCalledTimes(1);
    });
});
