import { describe, expect, it } from 'vitest';
import {
    BTC_YEAR_LADDER,
    DVOL_BTC,
    DVOL_ETH,
    FUNDING_BTC,
    FUNDING_ETH,
    US10Y_MONTH_LADDER,
} from '@/entities/market-expectations/__tests__/fixtures/localRedisShapes';
import {
    buildExpectationsDisplay,
    parseMeaning,
    weekAgoSubjects,
} from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import type {
    ExpectationRowModel,
    ExpectationsDisplayInput,
} from '@/entities/market-expectations/lib/displayModel';
import {
    expectation,
    FIXTURE_AS_OF,
    fullInput,
} from '../fixtures/displayFixtures';

/** 로컬 Redis에 저장돼 있던 가격·코인 파생 항목을 얹은 입력. */
function storedInput(
    overrides: Partial<ExpectationsDisplayInput> = {}
): ExpectationsDisplayInput {
    const base = fullInput();
    return {
        ...base,
        showCryptoDerivs: true,
        latest: {
            ...base.latest,
            price_range: {
                asOf: FIXTURE_AS_OF,
                items: [US10Y_MONTH_LADDER, BTC_YEAR_LADDER],
            },
            crypto_derivs: {
                asOf: FIXTURE_AS_OF,
                items: [DVOL_BTC, DVOL_ETH, FUNDING_BTC, FUNDING_ETH],
            },
        },
        ...overrides,
    };
}

function rowOf(
    display: ReturnType<typeof buildExpectationsDisplay>,
    section: string,
    index: number
): ExpectationRowModel {
    const row = display.sections.find(entry => entry.id === section)?.rows[
        index
    ];
    if (row === undefined) throw new Error(`no row ${section}#${index}`);
    return row;
}

const barsOf = (row: ExpectationRowModel) =>
    row.value.kind === 'outcomes'
        ? row.value.bars.map(bar => [bar.label, bar.pct] as const)
        : [];

