import type {
    DisplaySection,
    ExpectationRowModel,
    ExpectationsDisplay,
    OutcomeBarModel,
} from '@/entities/market-expectations/lib/displayModel';

/**
 * `/market/expectations` 화면 모델 픽스처(2026-12-09 21:00 UTC 기준). 글에 오르는 줄(다음 FOMC 선물·예측시장, CPI·고용
 * 예측시장)과 오르지 않는 줄(뒤 회의의 누적 경로, 거래가 적은 줄)을 일부러 섞었다.
 */

export const EXPECTATIONS_AS_OF = '2026-12-09T21:00:00.000Z';

const fedBar = (steps: number, pct: number): OutcomeBarModel => ({
    id: `fed:${steps}`,
    label: { kind: 'fed', steps, over: false },
    pct,
    weekAgoPct: null,
});

const boundsBar = (
    lower: number | null,
    upper: number | null,
    pct: number
): OutcomeBarModel => ({
    id: `b:${lower}-${upper}`,
    label: { kind: 'bounds', lower, upper, unit: '%' },
    pct,
    weekAgoPct: null,
});

export const FUTURES_NEXT_FOMC: ExpectationRowModel = {
    id: 'zq:2027-01-27',
    meaning: { kind: 'fomc', date: '2027-01-27' },
    tip: 'fedFutures',
    sourceKind: 'futures',
    thin: false,
    reflection: 'largely',
    value: { kind: 'outcomes', bars: [fedBar(-1, 20), fedBar(0, 80)] },
    asOf: EXPECTATIONS_AS_OF,
};

export const PREDICTION_NEXT_FOMC: ExpectationRowModel = {
    id: 'kalshi:fomc:2027-01-27',
    meaning: { kind: 'fomc', date: '2027-01-27' },
    tip: 'prediction',
    sourceKind: 'prediction_market',
    thin: false,
    reflection: null,
    value: { kind: 'outcomes', bars: [fedBar(-1, 15), fedBar(0, 85)] },
    asOf: EXPECTATIONS_AS_OF,
};

export const FUTURES_LATER_FOMC: ExpectationRowModel = {
    id: 'zq:2027-03-17',
    meaning: { kind: 'fomcAfter', date: '2027-03-17' },
    tip: 'fedFutures',
    sourceKind: 'futures',
    thin: false,
    reflection: 'mixed',
    value: {
        kind: 'outcomes',
        bars: [
            {
                id: 'upper:3.5',
                label: { kind: 'target', lower: 3.25, upper: 3.5 },
                pct: 60,
                weekAgoPct: null,
            },
        ],
    },
    asOf: EXPECTATIONS_AS_OF,
};

export const PREDICTION_CPI: ExpectationRowModel = {
    id: 'kalshi:cpi:2026-11',
    meaning: { kind: 'macro', series: 'cpi', period: '2026-11' },
    tip: 'prediction',
    sourceKind: 'prediction_market',
    thin: false,
    reflection: null,
    value: {
        kind: 'outcomes',
        bars: [
            boundsBar(null, 0.2, 15),
            boundsBar(0.2, 0.3, 55),
            boundsBar(0.3, null, 30),
        ],
    },
    asOf: EXPECTATIONS_AS_OF,
};

export const PREDICTION_PAYROLLS: ExpectationRowModel = {
    id: 'kalshi:payrolls:2026-11',
    meaning: { kind: 'macro', series: 'payrolls', period: '2026-11' },
    tip: 'prediction',
    sourceKind: 'prediction_market',
    thin: false,
    reflection: null,
    value: {
        kind: 'outcomes',
        bars: [boundsBar(null, 100, 25), boundsBar(100, 150, 75)],
    },
    asOf: EXPECTATIONS_AS_OF,
};

function section(
    id: DisplaySection['id'],
    rows: readonly ExpectationRowModel[]
): DisplaySection {
    return {
        id,
        rows,
        asOf: EXPECTATIONS_AS_OF,
        currentTarget: id === 'rates' ? { lower: 3.5, upper: 3.75 } : null,
    };
}

export function buildExpectationsDisplayFixture(
    overrides: {
        rates?: readonly ExpectationRowModel[];
        macro?: readonly ExpectationRowModel[];
    } = {}
): ExpectationsDisplay {
    const rates = overrides.rates ?? [
        FUTURES_NEXT_FOMC,
        PREDICTION_NEXT_FOMC,
        FUTURES_LATER_FOMC,
    ];
    const macro = overrides.macro ?? [PREDICTION_CPI, PREDICTION_PAYROLLS];
    return {
        asOf: EXPECTATIONS_AS_OF,
        headline: [],
        sections: [
            ...(rates.length === 0 ? [] : [section('rates', rates)]),
            ...(macro.length === 0 ? [] : [section('macro', macro)]),
        ],
        trackRecord: null,
        titleFact: null,
        indexable: true,
    };
}
