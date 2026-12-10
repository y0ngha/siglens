import { describe, expect, it } from 'vitest';
import { publishResults, readPriorState } from '../publish.mjs';
import {
    buildMarker,
    commentBody,
    encodeCheckpoint,
    parseMarker,
    readReviewState,
    SUMMARY_MARKER,
} from '../reviewComments.mjs';

const HEAD = 'a'.repeat(40);
const OLD_HEAD = 'c'.repeat(40);
const BASE = 'b'.repeat(40);
const BOT = 'github-actions[bot]';
const ctx = {
    owner: 'o',
    repo: 'r',
    prNumber: 7,
    headSha: HEAD,
    mergeBaseSha: BASE,
};

interface FakeOptions {
    prHead?: string;
    issueComments?: { id: number; body: string; user: { login: string } }[];
    reviewComments?: {
        id: number;
        body: string;
        user: { login: string };
        path: string;
    }[];
    createReviewError?: Error;
    compareMergeBase?: string | Error;
}

/** Octokit 중 쓰는 부분만 흉내 낸다. paginate는 넘겨 준 목록 메서드의 데이터를 그대로 돌려준다. */
function fakeGithub(options: FakeOptions = {}) {
    const calls = {
        createReview: [] as Record<string, unknown>[],
        updateReviewComment: [] as Record<string, unknown>[],
        createComment: [] as Record<string, unknown>[],
        updateComment: [] as Record<string, unknown>[],
    };
    const listIssue = () => 'issues';
    const listReview = () => 'reviews';
    const github = {
        paginate: async (fn: () => string) =>
            fn() === 'issues'
                ? (options.issueComments ?? [])
                : (options.reviewComments ?? []),
        rest: {
            pulls: {
                get: async () => ({
                    data: { head: { sha: options.prHead ?? HEAD } },
                }),
                listReviewComments: listReview,
                createReview: async (params: Record<string, unknown>) => {
                    if (options.createReviewError)
                        throw options.createReviewError;
                    calls.createReview.push(params);
                },
                updateReviewComment: async (
                    params: Record<string, unknown>
                ) => {
                    calls.updateReviewComment.push(params);
                },
            },
            issues: {
                listComments: listIssue,
                createComment: async (params: Record<string, unknown>) => {
                    calls.createComment.push(params);
                },
                updateComment: async (params: Record<string, unknown>) => {
                    calls.updateComment.push(params);
                },
            },
            repos: {
                compareCommitsWithBasehead: async () => {
                    if (options.compareMergeBase instanceof Error)
                        throw options.compareMergeBase;
                    return {
                        data: {
                            merge_base_commit: {
                                sha: options.compareMergeBase ?? OLD_HEAD,
                            },
                        },
                    };
                },
            },
        },
    };
    return { github, calls };
}

const survivor = {
    file: 'src/a.ts',
    line: 4,
    mutatorName: 'EqualityOperator',
    replacement: 'a <= b',
    original: 'a < b',
    fingerprint: 'fp1',
    sameLine: [],
};

const payload = (overrides = {}) => ({
    survivors: [survivor],
    killedFingerprints: [],
    survivedFingerprints: ['fp1'],
    survivedFiles: ['src/a.ts'],
    counts: {
        files: 1,
        total: 2,
        killed: 1,
        timeout: 0,
        survived: 1,
        noCoverage: 0,
        errors: 0,
        ignoredByRule: 0,
        ignoredByExcluded: 0,
        ignoredStatic: 0,
        ignoredOther: 0,
        survivedLines: 1,
        commentCap: 7,
    },
    noCoverageLines: [],
    errorFiles: [],
    checkedFiles: ['src/a.ts'],
    extras: { durationSec: 3 },
    scope: { mode: 'full', files: ['src/a.ts'], obsoleteFiles: [] },
    ...overrides,
});

const summaryComment = (survivorFiles: string[], head = OLD_HEAD) => ({
    id: 90,
    user: { login: BOT },
    body: `${SUMMARY_MARKER}\n이전\n${encodeCheckpoint({ head, base: BASE, survivorFiles })}`,
});

