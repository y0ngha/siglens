import { describe, expect, it } from 'vitest';
import { isUsableClose } from '../../lib/usableClose';

describe('isUsableClose', () => {
    it.each([
        [0.0001, true],
        [121.5, true],
        [0, false],
        [-1, false],
        [Number.NaN, false],
        [Number.POSITIVE_INFINITY, false],
        [Number.NEGATIVE_INFINITY, false],
    ])('%d -> %s', (close, expected) => {
        expect(isUsableClose({ date: '2026-11-20', close })).toBe(expected);
    });
});
