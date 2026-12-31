import {
    CALCULATION_ARGS,
    CALCULATION_KINDS,
    calculate,
    type Calculation,
    type CalculationKind,
    DIVIDEND_PAYMENTS_MAX,
    LEVERAGE_MAX,
    SPLIT_PRICES_MAX,
} from '@/features/agent-tools/lib/calculator';
import {
    CALCULATION_COMMON_NOTE,
    CALCULATION_NOTES,
} from '@/features/agent-tools/spec/calculationNotes';

function solve(args: Record<string, unknown>): Calculation {
    const outcome = calculate(args);
    if ('error' in outcome)
        throw new Error(`rejected: ${outcome.argument} ${outcome.reason}`);
    return outcome;
}

const VALID: Readonly<Record<CalculationKind, Record<string, unknown>>> = {
    average_cost: {
        quantity: 10,
        averagePrice: 100,
        addQuantity: 10,
        addPrice: 80,
    },
    pct_change: { from: 100, to: 80 },
    position_value: { quantity: 3, price: 33.33 },
    split_plan: { amount: 10_000_000, prices: [70_000, 65_000, 60_000] },
    dilution_price: {
        existingShares: 1_000_000,
        price: 10_000,
        newShares: 250_000,
        issuePrice: 8_000,
    },
    leverage: { entryPrice: 50_000, leverage: 10, direction: 'long' },
    dividend_income: { quantity: 100, dividendPerShare: 0.26, payments: 4 },
};

describe('calculate: 공통', () => {
    it('모든 kind가 입력을 되돌리고 산식 한 줄과 공통 안내를 싣는다', () => {
        for (const kind of CALCULATION_KINDS) {
            const outcome = solve({ kind, ...VALID[kind] });
            expect(outcome.kind).toBe(kind);
            expect(outcome.inputs).toEqual(VALID[kind]);
            expect(outcome.formula).not.toContain('\n');
            expect(outcome.formula).toContain('=');
            expect(outcome.notes[0]).toBe(CALCULATION_COMMON_NOTE);
        }
    });

    it('필수 인자가 하나라도 빠지면 그 이름을 알려 거절한다', () => {
        for (const kind of CALCULATION_KINDS)
            for (const name of CALCULATION_ARGS[kind].required)
                expect(
                    calculate({ kind, ...VALID[kind], [name]: undefined })
                ).toEqual({
                    error: 'invalid_args',
                    argument: name,
                    reason: `${name} is required for kind ${kind}`,
                });
    });

    it('모르는 kind는 거절한다', () => {
        for (const kind of [undefined, 'tax', 3])
            expect(calculate({ kind })).toMatchObject({
                error: 'invalid_args',
                argument: 'kind',
            });
    });

    it.each([
        ['문자열', '10', 'quantity must be a finite number'],
        ['NaN', Number.NaN, 'quantity must be a finite number'],
        [
            '무한대',
            Number.POSITIVE_INFINITY,
            'quantity must be a finite number',
        ],
        ['0', 0, 'quantity must be greater than 0'],
        ['음수', -1, 'quantity must be greater than 0'],
        ['상한 초과', 1e13 + 1, 'quantity must be at most 10000000000000'],
    ])('%s는 거절한다', (_label, quantity, reason) => {
        expect(
            calculate({ kind: 'position_value', quantity, price: 1 })
        ).toEqual({ error: 'invalid_args', argument: 'quantity', reason });
    });

    it('상한과 같은 값은 받는다', () => {
        expect(
            solve({ kind: 'position_value', quantity: 1e13, price: 1 }).result
        ).toEqual({ value: 1e13 });
    });

    it('정확히 낼 수 없을 만큼 큰 결과는 거절한다', () => {
        expect(
            calculate({ kind: 'position_value', quantity: 1e13, price: 1e12 })
        ).toEqual({
            error: 'invalid_args',
            argument: 'result',
            reason: 'the result is too large to give exactly; check the units of the inputs',
        });
    });

    it('퍼센트도 같은 한도를 넘으면 null로 새지 않고 거절된다', () => {
        const change = (from: number, to: number) =>
            calculate({ kind: 'pct_change', from, to });
        expect(change(Number.MIN_VALUE, 1)).toMatchObject({
            error: 'invalid_args',
            argument: 'result',
        });
        // (90,071,992,547,410 − 1) × 100 = 9,007,199,254,740,900은 한도(9,007,199,254,740,991) 안이다.
        expect(change(1, 90_071_992_547_410)).toMatchObject({
            result: { changePct: 9_007_199_254_740_900 },
        });
        expect(change(1, 90_071_992_547_411)).toMatchObject({
            argument: 'result',
        });
    });

    it('그 kind가 쓰지 않는 인자는 계산에 넣지 않고 알린다', () => {
        const outcome = solve({
            kind: 'pct_change',
            from: 100,
            to: 110,
            quantity: 5,
            fxRate: 1400,
            price: undefined,
        });
        expect(outcome.inputs).toEqual({ from: 100, to: 110 });
        expect(outcome.notes).toContain(
            CALCULATION_NOTES.ignored(['quantity', 'fxRate'], 'pct_change')
        );
        expect(solve({ kind: 'pct_change', from: 1, to: 2 }).notes).toEqual([
            CALCULATION_COMMON_NOTE,
        ]);
    });
});