describe('publishResults', () => {
    it('PR head가 바뀌었으면 아무것도 올리지 않는다', async () => {
        const { github, calls } = fakeGithub({ prHead: 'f'.repeat(40) });
        const result = await publishResults(github, ctx, payload());
        expect(result).toEqual({ posted: false, reason: 'head-moved' });
        expect(calls.createReview).toEqual([]);
        expect(calls.createComment).toEqual([]);
    });

    it('새 생존 변형은 한 번의 COMMENT 리뷰로 줄 코멘트를 달고 요약을 새로 만든다', async () => {
        const { github, calls } = fakeGithub();
        const result = await publishResults(github, ctx, payload());
        expect(result).toMatchObject({ posted: true, created: 1, updated: 0 });
        expect(calls.createReview).toHaveLength(1);
        const review = calls.createReview[0] as {
            commit_id: string;
            event: string;
            comments: {
                path: string;
                line: number;
                side: string;
                body: string;
            }[];
        };
        expect(review).toMatchObject({ commit_id: HEAD, event: 'COMMENT' });
        expect(review.comments).toHaveLength(1);
        expect(review.comments[0]).toMatchObject({
            path: 'src/a.ts',
            line: 4,
            side: 'RIGHT',
        });
        expect(parseMarker(review.comments[0].body)?.fingerprint).toBe('fp1');
        expect(calls.createComment).toHaveLength(1);
        expect(calls.updateComment).toEqual([]);
    });

    it('요약에는 요약 마커와 이번 head, base를 담은 체크포인트가 붙는다', async () => {
        const { github, calls } = fakeGithub();
        await publishResults(github, ctx, payload());
        const { body } = calls.createComment[0] as { body: string };
        expect(body.startsWith(SUMMARY_MARKER)).toBe(true);
        expect(body).toContain(`head=${HEAD} base=${BASE}`);
    });

    it('이미 있는 요약 코멘트는 새로 만들지 않고 고쳐 쓴다', async () => {
        const { github, calls } = fakeGithub({
            issueComments: [summaryComment([])],
        });
        await publishResults(github, ctx, payload());
        expect(calls.createComment).toEqual([]);
        expect(calls.updateComment).toHaveLength(1);
        expect(
            (calls.updateComment[0] as { comment_id: number }).comment_id
        ).toBe(90);
    });

    it('신뢰하지 않는 작성자의 요약은 자기 것으로 보지 않는다', async () => {
        const forged = { ...summaryComment([]), user: { login: 'mallory' } };
        const { github, calls } = fakeGithub({ issueComments: [forged] });
        await publishResults(github, ctx, payload());
        expect(calls.createComment).toHaveLength(1);
        expect(calls.updateComment).toEqual([]);
    });

    it('이미 같은 지문의 코멘트가 있으면 중복해서 달지 않는다', async () => {
        const { github, calls } = fakeGithub({
            reviewComments: [
                {
                    id: 5,
                    body: commentBody(survivor),
                    user: { login: BOT },
                    path: 'src/a.ts',
                },
            ],
        });
        const result = await publishResults(github, ctx, payload());
        expect(result).toMatchObject({ created: 0, updated: 0 });
        expect(calls.createReview).toEqual([]);
    });

    it('이번에 잡힌 변형의 이전 코멘트는 자기 코멘트를 killed로 고친다', async () => {
        const { github, calls } = fakeGithub({
            reviewComments: [
                {
                    id: 5,
                    body: commentBody(survivor),
                    user: { login: BOT },
                    path: 'src/a.ts',
                },
            ],
        });
        await publishResults(
            github,
            ctx,
            payload({
                survivors: [],
                survivedFingerprints: [],
                survivedFiles: [],
                killedFingerprints: ['fp1'],
                counts: { ...payload().counts, survived: 0, killed: 2 },
            })
        );
        expect(calls.updateReviewComment).toHaveLength(1);
        const update = calls.updateReviewComment[0] as {
            comment_id: number;
            body: string;
        };
        expect(update.comment_id).toBe(5);
        expect(parseMarker(update.body)?.status).toBe('killed');
    });

    it('건너뜀이나 오류 실행은 기존 코멘트를 gone으로 바꾸지 않는다', async () => {
        const { github, calls } = fakeGithub({
            reviewComments: [
                {
                    id: 5,
                    body: commentBody(survivor),
                    user: { login: BOT },
                    path: 'src/a.ts',
                },
            ],
        });
        await publishResults(github, ctx, {
            survivors: [],
            killedFingerprints: [],
            counts: null,
            extras: { error: 'boom', durationSec: 1 },
        });
        expect(calls.updateReviewComment).toEqual([]);
        expect(calls.createReview).toEqual([]);
        const { body } = calls.createComment[0] as { body: string };
        expect(body).toContain('boom');
        expect(body).not.toContain('mutation-review-checkpoint');
    });

    it('줄 코멘트 등록이 실패해도 요약은 올리고, 체크포인트는 새로 만들지 않는다', async () => {
        const { github, calls } = fakeGithub({
            createReviewError: new Error('Unprocessable Entity'),
        });
        await publishResults(github, ctx, payload());
        const { body } = calls.createComment[0] as { body: string };
        expect(body).toContain(
            '줄 코멘트를 달지 못했어요. (Unprocessable Entity)'
        );
        expect(body).not.toContain('mutation-review-checkpoint');
    });

    it('줄 코멘트 등록이 실패하면 이전 체크포인트는 그대로 유지한다', async () => {
        const { github, calls } = fakeGithub({
            createReviewError: new Error('422'),
            issueComments: [summaryComment(['src/old.ts'])],
        });
        await publishResults(github, ctx, payload());
        const { body } = calls.updateComment[0] as { body: string };
        expect(body).toContain(`head=${OLD_HEAD} base=${BASE}`);
    });

    it('체크포인트의 생존 파일 목록은 이번에 검사하지 않은 이전 파일을 이어받는다', async () => {
        const { github, calls } = fakeGithub({
            issueComments: [summaryComment(['src/other.ts'])],
        });
        await publishResults(github, ctx, payload());
        const { body } = calls.updateComment[0] as { body: string };
        const files = readReviewState([
            { user: { login: BOT }, body },
        ])?.survivorFiles;
        expect([...(files ?? [])].sort()).toEqual(['src/a.ts', 'src/other.ts']);
    });
});

