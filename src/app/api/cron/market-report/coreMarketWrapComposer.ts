import {
    runMarketWrap,
    type MarketWrapAttempt,
    type MarketWrapIssue,
    type MarketWrapNarrative,
    type MarketWrapPreopenTopic,
    type MarketWrapSession,
    type MarketWrapTopic,
    type RunMarketWrapResult,
} from '@y0ngha/siglens-core';
import type {
    MarketArticleNarrative,
    MarketArticleVerification,
} from '@/entities/market-article/model';
import type { ComposerResult, MarketWrapComposer } from './marketWrapComposer';

/** 줄바꿈(`\n`)은 그대로 둔다: 화면이 `whitespace-pre-line`으로 줄을 나눈다(plan 결정 #12). */
function toNarrative(
    narrative: MarketWrapNarrative<MarketWrapTopic | MarketWrapPreopenTopic>
): MarketArticleNarrative {
    return {
        summary: narrative.summary,
        paragraphs: narrative.paragraphs.map(paragraph => ({
            topic: paragraph.topic,
            body: paragraph.body,
            sourceIds: [...paragraph.sourceIds],
        })),
    };
}

function toIssue(issue: MarketWrapIssue) {
    return {
        where: issue.where,
        kind: issue.kind,
        excerpt: issue.excerpt,
        reason: issue.reason,
    };
}

/**
 * 시도 하나의 기록. `writing` 결함은 지우지 않고 그대로 싣는다(마지막 시도에 이것만 남아 발행된 글도 무엇이 남았는지
 * 보여야 한다). 결정 검사의 결함은 `{ kind, detail }`로 접는다.
 */
function toAttempt(
    attempt: MarketWrapAttempt<MarketWrapSession>
): MarketArticleVerification['attempts'][number] {
    return {
        check:
            attempt.check === null
                ? null
                : {
                      ok: attempt.check.ok,
                      problems: attempt.check.issues.map(issue => ({
                          kind: issue.kind,
                          detail: `${issue.where === 'summary' ? '요약' : `${issue.where + 1}번째 단락`}: ${issue.excerpt} (${issue.reason})`,
                      })),
                  },
        review:
            attempt.review === null
                ? null
                : {
                      verdict: attempt.review.verdict,
                      issues: attempt.review.issues.map(toIssue),
                  },
    };
}

const LOG_TAG = '[market-wrap]';

/** 로그 한 줄에 싣는 발췌 길이. 어느 문장인지 알아볼 만큼만 남긴다. */
const LOG_EXCERPT_MAX_CHARS = 60;

/** 로그 한 줄에 싣는 사유 길이. 왜 떨어졌는지 읽을 만큼 남긴다. */
const LOG_REASON_MAX_CHARS = 200;

/** 이슈 하나를 `kind@위치: 사유 «발췌»`로. 위치는 요약이면 `summary`, 단락이면 1부터 센 `p<n>`이다. */
function issueLogText(issue: MarketWrapIssue): string {
    const where = issue.where === 'summary' ? 'summary' : `p${issue.where + 1}`;
    const excerpt = issue.excerpt.slice(0, LOG_EXCERPT_MAX_CHARS);
    return `${issue.kind}@${where}: ${issue.reason.slice(0, LOG_REASON_MAX_CHARS)} «${excerpt}»`;
}

/**
 * 시도마다 결정 검사·검토가 무엇을 찾았는지 한 줄로 남긴다. 검증 기록은 DB(`verification`)에만 있어서, 이 줄이 없으면
 * 표만 나간 날(`data_only`)에 로그만 보고는 왜 떨어졌는지 알 수 없다. 서술 본문은 싣지 않고 발췌·사유만 줄여 싣는다.
 */
function logVerification(result: RunMarketWrapResult<MarketWrapSession>): void {
    const { trimmed } = result.verification;
    console.log(
        `${LOG_TAG} verification`,
        JSON.stringify({
            market: result.market,
            session: result.session,
            status: result.status,
            model: result.model,
            ...(trimmed === undefined
                ? {}
                : {
                      trimmed: {
                          attempt: trimmed.attempt + 1,
                          removed: trimmed.removed.map(sentence =>
                              sentence.slice(0, LOG_EXCERPT_MAX_CHARS)
                          ),
                      },
                  }),
            attempts: result.verification.attempts.map((attempt, index) => ({
                attempt: index + 1,
                draft: attempt.narrative !== null,
                check:
                    attempt.check === null
                        ? null
                        : attempt.check.issues.map(issueLogText),
                review:
                    attempt.review === null
                        ? null
                        : {
                              verdict: attempt.review.verdict,
                              issues: attempt.review.issues.map(issueLogText),
                          },
            })),
        })
    );
}

/**
 * core `runMarketWrap`을 감싼 작성기. 공급자 오류와 중단(`signal`)은 그대로 던진다 — 호출부가 `failed` 행으로 남기고
 * 다음 tick이 다시 시도한다. 던지지 않고 돌려주는 `data_only`는 검증을 통과하지 못해 표만 낸다는 뜻이다.
 *
 * `promptVersion` 열에는 쓰기·검토 버전을 `/`로 이어 싣고(둘 다 `YYYY-MM-DD.N`이라 32자 안), 따로 `verification`에도
 * 남긴다.
 */
export const coreMarketWrapComposer: MarketWrapComposer = async (
    input,
    options
): Promise<ComposerResult> => {
    const result = await runMarketWrap(
        input,
        options?.signal === undefined ? undefined : { signal: options.signal }
    );
    logVerification(result);
    const { trimmed } = result.verification;
    return {
        status: result.status,
        narrative:
            result.narrative === null ? null : toNarrative(result.narrative),
        verification: {
            attempts: result.verification.attempts.map(toAttempt),
            ...(trimmed === undefined
                ? {}
                : {
                      trimmed: {
                          attempt: trimmed.attempt,
                          removed: [...trimmed.removed],
                      },
                  }),
            promptVersions: { ...result.promptVersions },
        },
        model: result.model,
        promptVersion: `${result.promptVersions.write}/${result.promptVersions.review}`,
    };
};