describe('구간 사다리의 빈틈 (저장된 10년물 월말 사다리)', () => {
    const display = buildExpectationsDisplay(storedInput());
    const bars = barsOf(rowOf(display, 'prices', 0));

    it('보이는 구간 사이에서 5% 미만이라 사라지던 칸을 0%로 남겨 범위가 이어진다', () => {
        const bounds = bars.map(([label]) =>
            label.kind === 'bounds' ? [label.lower, label.upper] : null
        );

        expect(bounds).toEqual([
            [null, 4.82],
            [4.82, 4.86],
            // 4.86~4.88, 4.88~4.9, 4.9~4.92가 모두 0%라 한 줄로 묶인다.
            [4.86, 4.92],
            [4.92, 4.98],
            [4.98, 5],
            [5, 5.04],
            [5.04, 5.08],
            [5.08, 5.12],
            [5.12, 5.14],
            [5.14, 5.24],
            [5.24, null],
        ]);
    });

    it('이웃한 구간은 위쪽 경계가 다음 구간의 아래쪽 경계와 같다', () => {
        const edges = bars.flatMap(([label]) =>
            label.kind === 'bounds' ? [label] : []
        );

        edges.slice(1).forEach((label, index) => {
            expect(label.lower).toBe(edges[index]?.upper);
        });
    });

    it('묶인 줄의 확률은 0%이고 1주 전 값이 없으면 null이다', () => {
        const merged = rowOf(display, 'prices', 0);
        if (merged.value.kind !== 'outcomes') throw new Error('outcomes');
        const gap = merged.value.bars[2];

        expect(gap?.pct).toBe(0);
        expect(gap?.belowMin).toBe(true);
        expect(gap?.weekAgoPct).toBeNull();
        expect(gap?.id).toContain('+');
    });

    it('양 끝의 0% 꼬리는 만들지 않는다', () => {
        const flat = expectation({
            ...US10Y_MONTH_LADDER,
            outcomes: [
                {
                    key: 'a',
                    label: null,
                    bounds: { lower: null, upper: 1, unit: '%' },
                    prob: 0,
                },
                {
                    key: 'b',
                    label: null,
                    bounds: { lower: 1, upper: 2, unit: '%' },
                    prob: 0.5,
                },
                {
                    key: 'c',
                    label: null,
                    bounds: { lower: 2, upper: 3, unit: '%' },
                    prob: 0,
                },
                {
                    key: 'd',
                    label: null,
                    bounds: { lower: 3, upper: 4, unit: '%' },
                    prob: 0.5,
                },
                {
                    key: 'e',
                    label: null,
                    bounds: { lower: 4, upper: null, unit: '%' },
                    prob: 0,
                },
            ],
        });
        const input = storedInput();
        const display = buildExpectationsDisplay({
            ...input,
            latest: {
                ...input.latest,
                price_range: { asOf: FIXTURE_AS_OF, items: [flat] },
            },
        });

        expect(
            barsOf(rowOf(display, 'prices', 0)).map(([label, pct]) => [
                label.kind === 'bounds' ? label.lower : 'x',
                pct,
            ])
        ).toEqual([
            [1, 50],
            [2, 0],
            [3, 50],
        ]);
    });

    it('1주 전 값이 있으면 묶인 줄에는 칸별 1주 전 값의 합이 붙는다', () => {
        const weekAgo = {
            'us10y-month:2026-12-31': [
                {
                    source: 'kalshi' as const,
                    scalar: null,
                    outcomes: [
                        { key: 'b:4.86%-4.88%', label: null, prob: 0.05 },
                        { key: 'b:4.88%-4.9%', label: null, prob: 0 },
                        { key: 'b:4.9%-4.92%', label: null, prob: 0.05 },
                    ],
                },
            ],
        };
        const withWeekAgo = buildExpectationsDisplay(storedInput({ weekAgo }));
        const merged = rowOf(withWeekAgo, 'prices', 0);
        if (merged.value.kind !== 'outcomes') throw new Error('outcomes');

        expect(merged.value.bars[2]?.weekAgoPct).toBe(10);
    });

    it('묶인 줄이 5% 미만이면 belowMin으로 표시하고 1주 전 합이 5% 미만이면 weekAgoBelowMin도 붙는다', () => {
        const weekAgo = {
            'us10y-month:2026-12-31': [
                {
                    source: 'kalshi' as const,
                    scalar: null,
                    outcomes: [
                        { key: 'b:4.86%-4.88%', label: null, prob: 0.01 },
                        { key: 'b:4.88%-4.9%', label: null, prob: 0 },
                        { key: 'b:4.9%-4.92%', label: null, prob: 0.01 },
                    ],
                },
            ],
        };
        const merged = rowOf(
            buildExpectationsDisplay(storedInput({ weekAgo })),
            'prices',
            0
        );
        if (merged.value.kind !== 'outcomes') throw new Error('outcomes');

        expect(merged.value.bars[2]).toMatchObject({
            pct: 0,
            belowMin: true,
            weekAgoPct: 0,
            weekAgoBelowMin: true,
        });
    });

    it('묶은 합이 5% 이상이면 묶지 않고 칸마다 반올림해 보인다', () => {
        const ladder = (probs: readonly number[]) =>
            expectation({
                ...US10Y_MONTH_LADDER,
                outcomes: [
                    {
                        key: 'lo',
                        label: null,
                        bounds: { lower: null, upper: 1, unit: '%' },
                        prob: 0.4,
                    },
                    ...probs.map((prob, index) => ({
                        key: `m${index}`,
                        label: null,
                        bounds: {
                            lower: 1 + index,
                            upper: 2 + index,
                            unit: '%',
                        },
                        prob,
                    })),
                    {
                        key: 'hi',
                        label: null,
                        bounds: {
                            lower: 1 + probs.length,
                            upper: null,
                            unit: '%',
                        },
                        prob: 0.4,
                    },
                ],
            });
        const rowFor = (probs: readonly number[]) => {
            const input = storedInput();
            return rowOf(
                buildExpectationsDisplay({
                    ...input,
                    latest: {
                        ...input.latest,
                        price_range: {
                            asOf: FIXTURE_AS_OF,
                            items: [ladder(probs)],
                        },
                    },
                }),
                'prices',
                0
            );
        };

        // 2% + 2% + 2% = 6%: 칸마다 5% 미만이지만 합은 5% 이상이다.
        expect(
            barsOf(rowFor([0.02, 0.02, 0.02])).map(([label, pct]) => [
                label.kind === 'bounds' ? label.lower : 'x',
                pct,
            ])
        ).toEqual([
            [null, 40],
            [1, 0],
            [2, 0],
            [3, 0],
            [4, 40],
        ]);
        // 1% + 1% + 1% = 3%: 한 줄로 묶여 "5% 미만"이다.
        const merged = rowFor([0.01, 0.01, 0.01]);
        if (merged.value.kind !== 'outcomes') throw new Error('outcomes');
        expect(merged.value.bars).toHaveLength(3);
        expect(merged.value.bars[1]).toMatchObject({
            pct: 0,
            belowMin: true,
        });
    });

    it('연준 결과처럼 구간이 아닌 막대는 지금처럼 5% 미만을 뺀다', () => {
        const fomc = buildExpectationsDisplay(storedInput());
        const rates = fomc.sections.find(entry => entry.id === 'rates');

        expect(
            rates?.rows.every(row =>
                row.value.kind === 'outcomes'
                    ? row.value.bars.every(bar => bar.pct >= 5)
                    : true
            )
        ).toBe(true);
    });
});

