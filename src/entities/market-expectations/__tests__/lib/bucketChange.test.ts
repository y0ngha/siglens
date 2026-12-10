import { describe, expect, it } from 'vitest';
import {
    detectBucketChange,
    fedPathBucketSignature,
    outcomeBucketSignature,
} from '@/entities/market-expectations/lib/bucketChange';
import {
    CPI_PREDICTION,
    expectation,
    FOMC_PREDICTION,
} from '../fixtures/displayFixtures';

describe('outcomeBucketSignature', () => {
    it('표시 출처의 분포형 기대를 출처:대상:결과 키로 5%p 구간에 담는다', () => {
        expect(outcomeBucketSignature([FOMC_PREDICTION])).toEqual({
            'kalshi:fomc:2027-01-27:H26': 0,
            'kalshi:fomc:2027-01-27:H25': 65,
            'kalshi:fomc:2027-01-27:H0': 35,
            'kalshi:fomc:2027-01-27:C25': 0,
        });
    });

    it('얇은 시장, 표시 대상이 아닌 출처, 스칼라는 서명에 넣지 않는다', () => {
        const signature = outcomeBucketSignature([
            expectation({ ...CPI_PREDICTION, quality: 'thin' }),
            expectation({ ...FOMC_PREDICTION, source: 'deribit' }),
            expectation({ outcomes: null, scalar: { value: 1, unit: 'x' } }),
        ]);

        expect(signature).toEqual({});
    });
});

describe('fedPathBucketSignature', () => {
    it('회의와 목표 상단별로 구간을 만든다', () => {
        const signature = fedPathBucketSignature([
            {
                meeting: '2027-01-27',
                expectedRate: 3.83,
                outcomes: [
                    { lower: 3.5, upper: 3.75, prob: 0.24 },
                    { lower: 3.75, upper: 4, prob: 0.76 },
                ],
            },
        ]);

        expect(signature).toEqual({
            'zq:2027-01-27:3.75': 25,
            'zq:2027-01-27:4': 75,
        });
    });

    it('경로를 못 읽었으면 빈 서명이다', () => {
        expect(fedPathBucketSignature(null)).toEqual({});
    });
});

describe('detectBucketChange', () => {
    const base = { a: 75, b: 25 };

    it('같은 5%p 구간이면 바뀐 것이 아니다', () => {
        expect(detectBucketChange(base, { ...base })).toEqual({
            changed: false,
            changedCount: 0,
        });
    });

    it('한 줄이라도 구간이 달라지면 바뀐 것이고 몇 줄인지 센다', () => {
        expect(detectBucketChange(base, { a: 70, b: 30 })).toEqual({
            changed: true,
            changedCount: 2,
        });
    });

    it('없는 줄은 0%로 센다: 새로 생긴 0%는 변화가 아니고 5%는 변화다', () => {
        expect(detectBucketChange(base, { ...base, c: 0 }).changed).toBe(false);
        expect(detectBucketChange(base, { ...base, c: 5 })).toEqual({
            changed: true,
            changedCount: 1,
        });
        expect(detectBucketChange(base, { a: 75 })).toMatchObject({
            changed: true,
            changedCount: 1,
        });
    });

    it('이전 서명이 없으면(처음이거나 만료) 바뀐 것으로 센다', () => {
        expect(detectBucketChange(null, base)).toEqual({
            changed: true,
            changedCount: 2,
        });
    });
});
