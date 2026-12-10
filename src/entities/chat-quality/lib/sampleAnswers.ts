import { splitAgentFollowUps } from '@y0ngha/siglens-core';
import { SAMPLE_SIZE, type QualityTurn, type SampleResult } from '../model';

/** 답 본문이 이보다 짧으면 질문에 답하지 못한 것으로 본다(인사말 한 줄도 이보다는 길다). */
export const THIN_ANSWER_MAX_CHARS = 20;

const isSampleable = (turn: QualityTurn): boolean =>
    turn.answerStatus === 'complete' && turn.answer.trim() !== '';

/**
 * 후보에서 `size`개를 무작위로 뽑는다(Fisher-Yates를 `random`으로 돌린 부분 셔플). `random`을 받는 이유는 테스트가
 * 결과를 정해 두려는 것이다 — 운영에서는 `Math.random`.
 */
export function pickSample<T>(
    items: readonly T[],
    size: number,
    random: () => number
): T[] {
    const pool = [...items];
    const take = Math.min(size, pool.length);
    Array.from({ length: take }).forEach((_, i) => {
        const j = i + Math.floor(random() * (pool.length - i));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    });
    return pool.slice(0, take);
}

/**
 * 무작위 {@link SAMPLE_SIZE}개 답이 사실상 비어 있는지(너무 짧은지)만 점검한다. 도구 결과에 없는 숫자를 찾는 점검
 * (core `findUngroundedNumbers`)은 하지 않는다 — 비회원 대화는 도구 결과 원문을 저장하지 않아(요약만) 근거를 대조할 수 없고,
 * 회원 대화는 읽지 않는다. 질문에 답했는지를 모델에게 묻는 판정도 하지 않는다(처리방침이 대화를 AI 업체에 점검용으로
 * 보낸다고 적지 않았다).
 */
export function evaluateSample(
    turns: readonly QualityTurn[],
    random: () => number
): SampleResult {
    const sample = pickSample(turns.filter(isSampleable), SAMPLE_SIZE, random);
    return {
        sampled: sample.length,
        thinAnswers: sample.filter(
            turn =>
                splitAgentFollowUps(turn.answer).body.trim().length <
                THIN_ANSWER_MAX_CHARS
        ).length,
    };
}
