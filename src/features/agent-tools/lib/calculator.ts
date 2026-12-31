import {
    CALCULATION_COMMON_NOTE,
    CALCULATION_FORMULAS,
    CALCULATION_NOTES,
    CALCULATION_REJECTIONS as REJECT,
} from '@/features/agent-tools/spec/calculationNotes';
import {
    add,
    compare,
    divide,
    type Exact,
    exact,
    floor,
    multiply,
    roundExact,
    subtract,
} from './exactDecimal';

/**
 * `calculate` 도구의 산식. 입출력도 시세 조회도 없는 순수 함수이고, 분수로 끝까지 정확히 계산한 뒤 결과를 낼 때 한 번만
 * 반올림한다(`exactDecimal.ts`).
 */

/** 계산기가 아는 산식의 이름. */
export const CALCULATION_KINDS = [
    'average_cost',
    'pct_change',
    'position_value',
    'split_plan',
    'dilution_price',
    'leverage',
    'dividend_income',
] as const;
/** {@link CALCULATION_KINDS} 중 하나. */
export type CalculationKind = (typeof CALCULATION_KINDS)[number];

/** 증거금 포지션의 방향. */
export const CALCULATION_DIRECTIONS = ['long', 'short'] as const;
type Direction = (typeof CALCULATION_DIRECTIONS)[number];

/** 분할 매수 가격대 수의 상한. */
export const SPLIT_PRICES_MAX = 10;
/** 배수의 상한. 거래소들이 여는 가장 높은 배수를 덮는다. */
export const LEVERAGE_MAX = 200;
/** 배당 지급 횟수의 상한(일 단위 지급 1년치). */
export const DIVIDEND_PAYMENTS_MAX = 366;

interface FieldRule {
    readonly max: number;
    /** 0을 받는가. 받지 않으면 0보다 커야 한다. */
    readonly allowZero?: true;
    /** 0보다 큰 하한. */
    readonly min?: number;
    readonly integer?: true;
}

const QUANTITY_MAX = 1e13;
const PRICE_MAX = 1e12;
const AMOUNT_MAX = 1e15;
const FX_RATE_MAX = 1e6;

const FIELD_RULES = {
    quantity: { max: QUANTITY_MAX },
    averagePrice: { max: PRICE_MAX },
    addQuantity: { max: QUANTITY_MAX },
    addPrice: { max: PRICE_MAX },
    currentPrice: { max: PRICE_MAX },
    from: { max: AMOUNT_MAX },
    to: { max: AMOUNT_MAX, allowZero: true },
    price: { max: PRICE_MAX },
    fxRate: { max: FX_RATE_MAX },
    amount: { max: AMOUNT_MAX },
    existingShares: { max: QUANTITY_MAX },
    newShares: { max: QUANTITY_MAX },
    issuePrice: { max: PRICE_MAX, allowZero: true },
    entryPrice: { max: PRICE_MAX },
    leverage: { max: LEVERAGE_MAX, min: 1 },
    dividendPerShare: { max: PRICE_MAX },
    payments: { max: DIVIDEND_PAYMENTS_MAX, min: 1, integer: true },
} as const satisfies Record<string, FieldRule>;
type Field = keyof typeof FIELD_RULES;

/** 숫자가 아닌 인자. */
type SpecialField = 'prices' | 'direction';

interface KindArgs {
    readonly required: readonly (Field | SpecialField)[];
    readonly optional: readonly Field[];
}

/** `kind`마다 쓰는 인자. 도구 설명(`spec/calculate.ts`)도 이 표에서 만든다. */
export const CALCULATION_ARGS: Readonly<Record<CalculationKind, KindArgs>> = {
    average_cost: {
        required: ['quantity', 'averagePrice', 'addQuantity', 'addPrice'],
        optional: ['currentPrice'],
    },
    pct_change: { required: ['from', 'to'], optional: [] },
    position_value: { required: ['quantity', 'price'], optional: ['fxRate'] },
    split_plan: { required: ['amount', 'prices'], optional: ['fxRate'] },
    dilution_price: {
        required: ['existingShares', 'price', 'newShares', 'issuePrice'],
        optional: [],
    },
    leverage: {
        required: ['entryPrice', 'leverage', 'direction'],
        optional: ['currentPrice'],
    },
    dividend_income: {
        required: ['quantity', 'dividendPerShare', 'payments'],
        optional: ['fxRate'],
    },
};

/** 고칠 인자를 알려 주는 거절. 값을 자르거나 고쳐 쓰지 않는다. */
interface CalculationInvalid {
    error: 'invalid_args';
    argument: string;
    reason: string;
}

/** 계산 결과. 문구(`formula`, `notes`)는 `spec/calculationNotes.ts`가 갖는다. */
export interface Calculation {
    kind: CalculationKind;
    inputs: Record<string, unknown>;
    result: Record<string, unknown>;
    formula: string;
    notes: string[];
}

