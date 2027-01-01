import { describe, expect, it } from 'vitest';
import { positiveOrNull } from '../positiveOrNull';

describe('positiveOrNull', () => {
    it.each([0.01, 200.75])('%s은 그대로 통과한다', value => {
        expect(positiveOrNull(value)).toBe(value);
    });

    it.each([0, -1, NaN, Infinity, null, undefined])(
        '%s은 없는 값이다',
        value => {
            expect(positiveOrNull(value)).toBeNull();
        }
    );
});
