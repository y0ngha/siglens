import { describe, expect, it } from 'vitest';
import {
    EMPTY_HEALTH,
    healthUnitsOf,
    nextHealth,
    okByGroup,
    okByUnit,
    staleSourceKey,
    staleSources,
    type HealthUnitKey,
    type SourceHealthState,
} from '@/entities/market-expectations/lib/sourceHealth';
import type { MarketExpectation } from '@/entities/market-expectations/model';
import { FRED_SERIES } from '@/shared/config/marketExpectations';

const NOW = new Date('2026-12-11T12:00:00Z');
const hoursAgo = (hours: number): string =>
    new Date(NOW.getTime() - hours * 3_600_000).toISOString();

const fredItem: MarketExpectation = {
    family: 'macro_print',
    subject: 'fred:CPIAUCSL',
    market: 'us',
    source: 'fred',
    sourceKind: 'bond_market',
    outcomes: null,
    scalar: { value: 1, unit: 'percent' },
    resolvesAt: null,
    liquidity: { volume24hUsd: null, openInterest: null, spread: null },
    quality: 'ok',
    question: null,
    sourceRef: 'CPIAUCSL',
    asOf: NOW.toISOString(),
    primary: false,
};

const states = (entries: readonly [HealthUnitKey, SourceHealthState][]) =>
    new Map(entries);

const FRED_UNITS = FRED_SERIES.map(
    (config): HealthUnitKey => `fred:${config.id}`
);

describe('nextHealth', () => {
    it('성공은 마지막 정상을 갱신하고 실패 구간을 닫는다', () => {
        expect(
            nextHealth(
                { lastOkAt: hoursAgo(30), failingSince: hoursAgo(29) },
                true,
                NOW
            )
        ).toEqual({ lastOkAt: NOW.toISOString(), failingSince: null });
    });

    it('첫 실패는 실패 시작을 지금으로 잡고 마지막 정상은 유지한다', () => {
        expect(
            nextHealth(
                { lastOkAt: hoursAgo(2), failingSince: null },
                false,
                NOW
            )
        ).toEqual({ lastOkAt: hoursAgo(2), failingSince: NOW.toISOString() });
    });

    it('이어지는 실패는 처음 시작을 유지한다', () => {
        expect(
            nextHealth(
                { lastOkAt: hoursAgo(10), failingSince: hoursAgo(9) },
                false,
                NOW
            )
        ).toEqual({ lastOkAt: hoursAgo(10), failingSince: hoursAgo(9) });
    });

    it('한 번도 정상이 없던 소스의 실패는 lastOkAt이 null인 채 시작한다', () => {
        expect(nextHealth(EMPTY_HEALTH, false, NOW)).toEqual({
            lastOkAt: null,
            failingSince: NOW.toISOString(),
        });
    });
});

describe('staleSources', () => {
    it('정상인 소스는 오래돼도 알리지 않는다', () => {
        expect(
            staleSources(
                states([
                    ['kalshi', { lastOkAt: hoursAgo(100), failingSince: null }],
                ]),
                NOW
            )
        ).toEqual([]);
    });

    it('실패 중이고 마지막 정상이 24시간을 넘으면 알린다', () => {
        const result = staleSources(
            states([
                [
                    'polymarket',
                    { lastOkAt: hoursAgo(25), failingSince: hoursAgo(24) },
                ],
            ]),
            NOW
        );

        expect(result).toEqual([{ group: 'polymarket', hours: 25 }]);
    });

    it('24시간 이하는 알리지 않는다(경계)', () => {
        expect(
            staleSources(
                states([
                    [
                        'fred',
                        { lastOkAt: hoursAgo(24), failingSince: hoursAgo(23) },
                    ],
                ]),
                NOW
            )
        ).toEqual([]);
    });

    it('ZQ는 26시간을 넘어야 알린다', () => {
        const at = (hours: number) =>
            staleSources(
                states([
                    [
                        'zq',
                        {
                            lastOkAt: hoursAgo(hours),
                            failingSince: hoursAgo(hours - 1),
                        },
                    ],
                ]),
                NOW
            ).map(source => source.group);

        expect(at(25)).toEqual([]);
        expect(at(26.5)).toEqual(['zq']);
    });

    it('부분 단위는 부분 이름을 싣고 그 부분의 시간만 센다', () => {
        const result = staleSources(
            states([
                [
                    'fred:T10YIE',
                    { lastOkAt: hoursAgo(30), failingSince: hoursAgo(29) },
                ],
                ['fred:EFFR', { lastOkAt: hoursAgo(1), failingSince: null }],
            ]),
            NOW
        );

        expect(result).toEqual([{ group: 'fred', part: 'T10YIE', hours: 30 }]);
        expect(result.map(staleSourceKey)).toEqual(['fred:T10YIE']);
    });

    it('한 번도 정상이 없었으면 실패 시작에서부터 센다', () => {
        const result = staleSources(
            states([
                ['cftc', { lastOkAt: null, failingSince: hoursAgo(30) }],
                ['deribit', { lastOkAt: null, failingSince: hoursAgo(3) }],
            ]),
            NOW
        );

        expect(result.map(source => source.group)).toEqual(['cftc']);
    });
});

