import { describe, expect, it } from 'vitest';
import { slotOf } from '../lib/slotOf';

const iso = (d: Date) => d.toISOString();

describe('slotOf', () => {
    it.each([
        ['2026-12-10T10:00:00.000Z', '2026-12-10T10:00:00.000Z'],
        ['2026-12-10T10:00:00.001Z', '2026-12-10T10:00:00.000Z'],
        ['2026-12-10T10:14:59.999Z', '2026-12-10T10:00:00.000Z'],
        ['2026-12-10T10:15:00.000Z', '2026-12-10T10:15:00.000Z'],
        ['2026-12-10T10:44:59.999Z', '2026-12-10T10:30:00.000Z'],
        ['2026-12-10T23:59:59.999Z', '2026-12-10T23:45:00.000Z'],
        ['2026-12-11T00:00:00.000Z', '2026-12-11T00:00:00.000Z'],
    ])('%s -> %s', (input, expected) => {
        expect(iso(slotOf(new Date(input)))).toBe(expected);
    });

    it('입력 Date를 바꾸지 않는다', () => {
        const input = new Date('2026-12-10T10:07:00.000Z');
        slotOf(input);
        expect(iso(input)).toBe('2026-12-10T10:07:00.000Z');
    });
});
