import { describe, expect, it } from 'vitest';
import { showsLongPlanLevels } from '@/widgets/analysis/utils/longPlanVisibility';

describe('showsLongPlanLevels', () => {
    it.each([
        ['bearish', false],
        ['bullish', true],
        ['neutral', true],
        [null, true],
        [undefined, true],
    ] as const)('추세 %s → %s', (trend, expected) => {
        expect(showsLongPlanLevels(trend)).toBe(expected);
    });
});