describe('영어 구간 이름 (저장된 비트코인 연말 사다리)', () => {
    const display = buildExpectationsDisplay(storedInput());
    const bars = barsOf(rowOf(display, 'prices', 1));

    it('영어 문장이던 구간 이름을 달러 경계로 읽어 다른 구간과 같은 모양으로 그린다', () => {
        expect(bars.map(([label]) => label)).toEqual([
            { kind: 'bounds', lower: 30000, upper: 35000, unit: '$' },
            { kind: 'bounds', lower: 35000, upper: 40000, unit: '$' },
            { kind: 'bounds', lower: 40000, upper: 45000, unit: '$' },
            { kind: 'bounds', lower: 45000, upper: 50000, unit: '$' },
            { kind: 'bounds', lower: 50000, upper: 55000, unit: '$' },
            { kind: 'bounds', lower: 55000, upper: 60000, unit: '$' },
            { kind: 'bounds', lower: 60000, upper: 65000, unit: '$' },
        ]);
    });

    it('확률은 5%p 단위이고 영어 원문이 라벨로 남지 않는다', () => {
        expect(bars.map(([, pct]) => pct)).toEqual([5, 10, 20, 30, 20, 10, 5]);
        expect(bars.some(([label]) => label.kind === 'raw')).toBe(false);
    });
});

describe('퍼센트 모양의 영어 구간 이름', () => {
    it('가격 대상이 아니면 달러를 붙이지 않는다', () => {
        const percentLadder = expectation({
            ...US10Y_MONTH_LADDER,
            outcomes: [
                { key: 'a', label: '3 to 3.99', prob: 0.5 },
                { key: 'b', label: '4 or above', prob: 0.5 },
            ],
        });
        const input = storedInput();
        const display = buildExpectationsDisplay({
            ...input,
            latest: {
                ...input.latest,
                price_range: { asOf: FIXTURE_AS_OF, items: [percentLadder] },
            },
        });

        expect(
            barsOf(rowOf(display, 'prices', 0)).map(([label]) => label)
        ).toEqual([
            { kind: 'bounds', lower: 3, upper: 3.99, unit: '', digits: 2 },
            { kind: 'bounds', lower: 4, upper: null, unit: '', digits: 2 },
        ]);
    });
});

describe('구간 사다리 소수 자릿수', () => {
    it('3.9~4와 4~4.1이 한 사다리에 있으면 모두 소수 첫째 자리로 맞춘다', () => {
        const ladder = expectation({
            ...US10Y_MONTH_LADDER,
            outcomes: [
                {
                    key: 'a',
                    label: null,
                    bounds: { lower: 3.8, upper: 3.9, unit: '%' },
                    prob: 0.2,
                },
                {
                    key: 'b',
                    label: null,
                    bounds: { lower: 3.9, upper: 4, unit: '%' },
                    prob: 0.4,
                },
                {
                    key: 'c',
                    label: null,
                    bounds: { lower: 4, upper: 4.1, unit: '%' },
                    prob: 0.4,
                },
            ],
        });
        const input = storedInput();
        const display = buildExpectationsDisplay({
            ...input,
            latest: {
                ...input.latest,
                price_range: { asOf: FIXTURE_AS_OF, items: [ladder] },
            },
        });

        expect(
            barsOf(rowOf(display, 'prices', 0)).map(([label]) => label)
        ).toEqual([
            { kind: 'bounds', lower: 3.8, upper: 3.9, unit: '%', digits: 1 },
            { kind: 'bounds', lower: 3.9, upper: 4, unit: '%', digits: 1 },
            { kind: 'bounds', lower: 4, upper: 4.1, unit: '%', digits: 1 },
        ]);
    });
});