type CalculationBody = Pick<Calculation, 'result' | 'notes'>;

const HUNDRED = exact(100);
const ONE = exact(1);
const ZERO = exact(0);

/** 결과 금액이 이 값을 넘으면 number로 정확히 낼 수 없다. */
const RESULT_MAX = exact(Number.MAX_SAFE_INTEGER);

const PRICE_DECIMALS = 4;
const QUANTITY_DECIMALS = 8;
const AMOUNT_DECIMALS = 2;
const PERCENT_DECIMALS = 2;
const SMALL_VALUE_DIGITS = 6;
const SMALL_PERCENT_DIGITS = 2;

class ResultTooLargeError extends Error {}

/** number로 정확히 낼 수 없을 만큼 큰 결과를 막는다. */
function assertRepresentable(value: Exact): void {
    if (compare(value, RESULT_MAX) > 0) throw new ResultTooLargeError();
}

const rounded = (value: Exact, decimals: number): number => {
    assertRepresentable(value);
    return roundExact(value, decimals, SMALL_VALUE_DIGITS);
};
const amountOf = (value: Exact): number => rounded(value, AMOUNT_DECIMALS);
const priceOf = (value: Exact): number => rounded(value, PRICE_DECIMALS);
const quantityOf = (value: Exact): number => rounded(value, QUANTITY_DECIMALS);
/** 원화는 소수 단위가 없다. */
const wonOf = (value: Exact): number => rounded(value, 0);
function percentOf(ratio: Exact): number {
    const percent = multiply(ratio, HUNDRED);
    assertRepresentable(percent);
    return roundExact(percent, PERCENT_DECIMALS, SMALL_PERCENT_DIGITS);
}

const invalid = (argument: string, reason: string): CalculationInvalid => ({
    error: 'invalid_args',
    argument,
    reason,
});

/** 규칙에 맞는 숫자면 `null`, 아니면 이유. */
function numberProblem(value: unknown, rule: FieldRule): string | null {
    if (typeof value !== 'number' || !Number.isFinite(value))
        return REJECT.notFinite;
    if (rule.integer === true && !Number.isInteger(value))
        return REJECT.notWhole;
    if (rule.allowZero === true && value < 0) return REJECT.negative;
    if (rule.allowZero !== true && value <= 0) return REJECT.notPositive;
    if (rule.min !== undefined && value < rule.min)
        return REJECT.below(rule.min);
    return value > rule.max ? REJECT.above(rule.max) : null;
}

function pricesProblem(value: unknown): string | null {
    if (
        !Array.isArray(value) ||
        value.length === 0 ||
        value.length > SPLIT_PRICES_MAX
    )
        return REJECT.notPriceList(SPLIT_PRICES_MAX);
    const problem = value
        .map(price => numberProblem(price, FIELD_RULES.price))
        .find(found => found !== null);
    return problem === undefined ? null : REJECT.badPrice(problem);
}

const isDirection = (value: unknown): value is Direction =>
    CALCULATION_DIRECTIONS.some(direction => direction === value);

function problemOf(name: Field | SpecialField, value: unknown): string | null {
    if (name === 'prices') return pricesProblem(value);
    if (name === 'direction')
        return isDirection(value)
            ? null
            : REJECT.notOneOf(CALCULATION_DIRECTIONS);
    return numberProblem(value, FIELD_RULES[name]);
}

/** 검증을 마친 인자. 읽는 쪽은 `CALCULATION_ARGS`가 요구한 이름만 읽는다. */
interface Inputs {
    /** 필수 숫자. */
    of: (name: Field) => Exact;
    /** 선택 숫자. 없으면 `null`. */
    maybe: (name: Field) => Exact | null;
    prices: readonly Exact[];
    direction: Direction;
}

function inputsOf(args: Record<string, unknown>): Inputs {
    const maybe = (name: Field): Exact | null =>
        typeof args[name] === 'number' ? exact(args[name]) : null;
    return {
        maybe,
        of: name => {
            const value = maybe(name);
            if (value === null)
                throw new Error(`calculator: ${name} was not validated`);
            return value;
        },
        prices: Array.isArray(args.prices) ? args.prices.map(exact) : [],
        direction: args.direction === 'short' ? 'short' : 'long',
    };
}

const ratioChange = (from: Exact, to: Exact): Exact =>
    divide(subtract(to, from), from);

