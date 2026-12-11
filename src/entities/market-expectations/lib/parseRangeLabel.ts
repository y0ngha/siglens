import type { OutcomeBounds } from '@/entities/market-expectations/model';

/** 숫자 한 덩어리: 천 단위 쉼표와 소수를 허용한다(`34,999.99`). */
const NUMBER = String.raw`(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)`;
const BETWEEN = new RegExp(`^${NUMBER} to ${NUMBER}$`);
const BELOW = new RegExp(`^${NUMBER} or below$`);
const ABOVE = new RegExp(`^${NUMBER} or above$`);

/** Kalshi는 구간 위쪽 끝을 `34,999.99`처럼 센트 아래로 적는다. 다음 구간의 시작과 맞춰 읽도록 `.99`는 올려 정수로 만든다. */
const CENT_BELOW_WHOLE = 0.99;
const CENT = 0.01;
/** `.99` 보정은 가격대(100 이상)에서만 한다. `0.99`처럼 작은 값은 센트 아래 표기가 아니라 실제 값이다. */
const ROUND_UPPER_MIN = 100;

const toNumber = (text: string): number => Number(text.replaceAll(',', ''));

function roundUpperEdge(value: number): number {
    if (value < ROUND_UPPER_MIN) return value;
    const fraction = Math.round((value % 1) * 100) / 100;
    return fraction === CENT_BELOW_WHOLE
        ? Math.round((value + CENT) * 100) / 100
        : value;
}

/**
 * 출처가 영어 문장으로 준 구간 이름(`30,000 to 34,999.99`, `19,999.99 or below`, `150,000 or above`)을 경계로 읽는다.
 * 알려진 모양이 아니면 `null`이라 호출부가 이름을 그대로 쓴다. 단위는 붙이지 않는다: 같은 모양을 퍼센트 사다리도 쓸 수 있어
 * 달러인지는 대상의 뜻을 아는 호출부가 정한다.
 *
 * "or below"는 위쪽 경계가 `.99`로 끝나 다음 구간 시작(`20,000`)과 같은 값으로 맞춘다(`19,999.99` → `20,000`).
 */
export function parseRangeLabel(label: string): OutcomeBounds | null {
    const between = BETWEEN.exec(label.trim());
    if (between?.[1] !== undefined && between[2] !== undefined) {
        return {
            lower: toNumber(between[1]),
            upper: roundUpperEdge(toNumber(between[2])),
        };
    }
    const below = BELOW.exec(label.trim());
    if (below?.[1] !== undefined) {
        return {
            lower: null,
            upper: roundUpperEdge(toNumber(below[1])),
        };
    }
    const above = ABOVE.exec(label.trim());
    if (above?.[1] !== undefined) {
        return { lower: toNumber(above[1]), upper: null };
    }
    return null;
}
