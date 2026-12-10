import { describe, expect, it } from 'vitest';
import { currentBucketSignature } from '@/entities/market-expectations/lib/currentBucketSignature';
import type { ZqRaw } from '@/entities/market-expectations/model';
import {
    FIXTURE_NOW,
    FIXTURE_ZQ,
    FOMC_PREDICTION,
    FRED_AFTER_DECISION,
    fredScalar,
} from '../fixtures/displayFixtures';

const ZQ: ZqRaw = {
    asOf: FIXTURE_ZQ.asOf,
    missing: [],
    contracts: FIXTURE_ZQ.contracts.map(contract => ({
        ...contract,
        symbol: `ZQ${contract.month}`,
        volume: 1000,
        asOf: FIXTURE_ZQ.asOf,
    })),
};
const POLICY = [
    FOMC_PREDICTION,
    fredScalar('DFEDTARL', 3.5, 'policy_rate', undefined, FRED_AFTER_DECISION),
    fredScalar('DFEDTARU', 3.75, 'policy_rate', undefined, FRED_AFTER_DECISION),
    fredScalar('EFFR', 3.64, 'policy_rate', undefined, FRED_AFTER_DECISION),
];
const BY_FAMILY = new Map([['policy_rate' as const, POLICY]]);

describe('currentBucketSignature', () => {
    it('분포형 기대와 선물 금리 경로를 한 서명에 담는다', () => {
        const signature = currentBucketSignature({
            byFamily: BY_FAMILY,
            freshZqRaw: ZQ,
            previous: null,
            now: FIXTURE_NOW,
        });

        expect(signature['kalshi:fomc:2027-01-27:H25']).toBe(65);
        expect(signature['zq:2027-01-27:3.75']).toBe(25);
        expect(signature['zq:2027-01-27:4']).toBe(75);
    });

    it('ZQ를 못 받았으면 직전 서명의 금리 경로 줄을 그대로 둔다', () => {
        const signature = currentBucketSignature({
            byFamily: BY_FAMILY,
            freshZqRaw: null,
            previous: {
                'zq:2027-01-27:3.75': 25,
                'kalshi:fomc:2027-01-27:H0': 99,
            },
            now: FIXTURE_NOW,
        });

        expect(signature['zq:2027-01-27:3.75']).toBe(25);
        expect(signature['kalshi:fomc:2027-01-27:H0']).toBe(35);
        expect(Object.keys(signature).filter(k => k.startsWith('zq:'))).toEqual(
            ['zq:2027-01-27:3.75']
        );
    });

    it('ZQ도 직전 서명도 없으면 금리 경로 줄이 없다', () => {
        const signature = currentBucketSignature({
            byFamily: BY_FAMILY,
            freshZqRaw: null,
            previous: null,
            now: FIXTURE_NOW,
        });

        expect(Object.keys(signature).some(k => k.startsWith('zq:'))).toBe(
            false
        );
    });

    it('현재 목표 범위를 모르면 금리 경로 줄이 없다', () => {
        const signature = currentBucketSignature({
            byFamily: new Map([['policy_rate' as const, [FOMC_PREDICTION]]]),
            freshZqRaw: ZQ,
            previous: null,
            now: FIXTURE_NOW,
        });

        expect(Object.keys(signature).some(k => k.startsWith('zq:'))).toBe(
            false
        );
    });
});