describe('calculate: average_cost', () => {
    it('물타기 뒤 평단, 수량, 총액과 평단 변화율', () => {
        expect(
            solve({ kind: 'average_cost', ...VALID.average_cost }).result
        ).toEqual({
            newAveragePrice: 90,
            averageChangePct: -10,
            totalQuantity: 20,
            totalCost: 1800,
        });
    });

    it('현재가를 주면 평가 금액과 손익을 더한다', () => {
        expect(
            solve({
                kind: 'average_cost',
                ...VALID.average_cost,
                currentPrice: 81,
            }).result
        ).toMatchObject({ marketValue: 1620, pnl: -180, pnlPct: -10 });
        expect(
            solve({
                kind: 'average_cost',
                ...VALID.average_cost,
                currentPrice: 99,
            }).result
        ).toMatchObject({ marketValue: 1980, pnl: 180, pnlPct: 10 });
    });

    it('나누어떨어지지 않는 평단은 넷째 자리에서 한 번만 반올림한다', () => {
        expect(
            solve({
                kind: 'average_cost',
                quantity: 1,
                averagePrice: 72_000,
                addQuantity: 2,
                addPrice: 72_500,
            }).result
        ).toMatchObject({ newAveragePrice: 72_333.3333, totalCost: 217_000 });
    });

    it('소수 수량과 1달러 미만 가격에서도 오차가 드러나지 않는다', () => {
        expect(
            solve({
                kind: 'average_cost',
                quantity: 0.1,
                averagePrice: 0.1,
                addQuantity: 0.2,
                addPrice: 0.1,
            }).result
        ).toEqual({
            newAveragePrice: 0.1,
            averageChangePct: 0,
            totalQuantity: 0.3,
            totalCost: 0.03,
        });
    });
});

describe('calculate: pct_change', () => {
    it('떨어졌으면 본전까지 필요한 상승률을 준다', () => {
        expect(solve({ kind: 'pct_change', from: 100, to: 80 }).result).toEqual(
            { change: -20, changePct: -20, breakevenRisePct: 25 }
        );
        expect(solve({ kind: 'pct_change', from: 100, to: 50 }).result).toEqual(
            { change: -50, changePct: -50, breakevenRisePct: 100 }
        );
    });

    it('올랐거나 그대로면 본전 필드가 없다', () => {
        expect(solve({ kind: 'pct_change', from: 80, to: 100 }).result).toEqual(
            { change: 20, changePct: 25 }
        );
        expect(solve({ kind: 'pct_change', from: 7, to: 7 }).result).toEqual({
            change: 0,
            changePct: 0,
        });
    });

    it('0까지 떨어지면 되돌릴 상승률이 없다고 알린다', () => {
        const outcome = solve({ kind: 'pct_change', from: 10, to: 0 });
        expect(outcome.result).toEqual({
            change: -10,
            changePct: -100,
            breakevenRisePct: null,
        });
        expect(outcome.notes).toContain(CALCULATION_NOTES.pctChangeFromZero);
    });

    it('작은 변화율은 0으로 보이지 않는다', () => {
        expect(
            solve({ kind: 'pct_change', from: 30_000, to: 30_001 }).result
        ).toMatchObject({ changePct: 0.0033 });
    });

    it('기준값은 0보다 커야 하고 비교값은 음수일 수 없다', () => {
        expect(calculate({ kind: 'pct_change', from: 0, to: 1 })).toMatchObject(
            { argument: 'from', reason: 'from must be greater than 0' }
        );
        expect(
            calculate({ kind: 'pct_change', from: 1, to: -1 })
        ).toMatchObject({ argument: 'to', reason: 'to must be 0 or more' });
    });
});

