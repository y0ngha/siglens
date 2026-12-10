import type { RunMarketIssueBriefResult } from '@y0ngha/siglens-core';
import {
    ISSUE_SLUG,
    issueRecord,
    timelineArticles,
    unbriefedIssueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import type { MarketIssueRecord } from '@/entities/market-issue/model';
import { MARKET_ISSUE_INDEXNOW_DELAY_MS } from '@/shared/config/marketIssues';
import { defined } from '@/shared/test-utils/defined';
import { runIssueBriefs } from '../runIssueBriefs';
import type { IssuesDeps } from '../types';
import {
    PUBLISHED_BRIEF,
    idleBriefDeps,
    idleBriefRepo,
} from './issueBriefFakes';

/** 평일 12:00 UTC: DeepSeek 피크(01:00~04:05, 06:00~10:05) 밖이다. */
const OFF_PEAK = new Date('2026-12-10T12:00:00Z');
/** 평일 07:00 UTC: 피크 안이다. */
const PEAK = new Date('2026-12-10T07:00:00Z');

const REJECTED: RunMarketIssueBriefResult = {
    ...PUBLISHED_BRIEF,
    status: 'rejected',
    brief: null,
    verification: {
        attempts: [
            {
                brief: PUBLISHED_BRIEF.brief,
                check: {
                    ok: false,
                    issues: [
                        {
                            where: 'summary',
                            kind: 'number',
                            excerpt: '3.2%',
                            reason: '입력에 없는 숫자예요.',
                        },
                    ],
                },
                review: null,
            },
        ],
    },
};

interface Options {
    needing?: MarketIssueRecord[];
    articles?: ReturnType<typeof timelineArticles>;
    run?: IssuesDeps['brief']['run'];
}

function makeDeps(options: Options = {}) {
    const brief = idleBriefDeps();
    if (options.run !== undefined) brief.run = options.run;
    const repo = {
        ...idleBriefRepo(),
        listNeedingBrief: vi.fn(async () => options.needing ?? []),
        listIssueArticles: vi.fn(
            async () => options.articles ?? timelineArticles(5)
        ),
    };
    const issues = { brief, repo } as unknown as IssuesDeps;
    return { deps: { issues }, brief, repo };
}

const issue = (slug: string, id = slug) => unbriefedIssueRecord({ slug, id });

const run = (
    deps: ReturnType<typeof makeDeps>['deps'],
    now = OFF_PEAK,
    hardDeadline = () => false,
    canStartCall?: () => boolean
) => runIssueBriefs(deps, now, hardDeadline, canStartCall);

describe('runIssueBriefs', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => vi.restoreAllMocks());

    describe('예산', () => {
        const three = () => [issue('a-1'), issue('b-2'), issue('c-3')];

        it('피크 밖에서는 한 tick에 2건까지만 쓴다', async () => {
            const { deps, brief } = makeDeps({ needing: three() });

            const summary = await run(deps, OFF_PEAK);

            expect(brief.run).toHaveBeenCalledTimes(2);
            expect(summary).toMatchObject({ budget: 2, attempted: 2 });
        });

        it('DeepSeek 피크에서는 1건이다', async () => {
            const { deps, brief } = makeDeps({ needing: three() });

            const summary = await run(deps, PEAK);

            expect(brief.run).toHaveBeenCalledTimes(1);
            expect(summary).toMatchObject({ budget: 1, attempted: 1 });
        });

        it('첫 보도가 빠른 순(저장소가 준 순서)으로 쓴다', async () => {
            const { deps, brief } = makeDeps({ needing: three() });

            await run(deps);

            expect(brief.revalidateIssue).toHaveBeenCalledTimes(2);
            expect(vi.mocked(brief.revalidateIssue).mock.calls).toEqual([
                ['a-1'],
                ['b-2'],
            ]);
        });

        it('시도할 차례가 아닌 이슈는 예산을 쓰지 않고 건너뛴다', async () => {
            const waiting = unbriefedIssueRecord({
                slug: 'waiting-1',
                id: 'waiting-1',
                verification: {
                    verdict: 'pass',
                    reasons: [],
                    briefVerified: false,
                    brief: {
                        rejections: 1,
                        // OFF_PEAK 10분 전: 간격(30분) 안이다.
                        lastAttemptAt: '2026-12-10T11:50:00.000Z',
                        promptVersions: null,
                        problems: [],
                    },
                },
            });
            const { deps, brief } = makeDeps({
                needing: [waiting, issue('a-1'), issue('b-2')],
            });

            const summary = await run(deps);

            expect(summary.attempted).toBe(2);
            expect(
                vi.mocked(brief.revalidateIssue).mock.calls.map(c => c[0])
            ).toEqual(['a-1', 'b-2']);
        });

        it('쓸 이슈가 없으면 번역자도 모델도 부르지 않는다', async () => {
            const { deps, brief } = makeDeps({ needing: [] });

            const summary = await run(deps);

            expect(brief.loadLabels).not.toHaveBeenCalled();
            expect(brief.run).not.toHaveBeenCalled();
            expect(summary).toMatchObject({ attempted: 0, verified: 0 });
        });

        it('하드 마감이 지났으면 새 호출을 시작하지 않는다', async () => {
            const { deps, brief } = makeDeps({ needing: three() });

            const summary = await run(deps, OFF_PEAK, () => true);

            expect(brief.run).not.toHaveBeenCalled();
            expect(summary.attempted).toBe(0);
        });
    });

    describe('락 만료 게이트', () => {
        it('호출을 시작할 수 없으면(락 안에 못 끝남) 모델을 부르지 않는다', async () => {
            const { deps, brief } = makeDeps({
                needing: [issue('a-1'), issue('b-2')],
            });

            const summary = await run(
                deps,
                OFF_PEAK,
                () => false,
                () => false
            );

            expect(brief.run).not.toHaveBeenCalled();
            expect(summary.attempted).toBe(0);
        });

        it('첫 호출 뒤에 게이트가 닫히면 두 번째 호출은 시작하지 않는다', async () => {
            const { deps, brief } = makeDeps({
                needing: [issue('a-1'), issue('b-2')],
            });

            const summary = await run(
                deps,
                OFF_PEAK,
                () => false,
                () => vi.mocked(brief.run).mock.calls.length === 0
            );

            expect(brief.run).toHaveBeenCalledTimes(1);
            expect(summary.attempted).toBe(1);
        });
    });

    describe('검증된 브리프', () => {
        it('제목·요약·검증 기록을 저장하고 이슈 태그를 무효화한다', async () => {
            const target = issue('a-1', 'id-a');
            const { deps, repo, brief } = makeDeps({ needing: [target] });

            const summary = await run(deps);

            expect(repo.saveBrief).toHaveBeenCalledTimes(1);
            expect(repo.saveBrief).toHaveBeenCalledWith(
                'id-a',
                expect.objectContaining({
                    titleKo: '미국 도매물가 급등',
                    summaryKo: PUBLISHED_BRIEF.brief?.summary,
                    verification: expect.objectContaining({
                        briefVerified: true,
                        brief: expect.objectContaining({
                            rejections: 0,
                            problems: [],
                        }),
                    }),
                })
            );
            expect(brief.revalidateIssue).toHaveBeenCalledWith('a-1');
            expect(repo.saveBriefAttempt).not.toHaveBeenCalled();
            expect(summary).toMatchObject({
                verified: 1,
                rejected: 0,
                failed: 0,
            });
        });

        it('모델 입력은 표시용 문자열이다: 반응은 한 줄 문구, 기사는 id·매체·제목·요약', async () => {
            const { deps, brief } = makeDeps({
                needing: [issue('a-1')],
                articles: timelineArticles(2),
            });

            await run(deps);

            const call = vi
                .mocked(brief.run)
                .mock.calls.find(
                    ([input]) => input.eventKey === 'us-ppi-2026-11'
                );
            const [input, options] = defined(call, 'brief.run call');
            expect(input.reactions).toContain(
                'S&P 500 선물 -0.9% (보도 1시간 뒤)'
            );
            expect(input.articles.map(a => a.id)).toEqual(['news-1', 'news-2']);
            expect(options.signal).toBeInstanceOf(AbortSignal);
        });

        it('색인 대상(매체 3곳, 기사 5건)이면 IndexNow 대기열에 15분 뒤로 넣는다', async () => {
            const { deps, brief } = makeDeps({
                needing: [
                    unbriefedIssueRecord({
                        slug: ISSUE_SLUG,
                        outletCount: 4,
                        articleCount: 7,
                    }),
                ],
            });

            const summary = await run(deps);

            expect(brief.enqueueIndexNow).toHaveBeenCalledWith(
                [
                    {
                        url: `https://siglens.io/market/issues/${ISSUE_SLUG}`,
                        notBeforeMs:
                            OFF_PEAK.getTime() + MARKET_ISSUE_INDEXNOW_DELAY_MS,
                    },
                ],
                OFF_PEAK
            );
            expect(summary.indexNowQueued).toBe(1);
        });

        it('색인 조건에 못 미치면(기사 4건) 태그는 무효화하지만 IndexNow는 보내지 않는다', async () => {
            const { deps, brief } = makeDeps({
                needing: [
                    unbriefedIssueRecord({
                        slug: 'thin-1',
                        outletCount: 3,
                        articleCount: 4,
                    }),
                ],
            });

            await run(deps);

            expect(brief.revalidateIssue).toHaveBeenCalledWith('thin-1');
            expect(brief.enqueueIndexNow).not.toHaveBeenCalled();
        });

        it('저장이 아무 행도 쓰지 못하면(이미 검증됨) 무효화도 IndexNow도 하지 않는다', async () => {
            const { deps, repo, brief } = makeDeps({ needing: [issue('a-1')] });
            vi.mocked(repo.saveBrief).mockResolvedValue(false);

            const summary = await run(deps);

            expect(brief.revalidateIssue).not.toHaveBeenCalled();
            expect(brief.enqueueIndexNow).not.toHaveBeenCalled();
            expect(summary.verified).toBe(0);
        });

        it('태그 무효화나 IndexNow가 던져도 저장된 브리프는 성공으로 센다', async () => {
            const { deps, brief } = makeDeps({
                needing: [
                    unbriefedIssueRecord({
                        slug: 'a-1',
                        outletCount: 5,
                        articleCount: 9,
                    }),
                ],
            });
            vi.mocked(brief.revalidateIssue).mockImplementation(() => {
                throw new Error('no store');
            });
            vi.mocked(brief.enqueueIndexNow).mockRejectedValue(
                new Error('redis')
            );

            const summary = await run(deps);

            expect(summary).toMatchObject({
                verified: 1,
                failed: 0,
                indexNowQueued: 0,
            });
        });
    });

    describe('fail-closed', () => {
        it('거절된 브리프는 저장하지 않고 시도 기록만 남긴다 — 이슈는 숨은 채다', async () => {
            const { deps, repo, brief } = makeDeps({
                needing: [issue('a-1', 'id-a')],
                run: vi.fn(async () => REJECTED),
            });

            const summary = await run(deps);

            expect(repo.saveBrief).not.toHaveBeenCalled();
            expect(brief.revalidateIssue).not.toHaveBeenCalled();
            expect(brief.enqueueIndexNow).not.toHaveBeenCalled();
            expect(repo.saveBriefAttempt).toHaveBeenCalledWith(
                'id-a',
                expect.objectContaining({
                    briefVerified: false,
                    brief: expect.objectContaining({
                        rejections: 1,
                        problems: ['number: 3.2%'],
                    }),
                })
            );
            expect(summary).toMatchObject({ rejected: 1, verified: 0 });
        });

        it('status가 published여도 브리프가 비어 있으면 저장하지 않는다', async () => {
            const { deps, repo } = makeDeps({
                needing: [issue('a-1')],
                run: vi.fn(async () => ({ ...PUBLISHED_BRIEF, brief: null })),
            });

            const summary = await run(deps);

            expect(repo.saveBrief).not.toHaveBeenCalled();
            expect(summary.rejected).toBe(1);
        });

        it('공급자 오류는 거절 횟수를 올리지 않고 시도 시각만 남긴다', async () => {
            const { deps, repo } = makeDeps({
                needing: [
                    unbriefedIssueRecord({
                        slug: 'a-1',
                        id: 'id-a',
                        verification: {
                            verdict: 'pass',
                            reasons: [],
                            briefVerified: false,
                            brief: {
                                rejections: 2,
                                lastAttemptAt: '2026-12-10T08:00:00.000Z',
                                promptVersions: null,
                                problems: [],
                            },
                        },
                    }),
                ],
                run: vi.fn(async () => {
                    throw new Error('DeepSeek 503');
                }),
            });

            const summary = await run(deps);

            expect(repo.saveBriefAttempt).toHaveBeenCalledWith(
                'id-a',
                expect.objectContaining({
                    brief: expect.objectContaining({
                        rejections: 2,
                        lastAttemptAt: OFF_PEAK.toISOString(),
                        problems: ['provider_error'],
                    }),
                })
            );
            expect(repo.saveBrief).not.toHaveBeenCalled();
            expect(summary).toMatchObject({ attempted: 1, failed: 1 });
        });

        it('한 이슈가 던져도 다음 이슈는 쓴다', async () => {
            const { deps, brief } = makeDeps({
                needing: [issue('a-1'), issue('b-2')],
            });
            vi.mocked(brief.run)
                .mockRejectedValueOnce(new Error('timeout'))
                .mockResolvedValueOnce(PUBLISHED_BRIEF);

            const summary = await run(deps);

            expect(summary).toMatchObject({
                attempted: 2,
                failed: 1,
                verified: 1,
            });
            expect(brief.revalidateIssue).toHaveBeenCalledWith('b-2');
        });

        it('시도 기록 저장이 던져도 처리는 이어진다(다음 tick이 다시 시도할 뿐이다)', async () => {
            const { deps, repo } = makeDeps({
                needing: [issue('a-1'), issue('b-2')],
                run: vi.fn(async () => {
                    throw new Error('503');
                }),
            });
            vi.mocked(repo.saveBriefAttempt).mockRejectedValue(new Error('db'));

            const summary = await run(deps);

            expect(summary).toMatchObject({ attempted: 2, failed: 2 });
        });

        it('기사가 하나도 이어지지 않은 이슈는 모델을 부르지 않고 예산도 쓰지 않는다', async () => {
            const { deps, brief } = makeDeps({
                needing: [issue('a-1'), issue('b-2')],
                articles: [],
            });

            const summary = await run(deps);

            expect(brief.run).not.toHaveBeenCalled();
            expect(summary.attempted).toBe(0);
        });
    });

    it('이미 검증된 이슈가 저장소 결과에 섞여 와도 쓰지 않는다', async () => {
        const { deps, brief } = makeDeps({ needing: [issueRecord()] });

        await run(deps);

        expect(brief.run).not.toHaveBeenCalled();
    });
});
