import { describe, expect, it } from 'vitest';
import { ladderToBuckets } from '@/entities/market-expectations/lib/ladderToBuckets';

const sum = (probs: readonly number[]): number =>
    probs.reduce((total, value) => total + value, 0);

describe('ladderToBuckets', () => {
    it('구간 확률은 P(>xᵢ) − P(>xᵢ₊₁), 양 끝은 1 − P(>x₀)와 P(>xₙ)이다', () => {
        const buckets = ladderToBuckets([
            { threshold: 3.5, probAbove: 0.9 },
            { threshold: 3.6, probAbove: 0.6 },
            { threshold: 3.7, probAbove: 0.1 },
        ]);

        expect(buckets.map(b => b.key)).toEqual([
            'lt:3.5',
            'b:3.5-3.6',
            'b:3.6-3.7',
            'gt:3.7',
        ]);
        expect(buckets.map(b => b.prob)).toEqual([
            1 - 0.9,
            0.9 - 0.6,
            0.6 - 0.1,
            0.1,
        ]);
        expect(sum(buckets.map(b => b.prob))).toBeCloseTo(1);
    });

    it('입력 순서와 상관없이 임계값 오름차순으로 계산한다', () => {
        const ordered = ladderToBuckets([
            { threshold: 1, probAbove: 0.8 },
            { threshold: 2, probAbove: 0.3 },
        ]);
        const shuffled = ladderToBuckets([
            { threshold: 2, probAbove: 0.3 },
            { threshold: 1, probAbove: 0.8 },
        ]);

        expect(shuffled).toEqual(ordered);
    });

    it('호가가 어긋나 사다리가 거꾸로 올라가면 낮은 단에 맞춰 눌러 음수 확률을 만들지 않는다', () => {
        const buckets = ladderToBuckets([
            { threshold: 1, probAbove: 0.5 },
            { threshold: 2, probAbove: 0.7 },
            { threshold: 3, probAbove: 0.2 },
        ]);

        expect(buckets.map(b => b.prob)).toEqual([0.5, 0, 0.5 - 0.2, 0.2]);
        expect(buckets.every(b => b.prob >= 0)).toBe(true);
        expect(sum(buckets.map(b => b.prob))).toBeCloseTo(1);
    });

    it('범위를 벗어난 확률은 0~1로 자른다', () => {
        const buckets = ladderToBuckets([
            { threshold: 1, probAbove: 1.2 },
            { threshold: 2, probAbove: -0.1 },
        ]);

        expect(buckets.map(b => b.prob)).toEqual([0, 1, 0]);
    });

    it('구간 이름은 만들지 않고 경계를 구조로 싣는다(로케일 문자열 없음)', () => {
        const buckets = ladderToBuckets([
            { threshold: 3.5, probAbove: 0.9 },
            { threshold: 3.6, probAbove: 0.6 },
        ]);

        expect(buckets.map(b => b.label)).toEqual([null, null, null]);
        expect(buckets.map(b => b.bounds)).toEqual([
            { lower: null, upper: 3.5 },
            { lower: 3.5, upper: 3.6 },
            { lower: 3.6, upper: null },
        ]);
    });

    it('단위는 키와 경계에 모두 실린다', () => {
        const buckets = ladderToBuckets(
            [
                { threshold: 3.5, probAbove: 0.9 },
                { threshold: 3.6, probAbove: 0.6 },
            ],
            { unit: '%' }
        );

        expect(buckets.map(b => b.bounds?.unit)).toEqual(['%', '%', '%']);
        expect(buckets.map(b => b.key)).toEqual([
            'lt:3.5%',
            'b:3.5%-3.6%',
            'gt:3.6%',
        ]);
    });

    it('단이 하나면 양 끝 두 구간, 없으면 빈 배열이다', () => {
        expect(
            ladderToBuckets([{ threshold: 1, probAbove: 0.25 }]).map(
                b => b.prob
            )
        ).toEqual([0.75, 0.25]);
        expect(ladderToBuckets([])).toEqual([]);
    });
});
