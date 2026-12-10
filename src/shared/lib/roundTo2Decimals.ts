/** 소수 둘째 자리로 반올림한 값(부동소수 잡음 제거). 음수 영은 `-0`이 아니라 `0`이다. */
export function roundTo2Decimals(value: number): number {
    const rounded = Math.round(value * 100) / 100;
    return rounded === 0 ? 0 : rounded;
}
