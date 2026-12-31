/**
 * `calculate` 결과의 `notes`·`formula`와 거절 이유 문구. 명세(`calculate.ts`)가 계산기의 인자 표를 읽고 계산기가 이 문구를 읽으므로, 순환을
 * 만들지 않게 명세와 따로 둔다. 문구를 바꾸면 `AGENT_TOOLSET_VERSION`을 올린다.
 */

/** 결과를 읽는 법. 모든 `kind`에 붙는다. */
export const CALCULATION_COMMON_NOTE =
    'Calculated exactly from the inputs and rounded only once at the end: amounts to 2 decimals (valueKrw to whole won), prices to 4, quantities to 8, percentages to 2; a value below 1 keeps significant digits instead. This is arithmetic on the numbers given, not a recommendation.';

/** `kind`나 입력에 따라 붙는 주의. */
export const CALCULATION_NOTES = {
    pctChangeFromZero:
        'breakevenRisePct is null: a value of 0 cannot rise back by a percentage.',
    splitExample:
        'An example calculation: it splits the amount equally over the prices given, which is not advice to buy at them. `quantity` allows fractional shares; `wholeShares` and `inWholeShares` are what fits in whole shares.',
    splitFx:
        'The amount was read in won and divided by fxRate; every amount in the result is in the currency of the prices.',
    fxKrw: 'valueKrw uses the fxRate given (won per 1 unit of the price currency), not a rate looked up now.',
    dilution:
        'The theoretical price only spreads the new money over all shares; the market price can move differently.',
    leverage:
        'Trading fees, funding or interest and the maintenance margin are not included, so the exchange liquidates earlier than this. It covers one isolated margin position, not a leveraged ETF, which resets its multiple every day.',
    pastLiquidation:
        'At this currentPrice the margin would already have been lost, so the loss is shown as -100% of the margin.',
    dividend:
        'Before tax, and it assumes the dividend per share stays the same.',
    ignored: (names: readonly string[], kind: string): string =>
        `Not used by kind ${kind} and ignored: ${names.join(', ')}.`,
} as const;

/** `kind`마다 산식 한 줄. */
export const CALCULATION_FORMULAS = {
    average_cost:
        'newAveragePrice = (quantity × averagePrice + addQuantity × addPrice) ÷ (quantity + addQuantity)',
    pct_change:
        'changePct = (to − from) ÷ from × 100; breakevenRisePct = (from − to) ÷ to × 100',
    position_value: 'value = quantity × price; valueKrw = value × fxRate',
    split_plan:
        'amount per price = amount ÷ number of prices; quantity = amount per price ÷ price; averagePrice = amount ÷ total quantity',
    dilution_price:
        'theoreticalPrice = (existingShares × price + newShares × issuePrice) ÷ (existingShares + newShares); ownershipDilutionPct = newShares ÷ (existingShares + newShares) × 100',
    leverage:
        'pnlOnMarginPct = price move × leverage (sign reversed for short); liquidationDistancePct = 100 ÷ leverage',
    dividend_income:
        'total = quantity × dividendPerShare × payments; valueKrw = total × fxRate',
} as const;

/** 거절 이유. 앞에 인자 이름이 붙는다(`tooLarge`는 그대로 나간다). */
export const CALCULATION_REJECTIONS = {
    notFinite: 'must be a finite number',
    notWhole: 'must be a whole number',
    negative: 'must be 0 or more',
    notPositive: 'must be greater than 0',
    below: (min: number): string => `must be at least ${min}`,
    above: (max: number): string => `must be at most ${max}`,
    notPriceList: (max: number): string =>
        `must be a list of 1 to ${max} prices`,
    badPrice: (problem: string): string =>
        `must hold valid prices: each ${problem}`,
    notOneOf: (values: readonly string[]): string =>
        `must be one of ${values.join(', ')}`,
    required: (kind: string): string => `is required for kind ${kind}`,
    tooLarge:
        'the result is too large to give exactly; check the units of the inputs',
} as const;
