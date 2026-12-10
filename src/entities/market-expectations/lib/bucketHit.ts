import type { ExpectationOutcome } from '@/entities/market-expectations/model';

/**
 * 발표값이 기대 분포의 가장 높은 구간에 들어갔는가. 구간은 `lower` 초과 `upper` 이하다(사다리의 "X 초과"와 같다).
 *
 * - 구간 경계가 없는 결과(출처가 이름만 준 결과)가 하나라도 있으면 값을 어느 결과에 넣을지 알 수 없어 `null`.
 * - 값이 들어가는 구간이 없으면(구간들이 값을 덮지 않음) `null`.
 * - 가장 높은 확률이 둘 이상이면 그중 하나에만 들어가도 적중이다.
 */
export function didHitTopBucket(
    outcomes: readonly ExpectationOutcome[],
    actual: number
): boolean | null {
    if (outcomes.length === 0) return null;
    if (outcomes.some(outcome => outcome.bounds === undefined)) return null;
    const containing = outcomes.find(({ bounds }) => {
        if (bounds === undefined) return false;
        const aboveLower = bounds.lower === null || actual > bounds.lower;
        const atOrBelowUpper = bounds.upper === null || actual <= bounds.upper;
        return aboveLower && atOrBelowUpper;
    });
    if (containing === undefined) return null;
    const top = Math.max(...outcomes.map(outcome => outcome.prob));
    return containing.prob >= top;
}
