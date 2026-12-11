import { describe, expect, it } from 'vitest';
import { formatKoreanEokWon, formatKoreanUnits } from '../formatKoreanUnits';

describe('formatKoreanUnits', () => {
    it.each([
        [191_750, '19만 1,750'],
        [1_720_000, '172만'],
        [15_800, '1만 5,800'],
        [-41_400, '-4만 1,400'],
        [9_999, '9,999'],
        [10_000, '1만'],
        [100_000_000, '1억'],
        [2_692_700_000_000, '2조 6,927억'],
        [-257_500_000_000, '-2,575억'],
        [1_234_000_000_000_000, '1,234조'],
        [0, '0'],
        [0.4, '0'],
    ])('%s -> %s', (value, expected) => {
        expect(formatKoreanUnits(value)).toBe(expected);
    });

    it('유한수가 아니면 N/A', () => {
        expect(formatKoreanUnits(Number.NaN)).toBe('N/A');
        expect(formatKoreanUnits(Number.POSITIVE_INFINITY)).toBe('N/A');
    });
});

describe('formatKoreanEokWon', () => {
    it.each([
        [26_927, '2조 6,927억 원'],
        [512, '512억 원'],
        [10_000, '1조 원'],
        [-17_931, '-1조 7,931억 원'],
        [0, '0원'],
    ])('%s억 -> %s', (value, expected) => {
        expect(formatKoreanEokWon(value)).toBe(expected);
    });

    it('signed면 양수에 +를 붙이고 음수와 0은 그대로다', () => {
        expect(formatKoreanEokWon(16_843, { signed: true })).toBe(
            '+1조 6,843억 원'
        );
        expect(formatKoreanEokWon(-230, { signed: true })).toBe('-230억 원');
        expect(formatKoreanEokWon(0, { signed: true })).toBe('0원');
    });

    it('유한수가 아니면 N/A', () => {
        expect(formatKoreanEokWon(Number.NaN)).toBe('N/A');
    });
});