describe('readPriorState', () => {
    const args = {
        owner: 'o',
        repo: 'r',
        prNumber: 7,
        mergeBaseSha: BASE,
        headSha: HEAD,
    };

    it('체크포인트가 없으면 증분 입력이 비어 있다', async () => {
        const { github } = fakeGithub();
        expect(await readPriorState(github, args)).toEqual({
            previous: null,
            survivorFiles: [],
        });
    });

    it('base가 같고 이전 head가 이번 head의 조상이면 previous로 쓴다', async () => {
        const { github } = fakeGithub({
            issueComments: [summaryComment(['src/a.ts'])],
            compareMergeBase: OLD_HEAD,
        });
        expect(await readPriorState(github, args)).toEqual({
            previous: OLD_HEAD,
            survivorFiles: ['src/a.ts'],
        });
    });

    it('force-push로 이전 head가 조상이 아니면 previous를 비운다', async () => {
        const { github } = fakeGithub({
            issueComments: [summaryComment([])],
            compareMergeBase: 'd'.repeat(40),
        });
        expect((await readPriorState(github, args)).previous).toBeNull();
    });

    it('merge-base가 달라졌으면 비교하지 않고 previous를 비운다', async () => {
        const { github } = fakeGithub({
            issueComments: [summaryComment([])],
        });
        const result = await readPriorState(github, {
            ...args,
            mergeBaseSha: 'e'.repeat(40),
        });
        expect(result.previous).toBeNull();
    });

    it('이전 head와 이번 head가 같으면 previous를 비운다', async () => {
        const { github } = fakeGithub({
            issueComments: [summaryComment([], HEAD)],
        });
        expect((await readPriorState(github, args)).previous).toBeNull();
    });

    it('비교 API가 실패하면 previous를 비운다', async () => {
        const { github } = fakeGithub({
            issueComments: [summaryComment([])],
            compareMergeBase: new Error('404'),
        });
        expect((await readPriorState(github, args)).previous).toBeNull();
    });

    it('열려 있는 줄 코멘트가 달린 파일도 생존 파일에 합친다', async () => {
        const open = buildMarker({
            fingerprint: 'x',
            mutatorName: 'M',
            status: 'survived',
        });
        const { github } = fakeGithub({
            issueComments: [summaryComment(['src/a.ts'])],
            reviewComments: [
                { id: 1, body: open, user: { login: BOT }, path: 'src/b.tsx' },
            ],
        });
        expect((await readPriorState(github, args)).survivorFiles).toEqual([
            'src/a.ts',
            'src/b.tsx',
        ]);
    });
});
