import { describe, expect, it } from 'vitest';
import { type InstrumentKind, isFundKind } from '../fundKind';

describe('isFundKind', () => {
    it.each<[InstrumentKind | undefined, boolean]>([
        ['etf', true],
        ['leveraged_etf', true],
        ['inverse_etf', true],
        ['etn', true],
        ['stock', false],
        ['crypto', false],
        [undefined, false],
    ])('%s → %s', (kind, expected) => {
        expect(isFundKind(kind)).toBe(expected);
    });
});
