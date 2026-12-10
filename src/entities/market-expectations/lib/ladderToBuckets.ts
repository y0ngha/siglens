import type { ExpectationOutcome } from '@/entities/market-expectations/model';

/** "X 초과" 확률 한 단. */
export interface LadderRung {
    readonly threshold: number;
    /** P(값 > threshold). */
    readonly probAbove: number;
}

export interface LadderBucketOptions {
    /** 값 단위 접미사(`%`). 키와 `bounds.unit`에 쓴다. 기본은 단위 없음. */
    readonly unit?: string;
}

const clampProbability = (value: number): number =>
    Math.min(Math.max(value, 0), 1);

/**
 * "X 초과" 사다리를 구간 확률로 바꾼다: 구간 `(xᵢ, xᵢ₊₁]`의 확률은 `P(>xᵢ) − P(>xᵢ₊₁)`이다.
 *
 * 호가는 단마다 따로 흔들려 사다리가 단조 감소하지 않을 수 있다(`P(>3.4) < P(>3.5)`). 그대로 빼면 음수 확률이
 * 나오므로 낮은 단부터 누적 최솟값으로 눌러 단조로 만든다. 맨 아래 구간은 `1 − P(>x₀)`, 맨 위 구간은
 * `P(>xₙ)`이라 합은 항상 1이다. 단은 임계값 오름차순으로 정렬해 쓴다.
 *
 * 구간 이름은 만들지 않는다: `label`은 `null`이고 경계는 `bounds`에 구조로 싣는다(언어별 문구는 표시 계층 몫).
 */
export function ladderToBuckets(
    rungs: readonly LadderRung[],
    options: LadderBucketOptions = {}
): ExpectationOutcome[] {
    const unit = options.unit ?? '';
    const format = (value: number): string => `${value}${unit}`;
    const unitField = unit === '' ? {} : { unit };
    const clamped = rungs
        .toSorted((a, b) => a.threshold - b.threshold)
        .map(rung => ({
            threshold: rung.threshold,
            probAbove: clampProbability(rung.probAbove),
        }));
    const monotone = clamped.map((rung, index) => ({
        threshold: rung.threshold,
        probAbove: Math.min(
            ...clamped.slice(0, index + 1).map(({ probAbove }) => probAbove)
        ),
    }));
    const first = monotone[0];
    const last = monotone.at(-1);
    if (first === undefined || last === undefined) return [];
    const below: ExpectationOutcome = {
        key: `lt:${format(first.threshold)}`,
        label: null,
        bounds: { lower: null, upper: first.threshold, ...unitField },
        prob: 1 - first.probAbove,
    };
    const between = monotone.slice(0, -1).flatMap((rung, index) => {
        const next = monotone[index + 1];
        if (next === undefined) return [];
        const outcome: ExpectationOutcome = {
            key: `b:${format(rung.threshold)}-${format(next.threshold)}`,
            label: null,
            bounds: {
                lower: rung.threshold,
                upper: next.threshold,
                ...unitField,
            },
            prob: rung.probAbove - next.probAbove,
        };
        return [outcome];
    });
    const above: ExpectationOutcome = {
        key: `gt:${format(last.threshold)}`,
        label: null,
        bounds: { lower: last.threshold, upper: null, ...unitField },
        prob: last.probAbove,
    };
    return [below, ...between, above];
}
