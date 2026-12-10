import {
    runMarketWrap,
    type MarketWrapAttempt,
    type MarketWrapIssue,
    type MarketWrapNarrative,
    type MarketWrapPreopenTopic,
    type MarketWrapSession,
    type MarketWrapTopic,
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
    return {
        status: result.status,
        narrative:
            result.narrative === null ? null : toNarrative(result.narrative),
        verification: {
            attempts: result.verification.attempts.map(toAttempt),
            promptVersions: { ...result.promptVersions },
        },
        model: result.model,
        promptVersion: `${result.promptVersions.write}/${result.promptVersions.review}`,
    };
};
