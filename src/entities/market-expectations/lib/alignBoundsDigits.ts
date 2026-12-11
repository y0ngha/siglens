import type {
    OutcomeBarModel,
    OutcomeLabelSpec,
} from '@/entities/market-expectations/lib/displayModel';

/** 소수 자릿수 상한. 출처 값이 이보다 길어도 화면은 여기까지만 쓴다(ICU 기본 표기와 같다). */
const MAX_BOUND_DIGITS = 3;

type BoundsLabel = Extract<OutcomeLabelSpec, { kind: 'bounds' }>;

function fractionDigits(value: number): number {
    const fraction = String(value).split('.')[1];
    return Math.min(
        fraction === undefined ? 0 : fraction.length,
        MAX_BOUND_DIGITS
    );
}

function boundsDigits(label: BoundsLabel): number {
    return Math.max(
        label.lower === null ? 0 : fractionDigits(label.lower),
        label.upper === null ? 0 : fractionDigits(label.upper)
    );
}

/**
 * 한 사다리(한 행의 결과들) 안에서 구간 경계의 소수 자릿수를 맞춘다. 출처가 `3.9~4`, `4~4.1`처럼 자릿수가 다른
 * 경계를 주면 같은 표 안에서 한 줄은 소수 첫째 자리, 한 줄은 정수로 읽혀 값이 구별되지 않는다. 가장 긴 자릿수로
 * 맞춘다(`3.9~4.0`, `4.0~4.1`). 소수가 하나도 없거나 이미 같으면 라벨을 그대로 둔다(옛 저장 글과 같은 모양).
 */
export function alignBoundsDigits(
    bars: readonly OutcomeBarModel[]
): OutcomeBarModel[] {
    const digits = Math.max(
        0,
        ...bars.map(bar =>
            bar.label.kind === 'bounds' ? boundsDigits(bar.label) : 0
        )
    );
    if (digits === 0) return [...bars];
    return bars.map(bar =>
        bar.label.kind === 'bounds'
            ? { ...bar, label: { ...bar.label, digits } }
            : bar
    );
}

/** 경계 값을 `digits`로 맞춘 숫자 문자열(자릿점 없음). `digits`가 없으면 있는 그대로다. */
export function plainBound(value: number, digits: number | undefined): string {
    return digits === undefined ? String(value) : value.toFixed(digits);
}
