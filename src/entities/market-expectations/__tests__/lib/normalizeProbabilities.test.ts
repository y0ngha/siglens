import { describe, expect, it } from 'vitest';
import { normalizeProbabilities } from '@/entities/market-expectations/lib/normalizeProbabilities';

describe('normalizeProbabilities', () => {
    it('합이 1을 넘으면 비례해 줄이고 정규화 전 합을 돌려준다', () => {
        const { outcomes, rawSum } = normalizeProbabilities([
            { key: 'a', label: 'A', prob: 0.6 },
            { key: 'b', label: 'B', prob: 0.5 },
        ]);

        expect(rawSum).toBeCloseTo(1.1);
        expect(outcomes.map(o => o.prob)).toEqual([0.6 / 1.1, 0.5 / 1.1]);
        expect(outcomes.reduce((s, o) => s + o.prob, 0)).toBeCloseTo(1);
    });

    it('합이 1에 모자라면 비례해 키운다', () => {
        const { outcomes, rawSum } = normalizeProbabilities([
            { key: 'a', label: 'A', prob: 0.2 },
            { key: 'b', label: 'B', prob: 0.2 },
        ]);

        expect(rawSum).toBeCloseTo(0.4);
        expect(outcomes.map(o => o.prob)).toEqual([0.5, 0.5]);
    });

    it('키와 라벨은 그대로 두고 입력을 바꾸지 않는다', () => {
        const input = [{ key: 'a', label: 'A', prob: 2 }];

        const { outcomes } = normalizeProbabilities(input);

        expect(outcomes).toEqual([{ key: 'a', label: 'A', prob: 1 }]);
        expect(input[0]?.prob).toBe(2);
    });

    it('합이 0이면 나누지 않고 그대로 둔다', () => {
        const input = [{ key: 'a', label: 'A', prob: 0 }];

        expect(normalizeProbabilities(input)).toEqual({
            outcomes: input,
            rawSum: 0,
        });
        expect(normalizeProbabilities([])).toEqual({ outcomes: [], rawSum: 0 });
    });
});
