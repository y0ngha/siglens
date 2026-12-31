import type {
    AgentRoutingRow,
    AgentToolDefinition,
    JsonSchemaProperty,
} from '@y0ngha/siglens-core';
import {
    CALCULATION_ARGS,
    CALCULATION_DIRECTIONS,
    CALCULATION_KINDS,
    type CalculationKind,
    LEVERAGE_MAX,
    SPLIT_PRICES_MAX,
} from '@/features/agent-tools/lib/calculator';

/** 도구 이름 — 실행기 등록·공개 API 제외 목록·라우팅 줄이 같은 값을 쓴다. */
export const CALCULATE_TOOL = 'calculate';

const KIND_MEANINGS: Readonly<Record<CalculationKind, string>> = {
    average_cost: 'new average price after buying more (물타기)',
    pct_change: 'change between two values and the rise needed to break even',
    position_value: 'value of a holding',
    split_plan: 'an amount split equally over several prices (분할 매수)',
    dilution_price: 'theoretical price after new shares (유상증자)',
    leverage:
        'profit or loss on margin and distance to liquidation of a margin or futures position',
    dividend_income: 'dividends received',
};

/** `average_cost (뜻): quantity, averagePrice, …[, currentPrice]` — 계산기의 인자 표에서 만들어 둘이 어긋나지 않는다. */
const KIND_LINES = CALCULATION_KINDS.map(kind => {
    const { required, optional } = CALCULATION_ARGS[kind];
    const optionalText =
        optional.length === 0 ? '' : ` [, ${optional.join(', ')}]`;
    return `${kind} (${KIND_MEANINGS[kind]}): ${required.join(', ')}${optionalText}`;
}).join('; ');

const number = (description: string): JsonSchemaProperty => ({
    type: 'number',
    description,
});

/**
 * `calculate` 도구 명세: 모델이 읽는 설명과 인자 스키마.
 * 결과 필드를 바꾸면 같은 PR에서 이 설명도 고치고 `AGENT_TOOLSET_VERSION`을 올린다.
 */
export const CALCULATE_SPEC: AgentToolDefinition = {
    name: CALCULATE_TOOL,
    description: `Exact calculator. \`kind\` and its arguments ([optional]): ${KIND_LINES}. It looks nothing up: pass numbers the user gave or a tool returned in this conversation, and never a price or rate from memory. Returns {kind, inputs, result, formula, notes}: quote \`result\` as given, name the inputs it rests on and follow \`notes\`. A result is a calculation, never a recommendation. Error invalid_args names the argument to fix.`,
    costClass: 'free',
    inputSchema: {
        type: 'object',
        properties: {
            kind: { type: 'string', enum: CALCULATION_KINDS },
            quantity: number('Shares or coins held'),
            averagePrice: number('Average price paid so far'),
            addQuantity: number('Shares or coins bought in addition'),
            addPrice: number('Price of the additional purchase'),
            currentPrice: number('Current price, for the profit or loss now'),
            from: number('Starting value'),
            to: number('Ending value'),
            price: number(
                'Price per share; for dilution_price before the offering'
            ),
            fxRate: number(
                'Won per 1 unit of the price currency; for split_plan when the amount is in won and the prices are not'
            ),
            amount: number('Total amount to split'),
            prices: {
                type: 'array',
                items: { type: 'number' },
                description: `1 to ${SPLIT_PRICES_MAX} price levels, one per purchase`,
            },
            existingShares: number('Shares outstanding before the offering'),
            newShares: number('Shares newly issued'),
            issuePrice: number('Issue price; 0 for a bonus issue'),
            entryPrice: number('Price at which the position was opened'),
            leverage: number(`Multiple, 1 to ${LEVERAGE_MAX}`),
            direction: { type: 'string', enum: CALCULATION_DIRECTIONS },
            dividendPerShare: number('Dividend per share of one payment'),
            payments: {
                type: 'integer',
                description:
                    'Number of payments to count (4 for a quarterly payer over a year)',
            },
        },
        required: ['kind'],
        additionalProperties: false,
    },
};

/** 도구 선택 표의 줄. 숫자는 다른 도구나 사용자에게서 오고, 기간 수익률은 가격 통계 줄이 맡는다. */
export const CALCULATE_ROUTING_ROW: AgentRoutingRow = {
    requires: [CALCULATE_TOOL],
    text: available =>
        `Arithmetic on the user's numbers or on tool figures (물타기하면 평단 얼마?, 몇 % 올라야 본전?, 천만 원을 세 번에 나눠 사려면?, 유상증자 뒤 이론 주가, 10배 롱 청산가, 배당 얼마 받아?) → calculate, after the tool that returns a price or level it needs.${available.has('get_price_stats') ? ' A return over a period or since a date is the price statistics row.' : ''}`,
};

/** 도구별 규칙 줄: 이 도구가 다루는 계산은 문장 속에서 암산하지 않는다. */
export const CALCULATE_RULE_LINE =
    '- Arithmetic: a calculation the calculate tool covers is always done with it, never in your head; present the result as a calculation, not a recommendation.';