function averageCost({ of, maybe }: Inputs): CalculationBody {
    const quantity = of('quantity');
    const addQuantity = of('addQuantity');
    const averagePrice = of('averagePrice');
    const totalQuantity = add(quantity, addQuantity);
    const totalCost = add(
        multiply(quantity, averagePrice),
        multiply(addQuantity, of('addPrice'))
    );
    const newAverage = divide(totalCost, totalQuantity);
    const currentPrice = maybe('currentPrice');
    const valuation =
        currentPrice === null
            ? {}
            : {
                  marketValue: amountOf(multiply(totalQuantity, currentPrice)),
                  pnl: amountOf(
                      subtract(multiply(totalQuantity, currentPrice), totalCost)
                  ),
                  pnlPct: percentOf(ratioChange(newAverage, currentPrice)),
              };
    return {
        result: {
            newAveragePrice: priceOf(newAverage),
            averageChangePct: percentOf(ratioChange(averagePrice, newAverage)),
            totalQuantity: quantityOf(totalQuantity),
            totalCost: amountOf(totalCost),
            ...valuation,
        },
        notes: [],
    };
}

function pctChange({ of }: Inputs): CalculationBody {
    const from = of('from');
    const to = of('to');
    const isLoss = compare(to, from) < 0;
    const isZero = compare(to, ZERO) === 0;
    return {
        result: {
            change: amountOf(subtract(to, from)),
            changePct: percentOf(ratioChange(from, to)),
            ...(isLoss
                ? {
                      breakevenRisePct: isZero
                          ? null
                          : percentOf(ratioChange(to, from)),
                  }
                : {}),
        },
        notes: isZero ? [CALCULATION_NOTES.pctChangeFromZero] : [],
    };
}

function positionValue({ of, maybe }: Inputs): CalculationBody {
    const value = multiply(of('quantity'), of('price'));
    const fxRate = maybe('fxRate');
    return {
        result: {
            value: amountOf(value),
            ...(fxRate === null
                ? {}
                : { valueKrw: wonOf(multiply(value, fxRate)) }),
        },
        notes: fxRate === null ? [] : [CALCULATION_NOTES.fxKrw],
    };
}

const sum = (values: readonly Exact[]): Exact => values.reduce(add, ZERO);

function splitPlan({ of, maybe, prices }: Inputs): CalculationBody {
    const fxRate = maybe('fxRate');
    const budget =
        fxRate === null ? of('amount') : divide(of('amount'), fxRate);
    const perPrice = divide(budget, exact(prices.length));
    const steps = prices.map(price => {
        const quantity = divide(perPrice, price);
        const whole = floor(quantity);
        return { price, quantity, whole, wholeCost: multiply(whole, price) };
    });
    const totalQuantity = sum(steps.map(step => step.quantity));
    const wholeQuantity = sum(steps.map(step => step.whole));
    const wholeCost = sum(steps.map(step => step.wholeCost));
    return {
        result: {
            steps: steps.map(step => ({
                price: priceOf(step.price),
                amount: amountOf(perPrice),
                quantity: quantityOf(step.quantity),
                wholeShares: quantityOf(step.whole),
            })),
            totalQuantity: quantityOf(totalQuantity),
            averagePrice: priceOf(divide(budget, totalQuantity)),
            inWholeShares: {
                quantity: quantityOf(wholeQuantity),
                cost: amountOf(wholeCost),
                averagePrice:
                    compare(wholeQuantity, ZERO) === 0
                        ? null
                        : priceOf(divide(wholeCost, wholeQuantity)),
                left: amountOf(subtract(budget, wholeCost)),
            },
        },
        notes: [
            CALCULATION_NOTES.splitExample,
            ...(fxRate === null ? [] : [CALCULATION_NOTES.splitFx]),
        ],
    };
}

function dilutionPrice({ of }: Inputs): CalculationBody {
    const existingShares = of('existingShares');
    const newShares = of('newShares');
    const price = of('price');
    const proceeds = multiply(newShares, of('issuePrice'));
    const totalShares = add(existingShares, newShares);
    const theoretical = divide(
        add(multiply(existingShares, price), proceeds),
        totalShares
    );
    return {
        result: {
            theoreticalPrice: priceOf(theoretical),
            priceChangePct: percentOf(ratioChange(price, theoretical)),
            ownershipDilutionPct: percentOf(divide(newShares, totalShares)),
            newSharesPctOfExisting: percentOf(
                divide(newShares, existingShares)
            ),
            totalShares: quantityOf(totalShares),
            proceeds: amountOf(proceeds),
        },
        notes: [CALCULATION_NOTES.dilution],
    };
}

