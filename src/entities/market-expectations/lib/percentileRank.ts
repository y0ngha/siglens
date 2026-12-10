/**
 * `value`가 `history` 안에서 차지하는 위치(0~100): `history` 중 `value` 이하인 비율. 기록이 없으면 `null`.
 * 한 자리까지 반올림한다(표시 계층이 더 줄인다).
 */
export function percentileRank(
    value: number,
    history: readonly number[]
): number | null {
    if (history.length === 0) return null;
    const atOrBelow = history.filter(entry => entry <= value).length;
    return Math.round((atOrBelow / history.length) * 1000) / 10;
}
