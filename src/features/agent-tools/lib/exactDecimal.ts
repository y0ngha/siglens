/**
 * 십진수를 오차 없이 다루는 분수. 이진 부동소수로는 `0.1 + 0.2`가 `0.30000000000000004`가 되므로, 계산기
 * (`calculator.ts`)는 입력을 이 분수로 바꿔 끝까지 정확히 계산하고 결과를 낼 때 한 번만 반올림한다.
 *
 * `den`은 늘 양수다.
 */
export interface Exact {
    readonly num: bigint;
    readonly den: bigint;
}

const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const TEN = BigInt(10);

/** `String(number)`가 내는 모양(지수 표기 포함). */
const NUMBER_TEXT_RE = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/;

const pow10 = (exponent: number): bigint => TEN ** BigInt(exponent);
const abs = (value: bigint): bigint => (value < ZERO ? -value : value);

/**
 * 유한한 number를 화면에 보이는 십진수 그대로 분수로 바꾼다(`0.1`은 정확히 1/10). 유한하지 않으면 `RangeError`를 던진다.
 */
export function exact(value: number): Exact {
    const match = NUMBER_TEXT_RE.exec(String(value));
    if (match === null)
        throw new RangeError('exactDecimal: value is not a finite number');
    const [, sign, whole, fraction = '', exponentText = '0'] = match;
    const magnitude = BigInt(`${whole}${fraction}`);
    const num = sign === '-' ? -magnitude : magnitude;
    const exponent = Number(exponentText) - fraction.length;
    return exponent >= 0
        ? { num: num * pow10(exponent), den: ONE }
        : { num, den: pow10(-exponent) };
}

/** 두 분수의 합. */
export const add = (a: Exact, b: Exact): Exact => ({
    num: a.num * b.den + b.num * a.den,
    den: a.den * b.den,
});

/** 두 분수의 차. */
export const subtract = (a: Exact, b: Exact): Exact => ({
    num: a.num * b.den - b.num * a.den,
    den: a.den * b.den,
});

/** 두 분수의 곱. */
export const multiply = (a: Exact, b: Exact): Exact => ({
    num: a.num * b.num,
    den: a.den * b.den,
});

/** `a / b`. `b`가 0이면 `RangeError`를 던진다. */
export function divide(a: Exact, b: Exact): Exact {
    if (b.num === ZERO) throw new RangeError('exactDecimal: division by zero');
    const num = a.num * b.den;
    const den = a.den * b.num;
    return den < ZERO ? { num: -num, den: -den } : { num, den };
}

/** `a`가 `b`보다 작으면 음수, 같으면 0, 크면 양수. */
export function compare(a: Exact, b: Exact): number {
    const left = a.num * b.den;
    const right = b.num * a.den;
    if (left === right) return 0;
    return left < right ? -1 : 1;
}

/** 0보다 작지 않은 분수의 정수 부분(버림). */
export const floor = (value: Exact): Exact => ({
    num: value.num / value.den,
    den: ONE,
});

/**
 * 소수 `decimals`자리로 반올림한 number(반은 0에서 먼 쪽). `-0`은 내지 않는다.
 *
 * 절댓값이 1보다 작으면 `decimals` 대신 유효숫자 `smallDigits`개를 남긴다. 1달러 미만 코인 가격이나 0.004% 같은 작은
 * 값이 0으로 보이지 않게 한다(CONVENTIONS.md#CS-17).
 */
export function roundExact(
    value: Exact,
    decimals: number,
    smallDigits: number
): number {
    const magnitude = abs(value.num);
    if (magnitude === ZERO) return 0;
    const places =
        magnitude < value.den
            ? leadingZeros(magnitude, value.den) + smallDigits
            : decimals;
    const scaled =
        (magnitude * pow10(places) * TWO + value.den) / (value.den * TWO);
    const digits = scaled.toString().padStart(places + 1, '0');
    const split = digits.length - places;
    const text = `${digits.slice(0, split)}.${digits.slice(split)}`;
    return value.num < ZERO ? -Number(text) : Number(text);
}

/** 1보다 작은 양수 `num/den`에서 소수점과 첫 유효숫자 사이의 0 개수(0.05 → 1). */
function leadingZeros(num: bigint, den: bigint): number {
    const digits = den.toString().length - num.toString().length;
    // 자릿수 차이만으로는 하나가 어긋날 수 있어 실제 크기로 확인한다.
    return digits > 0 && num * pow10(digits) >= den ? digits - 1 : digits;
}