function leveragePosition({ of, maybe, direction }: Inputs): CalculationBody {
    const entryPrice = of('entryPrice');
    const leverage = of('leverage');
    const distance = divide(ONE, leverage);
    const liquidationPrice = multiply(
        entryPrice,
        direction === 'long' ? subtract(ONE, distance) : add(ONE, distance)
    );
    const currentPrice = maybe('currentPrice');
    const now =
        currentPrice === null
            ? null
            : leverageAt({
                  entryPrice,
                  leverage,
                  direction,
                  liquidationPrice,
                  currentPrice,
              });
    return {
        result: {
            pnlOnMarginPctPerOnePctMove: percentOf(divide(leverage, HUNDRED)),
            liquidationDistancePct: percentOf(distance),
            liquidationPrice: priceOf(liquidationPrice),
            ...now?.result,
        },
        notes: [
            CALCULATION_NOTES.leverage,
            ...(now?.pastLiquidation === true
                ? [CALCULATION_NOTES.pastLiquidation]
                : []),
        ],
    };
}

/** 지금 가격에서의 손익과 청산까지 남은 거리. 이미 증거금을 다 잃은 가격이면 손실을 -100%에서 멈춘다. */
function leverageAt(position: {
    entryPrice: Exact;
    leverage: Exact;
    direction: Direction;
    liquidationPrice: Exact;
    currentPrice: Exact;
}): { result: Record<string, unknown>; pastLiquidation: boolean } {
    const { entryPrice, leverage, direction, liquidationPrice, currentPrice } =
        position;
    const isLong = direction === 'long';
    const move = ratioChange(entryPrice, currentPrice);
    const gain = multiply(isLong ? move : subtract(ZERO, move), leverage);
    const toLiquidation = isLong
        ? subtract(currentPrice, liquidationPrice)
        : subtract(liquidationPrice, currentPrice);
    const pastLiquidation = compare(toLiquidation, ZERO) <= 0;
    return {
        pastLiquidation,
        result: {
            priceMovePct: percentOf(move),
            pnlOnMarginPct: pastLiquidation ? -100 : percentOf(gain),
            pastLiquidation,
            ...(pastLiquidation
                ? {}
                : {
                      distanceToLiquidationPct: percentOf(
                          divide(toLiquidation, currentPrice)
                      ),
                  }),
        },
    };
}

function dividendIncome({ of, maybe }: Inputs): CalculationBody {
    const perPayment = multiply(of('quantity'), of('dividendPerShare'));
    const total = multiply(perPayment, of('payments'));
    const fxRate = maybe('fxRate');
    return {
        result: {
            perPayment: amountOf(perPayment),
            total: amountOf(total),
            ...(fxRate === null
                ? {}
                : { valueKrw: wonOf(multiply(total, fxRate)) }),
        },
        notes: [
            CALCULATION_NOTES.dividend,
            ...(fxRate === null ? [] : [CALCULATION_NOTES.fxKrw]),
        ],
    };
}

const CALCULATORS: Readonly<
    Record<CalculationKind, (inputs: Inputs) => CalculationBody>
> = {
    average_cost: averageCost,
    pct_change: pctChange,
    position_value: positionValue,
    split_plan: splitPlan,
    dilution_price: dilutionPrice,
    leverage: leveragePosition,
    dividend_income: dividendIncome,
};

const isCalculationKind = (value: unknown): value is CalculationKind =>
    CALCULATION_KINDS.some(kind => kind === value);

/**
 * `kind`의 산식을 계산한다. 필요한 인자가 없거나 범위를 벗어나면 어느 인자를 고칠지 알려 거절하고, 그 `kind`가 쓰지 않는
 * 인자는 계산에 넣지 않았다고 `notes`에 적는다.
 */
export function calculate(
    args: Record<string, unknown>
): Calculation | CalculationInvalid {
    const { kind } = args;
    if (!isCalculationKind(kind))
        return invalid('kind', REJECT.notOneOf(CALCULATION_KINDS));
    const { required, optional } = CALCULATION_ARGS[kind];
    const used = [
        ...required,
        ...optional.filter(name => args[name] !== undefined),
    ];
    const problems = used.flatMap(name => {
        const reason =
            args[name] === undefined
                ? REJECT.required(kind)
                : problemOf(name, args[name]);
        return reason === null ? [] : [invalid(name, `${name} ${reason}`)];
    });
    const [problem] = problems;
    if (problem !== undefined) return problem;

    const usedNames = new Set<string>(['kind', ...used]);
    const ignored = Object.keys(args).filter(
        name => args[name] !== undefined && !usedNames.has(name)
    );
    try {
        const { result, notes } = CALCULATORS[kind](inputsOf(args));
        return {
            kind,
            inputs: Object.fromEntries(used.map(name => [name, args[name]])),
            result,
            formula: CALCULATION_FORMULAS[kind],
            notes: [
                CALCULATION_COMMON_NOTE,
                ...notes,
                ...(ignored.length > 0
                    ? [CALCULATION_NOTES.ignored(ignored, kind)]
                    : []),
            ],
        };
    } catch (error) {
        if (error instanceof ResultTooLargeError)
            return invalid('result', REJECT.tooLarge);
        throw error;
    }
}