describe('calculate: position_value', () => {
    it('반 센트 경계를 0에서 먼 쪽으로 올린다', () => {
        // 부동소수 곱은 1.0049999999999999라 1.00으로 내려간다.
        expect(
            solve({ kind: 'position_value', quantity: 1, price: 1.005 }).result
        ).toEqual({ value: 1.01 });
        expect(
            solve({ kind: 'position_value', quantity: 3, price: 33.33 }).result
        ).toEqual({ value: 99.99 });
    });

    it('환율을 주면 원화는 원 단위로 반올림하고 받은 환율이라고 알린다', () => {
        const outcome = solve({
            kind: 'position_value',
            quantity: 3,
            price: 33.33,
            fxRate: 1_432.5,
        });
        // 99.99 × 1432.5 = 143,235.675
        expect(outcome.result).toEqual({ value: 99.99, valueKrw: 143_236 });
        expect(outcome.inputs).toEqual({
            quantity: 3,
            price: 33.33,
            fxRate: 1_432.5,
        });
        expect(outcome.notes).toContain(CALCULATION_NOTES.fxKrw);
    });

    it('환율이 0이면 거절한다', () => {
        expect(
            calculate({
                kind: 'position_value',
                quantity: 1,
                price: 1,
                fxRate: 0,
            })
        ).toMatchObject({ argument: 'fxRate' });
    });
});

describe('calculate: split_plan', () => {
    it('금액을 균등하게 나눠 가격대별 수량과 평균 단가를 낸다', () => {
        const outcome = solve({
            kind: 'split_plan',
            amount: 900,
            prices: [10, 7.5, 5],
        });
        expect(outcome.result).toEqual({
            steps: [
                { price: 10, amount: 300, quantity: 30, wholeShares: 30 },
                { price: 7.5, amount: 300, quantity: 40, wholeShares: 40 },
                { price: 5, amount: 300, quantity: 60, wholeShares: 60 },
            ],
            totalQuantity: 130,
            averagePrice: 6.9231,
            inWholeShares: {
                quantity: 130,
                cost: 900,
                averagePrice: 6.9231,
                left: 0,
            },
        });
        expect(outcome.notes).toContain(CALCULATION_NOTES.splitExample);
        expect(outcome.notes).not.toContain(CALCULATION_NOTES.splitFx);
    });

    it('한 주 단위로는 버리고 남는 돈을 준다', () => {
        expect(
            solve({
                kind: 'split_plan',
                amount: 10_000_000,
                prices: [70_000, 65_000, 60_000],
            }).result
        ).toMatchObject({
            steps: [
                {
                    amount: 3_333_333.33,
                    quantity: 47.61904762,
                    wholeShares: 47,
                },
                { quantity: 51.28205128, wholeShares: 51 },
                { quantity: 55.55555556, wholeShares: 55 },
            ],
            // 47×70,000 + 51×65,000 + 55×60,000 = 9,905,000
            inWholeShares: {
                quantity: 153,
                cost: 9_905_000,
                averagePrice: 64_738.5621,
                left: 95_000,
            },
        });
    });

    it('한 주도 살 수 없으면 한 주 단위 평균 단가는 null이다', () => {
        expect(
            solve({ kind: 'split_plan', amount: 100, prices: [150, 120] })
                .result
        ).toMatchObject({
            inWholeShares: {
                quantity: 0,
                cost: 0,
                averagePrice: null,
                left: 100,
            },
        });
    });

    it('환율을 주면 원화 금액을 가격의 통화로 바꿔 나눈다', () => {
        const outcome = solve({
            kind: 'split_plan',
            amount: 2_800_000,
            prices: [200, 100],
            fxRate: 1_400,
        });
        expect(outcome.result).toMatchObject({
            steps: [
                { amount: 1_000, quantity: 5 },
                { amount: 1_000, quantity: 10 },
            ],
            averagePrice: 133.3333,
        });
        expect(outcome.notes).toContain(CALCULATION_NOTES.splitFx);
    });

    it('가격대는 1개에서 상한까지이고 모두 양수여야 한다', () => {
        const withPrices = (prices: unknown) =>
            calculate({ kind: 'split_plan', amount: 100, prices });
        expect(withPrices([10])).not.toHaveProperty('error');
        expect(
            withPrices(Array.from({ length: SPLIT_PRICES_MAX }, () => 10))
        ).not.toHaveProperty('error');
        const reason = `prices must be a list of 1 to ${SPLIT_PRICES_MAX} prices`;
        for (const bad of [
            [],
            Array.from({ length: SPLIT_PRICES_MAX + 1 }, () => 10),
            '10',
        ])
            expect(withPrices(bad)).toEqual({
                error: 'invalid_args',
                argument: 'prices',
                reason,
            });
        expect(withPrices([10, 0])).toEqual({
            error: 'invalid_args',
            argument: 'prices',
            reason: 'prices must hold valid prices: each must be greater than 0',
        });
    });
});