describe('코인 파생 구역 (저장된 DVOL·펀딩비)', () => {
    const display = buildExpectationsDisplay(storedInput());
    const crypto = display.sections.find(section => section.id === 'crypto');

    it('구역이 있고 변동성 다음에 펀딩비 순으로 네 줄이다', () => {
        expect(crypto?.rows.map(row => row.meaning)).toEqual([
            { kind: 'crypto', metric: 'dvol', asset: 'BTC' },
            { kind: 'crypto', metric: 'dvol', asset: 'ETH' },
            { kind: 'crypto', metric: 'funding', asset: 'BTC' },
            { kind: 'crypto', metric: 'funding', asset: 'ETH' },
        ]);
    });

    it('값 종류와 설명 종류가 줄마다 맞고 출처는 파생상품 시장이다', () => {
        expect(
            crypto?.rows.map(row => [
                row.value.kind === 'scalar' ? row.value.scalarKind : null,
                row.tip,
                row.sourceKind,
            ])
        ).toEqual([
            ['percent', 'dvol', 'derivatives'],
            ['percent', 'dvol', 'derivatives'],
            ['fundingRate', 'funding', 'derivatives'],
            ['fundingRate', 'funding', 'derivatives'],
        ]);
        expect(crypto?.rows[0]?.value).toMatchObject({ value: 73.11 });
        expect(crypto?.rows[2]?.value).toMatchObject({
            value: 0.007784999999999999,
        });
    });

    it('반영 판정과 거래 적음 표시는 없다', () => {
        expect(
            crypto?.rows.every(row => row.reflection === null && !row.thin)
        ).toBe(true);
    });

    it('구역 순서는 포지션 다음 마지막이다', () => {
        expect(display.sections.map(section => section.id)).toEqual([
            'rates',
            'macro',
            'prices',
            'bonds',
            'positioning',
            'crypto',
        ]);
    });

    it('코인 파생이 없으면 구역도 없다(데이터가 있을 때만)', () => {
        const input = storedInput();
        const without = buildExpectationsDisplay({
            ...input,
            latest: { ...input.latest, crypto_derivs: null },
        });

        expect(without.sections.some(section => section.id === 'crypto')).toBe(
            false
        );
    });

    it('표시 출처가 아닌 거래소의 값은 구역에 오르지 않는다', () => {
        const input = storedInput();
        const hidden = buildExpectationsDisplay({
            ...input,
            latest: {
                ...input.latest,
                crypto_derivs: {
                    asOf: FIXTURE_AS_OF,
                    items: [
                        expectation({
                            ...FUNDING_BTC,
                            source: 'zq',
                        }),
                    ],
                },
            },
        });

        expect(hidden.sections.some(section => section.id === 'crypto')).toBe(
            false
        );
    });

    it('1주 전 값을 물어볼 대상에 코인 파생이 들어간다', () => {
        const input = storedInput();

        expect(weekAgoSubjects(input)).toEqual(
            expect.arrayContaining([
                'dvol:BTC',
                'dvol:ETH',
                'funding:BTC',
                'funding:ETH',
            ])
        );
    });

    it('색인 판정의 구역 수에 코인 파생도 센다', () => {
        expect(display.sections.length).toBeGreaterThanOrEqual(3);
    });
});

describe('코인 파생 공개 표시를 끄면', () => {
    const off = storedInput({ showCryptoDerivs: false });

    it('구역이 없고 다른 구역은 그대로다', () => {
        const display = buildExpectationsDisplay(off);

        expect(display.sections.map(section => section.id)).toEqual([
            'rates',
            'macro',
            'prices',
            'bonds',
            'positioning',
        ]);
        expect(JSON.stringify(display)).not.toMatch(/dvol|funding|crypto/i);
    });

    it('1주 전 값도 코인 파생 대상은 묻지 않는다', () => {
        const subjects = weekAgoSubjects(off);

        expect(subjects.some(subject => /^(dvol|funding):/.test(subject))).toBe(
            false
        );
    });

    it('옵션을 주지 않으면 설정값(현재 꺼짐)을 따른다', () => {
        const { showCryptoDerivs: _omitted, ...input } = off;

        expect(
            buildExpectationsDisplay(input).sections.some(
                section => section.id === 'crypto'
            )
        ).toBe(false);
    });
});

describe('parseMeaning 코인 파생', () => {
    it('dvol과 funding 접두사를 코인 의미로 읽고 자산 코드가 없으면 원문으로 둔다', () => {
        expect(parseMeaning(DVOL_ETH)).toEqual({
            kind: 'crypto',
            metric: 'dvol',
            asset: 'ETH',
        });
        expect(
            parseMeaning(expectation({ ...FUNDING_BTC, subject: 'funding' }))
        ).toEqual({ kind: 'raw', text: 'funding' });
    });
});
