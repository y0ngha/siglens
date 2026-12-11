import type { RunMarketIssueBriefResult } from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import {
    issueRecord,
    timelineArticles,
    unbriefedIssueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import { MS_PER_DAY } from '@/shared/config/time';
import { ISSUE_SIMILARITY_THRESHOLD } from '@/shared/lib/textSimilarity';
import { catalogTranslator } from '@/shared/test-utils/catalogTranslator';
import { defined } from '@/shared/test-utils/defined';
import {
    ISSUE_BRIEF_MAX_ARTICLES,
    ISSUE_BRIEF_MAX_PROVIDER_FAILURES,
    ISSUE_BRIEF_MAX_REJECTIONS,
    ISSUE_BRIEF_MAX_RETRY_GAP_MS,
    ISSUE_BRIEF_RETRY_GAP_MS,
    briefOutcome,
    briefRetryGapMs,
    buildIssueBriefInput,
    isBriefDue,
    providerFailureVerification,
} from '../lib/issueBrief';
import type { IssueLabelTranslator } from '../lib/issueReactionLabels';

const t = catalogTranslator(
    'entities.market-issue.labels'
) as IssueLabelTranslator;
const NOW = new Date('2026-12-10T16:00:00Z');
const MIN = 60_000;

const briefState = (overrides: {
    rejections?: number;
    providerFailures?: number;
    lastAttemptAt?: string;
}) => ({
    rejections: 0,
    lastAttemptAt: '2026-12-10T10:00:00.000Z',
    promptVersions: null,
    problems: [],
    ...overrides,
});

const PUBLISHED: RunMarketIssueBriefResult = {
    status: 'published',
    brief: {
        title: '미국 도매물가 급등',
        summary:
            '10월 도매물가가 시장 예상보다 크게 올랐어요.\n발표 뒤 지수 선물은 -0.9% 움직였어요.',
        sourceIds: ['news-1'],
    },
    verification: { attempts: [] },
    model: 'deepseek-v4.1-pro',
    promptVersions: { write: '2026-12-10.1', review: '2026-12-10.2' },
};

describe('isBriefDue', () => {
    it('발행됐고 브리프가 없으면 쓴다', () => {
        expect(isBriefDue(unbriefedIssueRecord(), NOW)).toBe(true);
    });

    it('이미 검증된 이슈는 다시 쓰지 않는다', () => {
        expect(isBriefDue(issueRecord(), NOW)).toBe(false);
    });

    it.each(['candidate', 'retired'] as const)(
        '%s 이슈는 쓰지 않는다',
        status => {
            expect(isBriefDue(unbriefedIssueRecord({ status }), NOW)).toBe(
                false
            );
        }
    );

    it('주제가 other인 이슈는 core가 받지 못하니 쓰지 않는다', () => {
        expect(isBriefDue(unbriefedIssueRecord({ topic: 'other' }), NOW)).toBe(
            false
        );
    });

    it('마지막 시도 뒤 30분이 지나야 다시 쓴다(경계)', () => {
        const at = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
        const issue = (lastAttemptAt: string) =>
            unbriefedIssueRecord({
                verification: {
                    verdict: 'pass',
                    reasons: [],
                    briefVerified: false,
                    brief: briefState({ rejections: 1, lastAttemptAt }),
                },
            });

        expect(isBriefDue(issue(at(ISSUE_BRIEF_RETRY_GAP_MS - MIN)), NOW)).toBe(
            false
        );
        expect(isBriefDue(issue(at(ISSUE_BRIEF_RETRY_GAP_MS)), NOW)).toBe(true);
    });

    it('거절이 상한(3회)에 닿으면 더 쓰지 않는다', () => {
        const issue = (rejections: number) =>
            unbriefedIssueRecord({
                verification: {
                    verdict: 'pass',
                    reasons: [],
                    briefVerified: false,
                    brief: briefState({ rejections }),
                },
            });

        expect(isBriefDue(issue(ISSUE_BRIEF_MAX_REJECTIONS - 1), NOW)).toBe(
            true
        );
        expect(isBriefDue(issue(ISSUE_BRIEF_MAX_REJECTIONS), NOW)).toBe(false);
    });

    describe('공급자 오류 백오프와 상한', () => {
        const at = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
        const issue = (providerFailures: number, lastAttemptAt: string) =>
            unbriefedIssueRecord({
                verification: {
                    verdict: 'pass',
                    reasons: [],
                    briefVerified: false,
                    brief: briefState({ providerFailures, lastAttemptAt }),
                },
            });

        it('간격은 30분 · 2^n이고 6시간에서 멈춘다', () => {
            expect([0, 1, 2, 3, 4, 5].map(briefRetryGapMs)).toEqual([
                30 * MIN,
                60 * MIN,
                120 * MIN,
                240 * MIN,
                ISSUE_BRIEF_MAX_RETRY_GAP_MS,
                ISSUE_BRIEF_MAX_RETRY_GAP_MS,
            ]);
            expect(ISSUE_BRIEF_MAX_RETRY_GAP_MS).toBe(360 * MIN);
        });

        it('오류가 쌓일수록 더 오래 기다린다(경계)', () => {
            const gap = briefRetryGapMs(2);

            expect(isBriefDue(issue(2, at(gap - MIN)), NOW)).toBe(false);
            expect(isBriefDue(issue(2, at(gap)), NOW)).toBe(true);
            // 오류 0회 기준의 30분으로는 아직 이르다.
            expect(
                isBriefDue(issue(2, at(ISSUE_BRIEF_RETRY_GAP_MS)), NOW)
            ).toBe(false);
        });

        it('공급자 오류가 6회에 닿으면 시간이 아무리 지나도 더 쓰지 않는다', () => {
            const long = at(30 * MS_PER_DAY);

            expect(
                isBriefDue(
                    issue(ISSUE_BRIEF_MAX_PROVIDER_FAILURES - 1, long),
                    NOW
                )
            ).toBe(true);
            expect(
                isBriefDue(issue(ISSUE_BRIEF_MAX_PROVIDER_FAILURES, long), NOW)
            ).toBe(false);
            expect(ISSUE_BRIEF_MAX_PROVIDER_FAILURES).toBe(6);
        });

        it('거절 횟수와 따로 센다: 거절 0회여도 공급자 오류 상한이면 멈춘다', () => {
            const stopped = unbriefedIssueRecord({
                verification: {
                    verdict: 'pass',
                    reasons: [],
                    briefVerified: false,
                    brief: briefState({
                        rejections: 0,
                        providerFailures: ISSUE_BRIEF_MAX_PROVIDER_FAILURES,
                        lastAttemptAt: at(7 * MS_PER_DAY),
                    }),
                },
            });

            expect(isBriefDue(stopped, NOW)).toBe(false);
        });
    });
});

describe('buildIssueBriefInput', () => {
    it('표시용 문자열만 담는다: 반응은 한 줄 문구, 첫 보도는 한국 시각 라벨', () => {
        const input = buildIssueBriefInput(
            unbriefedIssueRecord(),
            timelineArticles(3),
            t
        );

        expect(input).toMatchObject({
            topic: 'macro_surprise',
            stage: 'start',
            titleKo: '미국 도매물가 급등',
            eventKey: 'us-ppi-2026-11',
            // 2026-12-10T13:20Z = 한국 22시 20분
            firstSeenLabel: '12월 10일 오후 10시',
            reactions: [
                'S&P 500 선물 -0.9% (보도 1시간 뒤)',
                'VIX +11.0% (보도 1시간 뒤)',
                '미국 10년물 금리 +8bp (보도 1시간 뒤)',
            ],
        });
        expect(input?.market).toBe('us');
        expect(input?.articles[0]).toEqual({
            id: 'news-1',
            publisher: 'CNBC Television',
            title: '도매 물가 관련 기사 제목 1번',
            summary: '기사 1번의 요약이에요.',
        });
    });

    it('시장을 core에 넘기고, 모르는 값은 미국으로 둔다', () => {
        const build = (market: string) =>
            buildIssueBriefInput(
                { ...unbriefedIssueRecord(), market },
                timelineArticles(1),
                t
            )?.market;

        expect(build('kr')).toBe('kr');
        expect(build('jp')).toBe('us');
    });

    it('기사가 상한을 넘으면 처음과 마지막 쪽을 절반씩 남긴다', () => {
        const input = buildIssueBriefInput(
            unbriefedIssueRecord(),
            timelineArticles(30),
            t
        );

        const ids = input?.articles.map(article => article.id) ?? [];
        expect(ids).toHaveLength(ISSUE_BRIEF_MAX_ARTICLES);
        expect(ids.slice(0, 6)).toEqual([
            'news-1',
            'news-2',
            'news-3',
            'news-4',
            'news-5',
            'news-6',
        ]);
        expect(ids.slice(-6)).toEqual([
            'news-25',
            'news-26',
            'news-27',
            'news-28',
            'news-29',
            'news-30',
        ]);
    });

    it('요약이 없는 기사는 빈 문자열로 넘긴다', () => {
        const [first] = timelineArticles(1);
        const input = buildIssueBriefInput(
            unbriefedIssueRecord(),
            [{ ...defined(first, 'article'), summaryKo: null }],
            t
        );

        expect(input?.articles[0]?.summary).toBe('');
    });

    it('주제가 other면 입력을 만들지 않는다', () => {
        expect(
            buildIssueBriefInput(
                unbriefedIssueRecord({ topic: 'other' }),
                timelineArticles(3),
                t
            )
        ).toBeNull();
    });
});

describe('briefOutcome', () => {
    it('검증을 통과하면 제목·요약·검증 기록·색인 대상 여부를 돌려준다', () => {
        const outcome = briefOutcome(
            unbriefedIssueRecord({ outletCount: 4, articleCount: 7 }),
            PUBLISHED,
            NOW
        );

        expect(outcome.kind).toBe('verified');
        if (outcome.kind !== 'verified') return;
        expect(outcome.save).toMatchObject({
            titleKo: '미국 도매물가 급등',
            summaryKo: PUBLISHED.brief?.summary,
            indexable: true,
        });
        expect(outcome.save.verification).toMatchObject({
            verdict: 'pass',
            briefVerified: true,
            peak: 1.27,
            brief: {
                rejections: 0,
                lastAttemptAt: NOW.toISOString(),
                promptVersions: '2026-12-10.1/2026-12-10.2',
                problems: [],
            },
        });
    });

    describe('한국 투자자에게 주는 의미', () => {
        const withImplication = (value: string | undefined) => ({
            ...PUBLISHED,
            brief: { ...defined(PUBLISHED.brief), koreaImplication: value },
        });
        const verified = (
            issue: ReturnType<typeof unbriefedIssueRecord>,
            result: RunMarketIssueBriefResult
        ) => {
            const outcome = briefOutcome(issue, result, NOW);
            if (outcome.kind !== 'verified') throw new Error('not verified');
            return outcome.save.verification;
        };

        it('브리프에 값이 있으면 검증 기록에 앞뒤 공백 없이 담는다', () => {
            const verification = verified(
                unbriefedIssueRecord(),
                withImplication('  원/달러 환율에 부담이 될 수 있어요.  ')
            );

            expect(verification.koreaImplication).toBe(
                '원/달러 환율에 부담이 될 수 있어요.'
            );
        });

        it('값이 없거나 공백뿐이면 키를 만들지 않는다', () => {
            const none = verified(unbriefedIssueRecord(), PUBLISHED);
            const blank = verified(
                unbriefedIssueRecord(),
                withImplication('   ')
            );

            expect('koreaImplication' in none).toBe(false);
            expect('koreaImplication' in blank).toBe(false);
        });

        it('다시 쓴 브리프에 값이 없으면 지난번 값을 지운다', () => {
            const issue = unbriefedIssueRecord();
            const stale = {
                ...issue,
                verification: {
                    ...issue.verification,
                    koreaImplication: '지난번 문장',
                },
            };

            expect('koreaImplication' in verified(stale, PUBLISHED)).toBe(
                false
            );
        });
    });

    describe('SEO 자가 점검(spec §14-5)', () => {
        const verify = (
            result: RunMarketIssueBriefResult,
            recentSummaries: readonly string[] = []
        ) => {
            const outcome = briefOutcome(
                unbriefedIssueRecord({ outletCount: 4, articleCount: 7 }),
                result,
                NOW,
                recentSummaries
            );
            if (outcome.kind !== 'verified') throw new Error('not verified');
            return outcome.save;
        };

        it('통과하면 이유 없이 기록하고 색인 대상이다', () => {
            const save = verify(PUBLISHED);

            expect({
                indexable: save.indexable,
                seo: save.verification.seo,
            }).toEqual({
                indexable: true,
                seo: { reasons: [], similarity: null },
            });
        });

        it('요약이 너무 짧으면 noindex이고 이유를 남긴다', () => {
            const save = verify({
                ...PUBLISHED,
                brief: {
                    title: '미국 도매물가 급등',
                    summary: '물가가 올랐어요.',
                    sourceIds: ['news-1'],
                },
            });

            expect({
                indexable: save.indexable,
                reasons: save.verification.seo?.reasons,
            }).toEqual({
                indexable: false,
                reasons: ['description_length'],
            });
        });

        it('제목이 이슈 범위를 벗어나면 noindex다', () => {
            const save = verify({
                ...PUBLISHED,
                brief: {
                    title: '급등',
                    summary: PUBLISHED.brief?.summary ?? '',
                    sourceIds: ['news-1'],
                },
            });

            expect(save.verification.seo?.reasons).toEqual(['title_length']);
        });

        it('직전 이슈 요약과 같은 틀이면(유사도 0.8 이상) noindex이고 유사도를 기록한다', () => {
            const summary = PUBLISHED.brief?.summary ?? '';

            const save = verify(PUBLISHED, [summary]);

            expect({
                indexable: save.indexable,
                reasons: save.verification.seo?.reasons,
                similarity: save.verification.seo?.similarity,
            }).toEqual({
                indexable: false,
                reasons: ['too_similar'],
                similarity: 1,
            });
        });

        it('이슈 기준은 시장 글 기준(0.6)보다 높다: 0.6 이상 0.8 미만은 통과한다', () => {
            const summary = PUBLISHED.brief?.summary ?? '';

            const save = verify(PUBLISHED, [`${summary} 추가 문장이에요.`]);

            const similarity = save.verification.seo?.similarity ?? 0;
            expect({
                band:
                    similarity >= 0.6 &&
                    similarity < ISSUE_SIMILARITY_THRESHOLD,
                indexable: save.indexable,
                reasons: save.verification.seo?.reasons,
            }).toEqual({ band: true, indexable: true, reasons: [] });
        });

        it('다시 쓸 때마다 SEO 점검을 새로 계산한다: 앞서 기록된 too_similar가 남지 않는다', () => {
            const issue = unbriefedIssueRecord({
                outletCount: 4,
                articleCount: 7,
            });
            const stale = {
                ...issue,
                verification: {
                    ...issue.verification,
                    seo: { reasons: ['too_similar'], similarity: 1 },
                },
            };

            const outcome = briefOutcome(stale, PUBLISHED, NOW, [
                '연준이 기준금리를 동결했고 점도표에서 연내 인하 횟수가 줄었어요.',
            ]);

            if (outcome.kind !== 'verified') throw new Error('not verified');
            expect({
                indexable: outcome.save.indexable,
                reasons: outcome.save.verification.seo?.reasons,
            }).toEqual({ indexable: true, reasons: [] });
        });

        it('전혀 다른 직전 요약이면 통과하고 유사도를 남긴다', () => {
            const save = verify(PUBLISHED, [
                '연준이 기준금리를 동결했고 점도표에서 연내 인하 횟수가 줄었어요.',
            ]);

            expect(save.indexable).toBe(true);
            expect(save.verification.seo?.similarity).toBeLessThan(0.6);
        });
    });

    it('기사가 모자라면 검증돼도 색인 대상이 아니다(화면에는 올라간다)', () => {
        const outcome = briefOutcome(
            unbriefedIssueRecord({ outletCount: 3, articleCount: 4 }),
            PUBLISHED,
            NOW
        );

        expect(outcome.kind === 'verified' && outcome.save.indexable).toBe(
            false
        );
    });

    it('rejected는 브리프가 있어도 거절이다 — 검증 표식을 올리지 않는다(fail-closed)', () => {
        const outcome = briefOutcome(
            unbriefedIssueRecord(),
            {
                ...PUBLISHED,
                status: 'rejected',
                verification: {
                    attempts: [
                        {
                            brief: PUBLISHED.brief,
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
            },
            NOW
        );

        expect(outcome.kind).toBe('rejected');
        if (outcome.kind !== 'rejected') return;
        expect(outcome.verification.briefVerified).toBe(false);
        expect(outcome.verification.brief).toMatchObject({
            rejections: 1,
            lastAttemptAt: NOW.toISOString(),
            problems: ['number: 3.2%'],
        });
    });

    it('published라고 해도 브리프가 null이면 거절이다', () => {
        const outcome = briefOutcome(
            unbriefedIssueRecord(),
            { ...PUBLISHED, brief: null },
            NOW
        );

        expect(outcome.kind).toBe('rejected');
    });

    it('이전 거절 횟수 위에 쌓는다', () => {
        const prior = unbriefedIssueRecord({
            verification: {
                verdict: 'pass',
                reasons: [],
                briefVerified: false,
                brief: briefState({ rejections: 2 }),
            },
        });

        const outcome = briefOutcome(
            prior,
            { ...PUBLISHED, status: 'rejected', brief: null },
            NOW
        );

        expect(
            outcome.kind === 'rejected' &&
                outcome.verification.brief?.rejections
        ).toBe(3);
    });

    it('초안이 없는 시도는 읽을 수 없는 초안으로 남긴다', () => {
        const outcome = briefOutcome(
            unbriefedIssueRecord(),
            {
                ...PUBLISHED,
                status: 'rejected',
                brief: null,
                verification: {
                    attempts: [{ brief: null, check: null, review: null }],
                },
            },
            NOW
        );

        expect(
            outcome.kind === 'rejected' && outcome.verification.brief?.problems
        ).toEqual(['unreadable_draft']);
    });
});

describe('providerFailureVerification', () => {
    it('거절 횟수를 올리지 않고 마지막 시도 시각만 갱신한다', () => {
        const issue = unbriefedIssueRecord({
            verification: {
                verdict: 'pass',
                reasons: [],
                briefVerified: false,
                brief: briefState({ rejections: 2 }),
            },
        });

        const next = providerFailureVerification(issue, NOW);

        expect(next.briefVerified).toBe(false);
        expect(next.brief).toMatchObject({
            rejections: 2,
            providerFailures: 1,
            lastAttemptAt: NOW.toISOString(),
            problems: ['provider_error'],
        });
    });

    it('연속 오류는 누적해서 센다', () => {
        const issue = unbriefedIssueRecord({
            verification: {
                verdict: 'pass',
                reasons: [],
                briefVerified: false,
                brief: briefState({ providerFailures: 4 }),
            },
        });

        expect(
            providerFailureVerification(issue, NOW).brief?.providerFailures
        ).toBe(5);
    });

    it('모델이 답하면(거절) 공급자 오류 횟수는 0으로 돌아간다', () => {
        const issue = unbriefedIssueRecord({
            verification: {
                verdict: 'pass',
                reasons: [],
                briefVerified: false,
                brief: briefState({ providerFailures: 4 }),
            },
        });

        const outcome = briefOutcome(
            issue,
            { ...PUBLISHED, status: 'rejected', brief: null },
            NOW
        );

        expect(
            outcome.kind === 'rejected' &&
                outcome.verification.brief?.providerFailures
        ).toBeUndefined();
    });
});
