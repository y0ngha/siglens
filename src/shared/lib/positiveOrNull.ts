/**
 * 0보다 큰 유한한 수만 통과시킨다. 공급자가 모르는 금액과 개수를 0으로 채우는 필드(목표가 평균, 순자산, 보유 종목 수)용이다.
 * 0이 실제 값일 수 있는 필드(총보수, 등락률)에는 쓰지 않는다.
 */
export function positiveOrNull(
    value: number | null | undefined
): number | null {
    return typeof value === 'number' && Number.isFinite(value) && value > 0
        ? value
        : null;
}
