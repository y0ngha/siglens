import { describe, expect, it } from 'vitest';
import { percentileRank } from '@/entities/market-expectations/lib/percentileRank';

describe('percentileRank', () => {
    it('기록이 없으면 null이다', () => {
        expect(percentileRank(1, [])).toBeNull();
    });

    it('값 이하인 기록의 비율을 퍼센트로 돌려준다', () => {
        expect(percentileRank(3, [1, 2, 3, 4])).toBe(75);
    });

    it('가장 작은 값은 기록 하나분의 위치다', () => {
        expect(percentileRank(1, [1, 2, 3, 4])).toBe(25);
    });

    it('기록의 최댓값은 100이다', () => {
        expect(percentileRank(9, [1, 2, 9])).toBe(100);
    });

    it('한 자리까지 반올림한다', () => {
        expect(percentileRank(1, [1, 2, 3])).toBe(33.3);
    });
});