describe('calculate: dilution_price', () => {
    it('이론 주가, 지분 희석률, 조달 금액', () => {
        const outcome = solve({
            kind: 'dilution_price',
            ...VALID.dilution_price,
        });
        expect(outcome.result).toEqual({
            theoreticalPrice: 9_600,
            priceChangePct: -4,
            ownershipDilutionPct: 20,
            newSharesPctOfExisting: 25,
            totalShares: 1_250_000,
            proceeds: 2_000_000_000,
        });
        expect(outcome.notes).toContain(CALCULATION_NOTES.dilution);
    });

    it('무상증자는 발행가 0으로 계산한다', () => {
        expect(
            solve({
                kind: 'dilution_price',
                existingShares: 100,
                price: 1_000,
                newShares: 100,
                issuePrice: 0,
            }).result
        ).toMatchObject({
            theoreticalPrice: 500,
            priceChangePct: -50,
            proceeds: 0,
        });
    });

    it('대형주의 주식 수와 원화 주가도 정확히 낸다', () => {
        expect(
            solve({
                kind: 'dilution_price',
                existingShares: 5_969_782_550,
                price: 71_300,
                newShares: 1,
                issuePrice: 71_300,
            }).result
        ).toMatchObject({
            theoreticalPrice: 71_300,
            totalShares: 5_969_782_551,
        });
    });
});

