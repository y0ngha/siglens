import { describe, expect, it } from 'vitest';
import { listingHasFundData } from '../lib/listingHasFundData';

describe('listingHasFundData', () => {
    it.each([
        ['us-equity', true],
        ['kr-equity', false],
    ] as const)('%s 상장 펀드의 데이터: %s', (profile, expected) => {
        expect(listingHasFundData(profile)).toBe(expected);
    });
});