describe('okByGroup', () => {
    it('같은 단위의 결과가 여럿이면 하나라도 실패면 실패다', () => {
        const result = okByGroup(
            [
                { group: 'kalshi', ok: true, detail: null },
                { group: 'kalshi', ok: false, detail: 'x' },
                { group: 'fred', ok: true, detail: null },
            ],
            [fredItem]
        );

        expect(Object.fromEntries(result)).toEqual({
            kalshi: false,
            fred: true,
        });
    });

    it('항상 항목이 있어야 하는 단위가 0건이면 호출이 성공해도 실패다', () => {
        const result = okByGroup(
            [
                { group: 'fred', ok: true, detail: null },
                { group: 'funding', ok: true, detail: null },
            ],
            [fredItem]
        );

        expect(Object.fromEntries(result)).toEqual({
            fred: true,
            funding: false,
        });
    });

    it('거래소가 대체돼도 funding 항목이 있으면 정상이다', () => {
        const result = okByGroup(
            [{ group: 'funding', ok: true, detail: null }],
            [{ ...fredItem, source: 'okx' }]
        );

        expect(result.get('funding')).toBe(true);
    });

    it('Kalshi·Polymarket은 항목이 없어도 정상이다', () => {
        const result = okByGroup(
            [
                { group: 'kalshi', ok: true, detail: null },
                { group: 'polymarket', ok: true, detail: null },
            ],
            []
        );

        expect(Object.fromEntries(result)).toEqual({
            kalshi: true,
            polymarket: true,
        });
    });
});

describe('healthUnitsOf', () => {
    it('FRED는 시리즈마다, 나머지는 단위 하나로 잰다', () => {
        expect(healthUnitsOf('fred')).toEqual(FRED_UNITS);
        expect(healthUnitsOf('zq')).toEqual(['zq']);
    });
});

describe('okByUnit', () => {
    it('빠진 시리즈만 실패고 나머지 FRED 시리즈는 정상이다', () => {
        const result = okByUnit(
            [
                {
                    group: 'fred',
                    ok: false,
                    detail: 'T10YIE:http:403',
                    failedParts: ['T10YIE'],
                },
                { group: 'kalshi', ok: true, detail: null },
            ],
            [fredItem]
        );

        expect(Object.fromEntries(result)).toEqual({
            ...Object.fromEntries(
                FRED_UNITS.map(unit => [unit, unit !== 'fred:T10YIE'])
            ),
            kalshi: true,
        });
    });

    it('빠진 시리즈를 싣지 않은 실패(시간 초과)는 FRED 시리즈 전부 실패다', () => {
        const result = okByUnit(
            [{ group: 'fred', ok: false, detail: 'timeout' }],
            []
        );

        expect([...result.values()]).toEqual(FRED_UNITS.map(() => false));
    });

    it('FRED 호출이 성공해도 항목이 0건이면 시리즈 전부 실패다', () => {
        const result = okByUnit(
            [{ group: 'fred', ok: true, detail: null }],
            []
        );

        expect([...result.values()]).toEqual(FRED_UNITS.map(() => false));
    });
});
