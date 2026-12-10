import { describe, expect, it } from 'vitest';
import { didHitTopBucket } from '@/entities/market-expectations/lib/bucketHit';
import type { ExpectationOutcome } from '@/entities/market-expectations/model';

const bucket = (
    lower: number | null,
    upper: number | null,
    prob: number
): ExpectationOutcome => ({
    key: `${lower}-${upper}`,
    label: null,
    bounds: { lower, upper },
    prob,
});

const DISTRIBUTION = [
    bucket(null, 0.2, 0.1),
    bucket(0.2, 0.3, 0.55),
    bucket(0.3, 0.4, 0.3),
    bucket(0.4, null, 0.05),
];

describe('didHitTopBucket', () => {
    it('가장 높은 구간 안이면 적중이다', () => {
        expect(didHitTopBucket(DISTRIBUTION, 0.25)).toBe(true);
    });

    it('다른 구간이면 빗나감이다', () => {
        expect(didHitTopBucket(DISTRIBUTION, 0.35)).toBe(false);
    });

    it('위 경계는 포함, 아래 경계는 제외다(X 초과 사다리와 같다)', () => {
        expect(didHitTopBucket(DISTRIBUTION, 0.3)).toBe(true);
        expect(didHitTopBucket(DISTRIBUTION, 0.2)).toBe(false);
    });

    it('열린 끝 구간도 값을 받는다', () => {
        expect(didHitTopBucket(DISTRIBUTION, 0.9)).toBe(false);
        expect(didHitTopBucket(DISTRIBUTION, -1)).toBe(false);
    });

    it('가장 높은 확률이 같은 구간이 둘이면 어느 쪽이든 적중이다', () => {
        const tie = [bucket(null, 0.2, 0.5), bucket(0.2, null, 0.5)];

        expect(didHitTopBucket(tie, 0.1)).toBe(true);
        expect(didHitTopBucket(tie, 0.9)).toBe(true);
    });

    it('경계 없이 이름만 있는 결과가 섞이면 판정하지 않는다', () => {
        const named: ExpectationOutcome = {
            key: 'h25',
            label: 'Hike 25bps',
            prob: 0.6,
        };

        expect(didHitTopBucket([named, bucket(0, 1, 0.4)], 0.5)).toBeNull();
    });

    it('값을 덮는 구간이 없으면 판정하지 않는다', () => {
        expect(didHitTopBucket([bucket(0, 1, 1)], 5)).toBeNull();
    });

    it('결과가 비면 판정하지 않는다', () => {
        expect(didHitTopBucket([], 0.3)).toBeNull();
    });
});
