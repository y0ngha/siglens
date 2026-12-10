import { describe, expect, it } from 'vitest';
import { selectPrimary } from '@/entities/market-expectations/lib/selectPrimary';
import type { MarketExpectation } from '@/entities/market-expectations/model';

function expectation(overrides: Partial<MarketExpectation>): MarketExpectation {
    return {
        family: 'policy_rate',
        subject: 'fomc:2027-01-27',
        market: 'us',
        source: 'kalshi',
        sourceKind: 'prediction_market',
        outcomes: null,
        scalar: null,
        resolvesAt: null,
        liquidity: { volume24hUsd: null, openInterest: null, spread: null },
        quality: 'ok',
        question: null,
        sourceRef: 'ref',
        asOf: '2026-12-10T11:00:00.000Z',
        primary: false,
        ...overrides,
    };
}

const withVolume = (volume24hUsd: number | null) => ({
    liquidity: { volume24hUsd, openInterest: null, spread: null },
});

describe('selectPrimary', () => {
    it('같은 대상의 두 예측시장 중 24시간 거래액이 큰 쪽이 대표다', () => {
        const result = selectPrimary([
            expectation({
                source: 'kalshi',
                sourceRef: 'k',
                ...withVolume(340_000),
            }),
            expectation({
                source: 'polymarket',
                sourceRef: 'p',
                ...withVolume(1_537_441),
            }),
        ]);

        expect(result.map(r => [r.sourceRef, r.primary])).toEqual([
            ['k', false],
            ['p', true],
        ]);
    });

    it('거래액이 없는 쪽은 거래액이 있는 쪽에 진다', () => {
        const result = selectPrimary([
            expectation({ sourceRef: 'none', ...withVolume(null) }),
            expectation({ sourceRef: 'some', ...withVolume(1) }),
        ]);

        expect(result.map(r => r.primary)).toEqual([false, true]);
    });

    it('거래액이 같으면 입력 순서가 앞선 쪽이 대표다', () => {
        const result = selectPrimary([
            expectation({ sourceRef: 'first', ...withVolume(10) }),
            expectation({ sourceRef: 'second', ...withVolume(10) }),
        ]);

        expect(result.map(r => r.primary)).toEqual([true, false]);
    });

    it('출처 종류가 다르면 서로 대표를 다투지 않는다(선물은 정본, 예측시장은 보조)', () => {
        const result = selectPrimary([
            expectation({
                source: 'zq',
                sourceKind: 'futures',
                ...withVolume(null),
            }),
            expectation({ source: 'kalshi', ...withVolume(500_000) }),
        ]);

        expect(result.map(r => r.primary)).toEqual([true, true]);
    });

    it('대상이 다르면 각각 대표를 갖고, 입력은 바꾸지 않는다', () => {
        const input = [
            expectation({ subject: 'fomc:2027-01-27', ...withVolume(1) }),
            expectation({ subject: 'fomc:2027-03-17', ...withVolume(1) }),
        ];

        const result = selectPrimary(input);

        expect(result.map(r => r.primary)).toEqual([true, true]);
        expect(input.map(i => i.primary)).toEqual([false, false]);
        expect(selectPrimary([])).toEqual([]);
    });
});
