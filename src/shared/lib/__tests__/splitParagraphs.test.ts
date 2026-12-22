import { describe, expect, it } from 'vitest';
import { splitParagraphs } from '../splitParagraphs';

describe('splitParagraphs', () => {
    it('splits on blank lines and trims', () => {
        expect(splitParagraphs('  가나다. \n\n 라마바. ')).toEqual([
            '가나다.',
            '라마바.',
        ]);
    });

    it('treats whitespace-only lines as separators and drops empty parts', () => {
        expect(splitParagraphs('가.\n   \n나.\n\n\n   \n')).toEqual([
            '가.',
            '나.',
        ]);
    });

    it('returns [] for blank input', () => {
        expect(splitParagraphs('  \n\n ')).toEqual([]);
    });
});
