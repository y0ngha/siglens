import type { ExpectationOutcome } from '@/entities/market-expectations/model';

export interface NormalizedProbabilities {
    readonly outcomes: readonly ExpectationOutcome[];
    /** 정규화 전 합. 1에서 얼마나 벗어났는지가 호가 품질의 신호라 호출부가 로그로 남긴다. */
    readonly rawSum: number;
}

/**
 * 서로 배타적인 결과의 확률을 합이 1이 되도록 맞춘다. 호가 중간값의 합은 1을 넘거나 모자라는 것이
 * 정상이다(스프레드 때문). 합이 0이면 나눌 수 없으므로 그대로 둔다(모두 0).
 */
export function normalizeProbabilities(
    outcomes: readonly ExpectationOutcome[]
): NormalizedProbabilities {
    const rawSum = outcomes.reduce((sum, outcome) => sum + outcome.prob, 0);
    if (rawSum <= 0) return { outcomes, rawSum };
    return {
        outcomes: outcomes.map(outcome => ({
            ...outcome,
            prob: outcome.prob / rawSum,
        })),
        rawSum,
    };
}
