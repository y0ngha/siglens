import { describe, it, expect } from 'vitest';
import { parseProjected } from '@/entities/seo-snapshot/lib/projectedJson';

describe('parseProjected', () => {
    it('parses a JSON string the driver returned instead of a value', () => {
        expect(parseProjected('["a","b"]')).toEqual(['a', 'b']);
    });

    it('returns null for a string that is not JSON', () => {
        expect(parseProjected('not json')).toBeNull();
    });

    it('passes a non-string value through unchanged', () => {
        const value = ['a'];
        expect(parseProjected(value)).toBe(value);
        expect(parseProjected(null)).toBeNull();
    });
});