describe('calculate: leverage', () => {
    it('롱과 숏의 청산 거리와 가격', () => {
        expect(solve({ kind: 'leverage', ...VALID.leverage }).result).toEqual({
            pnlOnMarginPctPerOnePctMove: 10,
            liquidationDistancePct: 10,
            liquidationPrice: 45_000,
        });
        expect(
            solve({
                kind: 'leverage',
                ...VALID.leverage,
                direction: 'short',
            }).result
        ).toMatchObject({ liquidationPrice: 55_000 });
    });

    it('현재가를 주면 방향에 맞는 손익과 남은 거리를 준다', () => {
        expect(
            solve({
                kind: 'leverage',
                ...VALID.leverage,
                currentPrice: 51_000,
            }).result
        ).toMatchObject({
            priceMovePct: 2,
            pnlOnMarginPct: 20,
            pastLiquidation: false,
            distanceToLiquidationPct: 11.76,
        });
        expect(
            solve({
                kind: 'leverage',
                ...VALID.leverage,
                direction: 'short',
                currentPrice: 51_000,
            }).result
        ).toMatchObject({
            priceMovePct: 2,
            pnlOnMarginPct: -20,
            pastLiquidation: false,
            distanceToLiquidationPct: 7.84,
        });
    });

    it.each([
        ['long', 45_000],
        ['long', 40_000],
        ['short', 55_000],
        ['short', 60_000],
    ])(
        '%s이 청산 가격에 닿은 %d에서는 손실이 -100%%에서 멈춘다',
        (direction, currentPrice) => {
            const outcome = solve({
                kind: 'leverage',
                ...VALID.leverage,
                direction,
                currentPrice,
            });
            expect(outcome.result).toMatchObject({
                pnlOnMarginPct: -100,
                pastLiquidation: true,
            });
            expect(outcome.result).not.toHaveProperty(
                'distanceToLiquidationPct'
            );
            expect(outcome.notes).toContain(CALCULATION_NOTES.pastLiquidation);
        }
    );

    it('청산 전이면 청산 안내를 붙이지 않는다', () => {
        const outcome = solve({
            kind: 'leverage',
            ...VALID.leverage,
            currentPrice: 45_001,
        });
        expect(outcome.result).toMatchObject({ pastLiquidation: false });
        expect(outcome.notes).toEqual([
            CALCULATION_COMMON_NOTE,
            CALCULATION_NOTES.leverage,
        ]);
    });

    it('3배처럼 나누어떨어지지 않는 배수', () => {
        expect(
            solve({
                kind: 'leverage',
                entryPrice: 100,
                leverage: 3,
                direction: 'long',
            }).result
        ).toMatchObject({
            liquidationDistancePct: 33.33,
            liquidationPrice: 66.6667,
        });
    });

    it('배수는 1에서 상한까지, 방향은 둘뿐이다', () => {
        const withLeverage = (leverage: number) =>
            calculate({ kind: 'leverage', ...VALID.leverage, leverage });
        expect(withLeverage(1)).toMatchObject({
            result: { liquidationPrice: 0, liquidationDistancePct: 100 },
        });
        expect(withLeverage(LEVERAGE_MAX)).not.toHaveProperty('error');
        expect(withLeverage(0.5)).toMatchObject({
            reason: 'leverage must be at least 1',
        });
        expect(withLeverage(LEVERAGE_MAX + 1)).toMatchObject({
            reason: `leverage must be at most ${LEVERAGE_MAX}`,
        });
        expect(
            calculate({
                kind: 'leverage',
                ...VALID.leverage,
                direction: 'up',
            })
        ).toEqual({
            error: 'invalid_args',
            argument: 'direction',
            reason: 'direction must be one of long, short',
        });
    });
});

describe('calculate: dividend_income', () => {
    it('회당 금액과 합계를 내고 세전이라고 알린다', () => {
        const outcome = solve({
            kind: 'dividend_income',
            ...VALID.dividend_income,
        });
        expect(outcome.result).toEqual({ perPayment: 26, total: 104 });
        expect(outcome.notes).toContain(CALCULATION_NOTES.dividend);
        expect(outcome.notes).not.toContain(CALCULATION_NOTES.fxKrw);
    });

    it('환율을 주면 합계를 원화로도 준다', () => {
        const outcome = solve({
            kind: 'dividend_income',
            quantity: 7,
            dividendPerShare: 0.485,
            payments: 12,
            fxRate: 1_401.3,
        });
        // 7 × 0.485 = 3.395, × 12 = 40.74, × 1,401.3 = 57,088.962
        expect(outcome.result).toEqual({
            perPayment: 3.4,
            total: 40.74,
            valueKrw: 57_089,
        });
        expect(outcome.notes).toContain(CALCULATION_NOTES.fxKrw);
    });

    it('지급 횟수는 1에서 상한까지의 정수다', () => {
        const withPayments = (payments: number) =>
            calculate({
                kind: 'dividend_income',
                ...VALID.dividend_income,
                payments,
            });
        expect(withPayments(DIVIDEND_PAYMENTS_MAX)).not.toHaveProperty('error');
        expect(withPayments(1.5)).toMatchObject({
            reason: 'payments must be a whole number',
        });
        expect(withPayments(DIVIDEND_PAYMENTS_MAX + 1)).toMatchObject({
            argument: 'payments',
        });
    });
});
