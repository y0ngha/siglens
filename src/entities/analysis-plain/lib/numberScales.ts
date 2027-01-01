/**
 * 숫자 단위의 크기. 만 단위 금액(`localAmounts.ts`)과 영문 접미사(`plainNumbers.ts`)가 같은 값을 쓴다.
 */
export const TEN_THOUSAND = 1e4;
export const MILLION = 1e6;
export const HUNDRED_MILLION = 1e8;
export const BILLION = 1e9;
export const TRILLION = 1e12;
const THOUSAND = 1e3;

/** 영문 접미사와 단위 낱말의 크기. 키는 소문자다. */
export const ENGLISH_SCALE: Record<string, number> = {
    k: THOUSAND,
    thousand: THOUSAND,
    m: MILLION,
    mn: MILLION,
    million: MILLION,
    b: BILLION,
    bn: BILLION,
    billion: BILLION,
    t: TRILLION,
    tn: TRILLION,
    trillion: TRILLION,
};
