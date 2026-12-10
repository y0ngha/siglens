/**
 * 검사 결과를 PR에 올린다. `actions/github-script`의 `github`(Octokit) 객체를 받아 쓴다.
 *
 * 줄 코멘트는 한 번의 리뷰(COMMENT)로 묶어 올리고, 요약 코멘트는 PR당 하나만 두고 고쳐 쓴다.
 * 이 단계는 결과를 못 올려도 잡을 실패시키지 않는다(워크플로의 `continue-on-error`와 같은 뜻).
 */
import {
    activeSurvivorFiles,
    commentBody,
    encodeCheckpoint,
    nextSurvivorFiles,
    planCommentActions,
    readReviewState,
    summaryBody,
    SUMMARY_MARKER,
    TRUSTED_AUTHORS,
} from './reviewComments.mjs';

const SHA = /^[0-9a-f]{40}$/u;

/**
 * 이전 실행의 체크포인트를 읽어 증분 실행에 쓸 상태를 만든다.
 * base가 같고 이전 head가 이번 head의 조상일 때만 `previous`를 채운다(force-push나 새 merge-base면 비움).
 */
export async function readPriorState(
    github,
    { owner, repo, prNumber, mergeBaseSha, headSha }
) {
    const [issueComments, reviewComments] = await Promise.all([
        github.paginate(github.rest.issues.listComments, {
            owner,
            repo,
            issue_number: prNumber,
            per_page: 100,
        }),
        github.paginate(github.rest.pulls.listReviewComments, {
            owner,
            repo,
            pull_number: prNumber,
            per_page: 100,
        }),
    ]);
    const state = readReviewState(issueComments);
    const previous = await (async () => {
        if (state?.base !== mergeBaseSha || state.head === headSha) return null;
        try {
            const { data } = await github.rest.repos.compareCommitsWithBasehead(
                {
                    owner,
                    repo,
                    basehead: `${state.head}...${headSha}`,
                }
            );
            return data.merge_base_commit.sha === state.head
                ? state.head
                : null;
        } catch {
            return null;
        }
    })();
    return {
        previous,
        survivorFiles: [
            ...new Set([
                ...(state?.survivorFiles ?? []),
                ...activeSurvivorFiles(reviewComments),
            ]),
        ],
    };
}

export async function publishResults(
    github,
    { owner, repo, prNumber, headSha, mergeBaseSha },
    payload,
    trustedAuthors = TRUSTED_AUTHORS
) {
    const pr = await github.rest.pulls.get({
        owner,
        repo,
        pull_number: prNumber,
    });
    if (pr.data.head.sha !== headSha)
        return { posted: false, reason: 'head-moved' };

    const reviewComments = await github.paginate(
        github.rest.pulls.listReviewComments,
        {
            owner,
            repo,
            pull_number: prNumber,
            per_page: 100,
        }
    );
    const existing = reviewComments.map(c => ({
        id: c.id,
        body: c.body ?? '',
        authorLogin: c.user?.login ?? '',
        path: c.path,
    }));
    // 건너뜀·오류 실행은 변형 정보가 없다. 그대로 계획하면 기존 코멘트가 전부 gone으로 바뀐다.
    const plan =
        payload.counts ||
        (payload.extras?.skippedReason === 'no-targets' &&
            payload.scope?.obsoleteFiles?.length)
            ? planCommentActions(
                  payload.survivors,
                  payload.killedFingerprints,
                  existing,
                  trustedAuthors,
                  {
                      survivedFingerprints: payload.survivedFingerprints,
                      noCoverageFiles: payload.noCoverageLines?.map(
                          ({ file }) => file
                      ),
                      errorFiles: payload.errorFiles,
                      checkedFiles: payload.checkedFiles,
                      obsoleteFiles: payload.scope?.obsoleteFiles,
                  }
              )
            : { create: [], update: [] };

    for (const u of plan.update) {
        await github.rest.pulls.updateReviewComment({
            owner,
            repo,
            comment_id: u.id,
            body: u.body,
        });
    }
    const reviewError = await (async () => {
        if (plan.create.length === 0) return null;
        // diff 밖 줄이 하나라도 있으면 422로 전체가 실패한다. 요약 코멘트는 계속 올린다.
        try {
            await github.rest.pulls.createReview({
                owner,
                repo,
                pull_number: prNumber,
                commit_id: headSha,
                event: 'COMMENT',
                comments: plan.create.map(s => ({
                    path: s.file,
                    line: s.line,
                    side: 'RIGHT',
                    body: commentBody(s),
                })),
            });
            return null;
        } catch (error) {
            return error instanceof Error ? error.message : String(error);
        }
    })();

    const issueComments = await github.paginate(
        github.rest.issues.listComments,
        {
            owner,
            repo,
            issue_number: prNumber,
            per_page: 100,
        }
    );
    const mine = issueComments.find(
        c =>
            c.body?.includes(SUMMARY_MARKER) &&
            trustedAuthors.includes(c.user?.login)
    );
    const previousState = readReviewState(mine ? [mine] : [], trustedAuthors);
    const checkpoint =
        payload.counts &&
        !reviewError &&
        SHA.test(headSha) &&
        SHA.test(mergeBaseSha ?? '')
            ? {
                  head: headSha,
                  base: mergeBaseSha,
                  survivorFiles: nextSurvivorFiles(
                      previousState?.survivorFiles ?? [],
                      payload
                  ),
              }
            : previousState;
    const body = [
        summaryBody(payload),
        reviewError && `줄 코멘트를 달지 못했어요. (${reviewError})`,
        checkpoint && encodeCheckpoint(checkpoint),
    ]
        .filter(Boolean)
        .join('\n\n');
    if (mine) {
        await github.rest.issues.updateComment({
            owner,
            repo,
            comment_id: mine.id,
            body,
        });
    } else {
        await github.rest.issues.createComment({
            owner,
            repo,
            issue_number: prNumber,
            body,
        });
    }
    return {
        posted: true,
        created: plan.create.length,
        updated: plan.update.length,
    };
}
