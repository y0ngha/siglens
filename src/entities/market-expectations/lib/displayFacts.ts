import type {
    ExpectationRowModel,
    ExpectationsDisplay,
} from '@/entities/market-expectations/lib/displayModel';

/**
 * 지금 화면에 실제로 있는 것. 메타 설명과 FAQ가 "선물 가격으로 계산해요", "1주 전 값과 비교해요"처럼 화면에 없는 값을
 * 약속하지 않도록, 문구는 이 사실에 맞춰 고른다(값이 하루 이틀 비는 일은 흔하다).
 */
export interface DisplayFacts {
    /** 금리 구역에 금리 선물 행이 있다. */
    readonly hasFutures: boolean;
    /** 금리 구역에 예측시장 행이 있다. */
    readonly hasRatePredictions: boolean;
    /** 물가와 고용 발표 구역이 있다. */
    readonly hasMacro: boolean;
    /** 예측시장 행이 하나라도 있다. */
    readonly hasPredictions: boolean;
    /** 금리 선물 행에 1주 전 값이 보인다. */
    readonly hasFuturesWeekAgo: boolean;
    /** 어느 행이든 1주 전 값이 보인다. */
    readonly hasWeekAgo: boolean;
}

const NONE: DisplayFacts = {
    hasFutures: false,
    hasRatePredictions: false,
    hasMacro: false,
    hasPredictions: false,
    hasFuturesWeekAgo: false,
    hasWeekAgo: false,
};

function showsWeekAgo(row: ExpectationRowModel): boolean {
    return row.value.kind === 'outcomes'
        ? row.value.bars.some(bar => bar.weekAgoPct !== null)
        : row.value.weekAgo !== null;
}

export function displayFactsOf(
    display: ExpectationsDisplay | null
): DisplayFacts {
    if (display === null) return NONE;
    const rows = display.sections.flatMap(section => section.rows);
    const rateRows =
        display.sections.find(section => section.id === 'rates')?.rows ?? [];
    return {
        hasFutures: rateRows.some(row => row.sourceKind === 'futures'),
        hasRatePredictions: rateRows.some(
            row => row.sourceKind === 'prediction_market'
        ),
        hasMacro: display.sections.some(section => section.id === 'macro'),
        hasPredictions: rows.some(
            row => row.sourceKind === 'prediction_market'
        ),
        hasFuturesWeekAgo: rateRows.some(
            row => row.sourceKind === 'futures' && showsWeekAgo(row)
        ),
        hasWeekAgo: rows.some(showsWeekAgo),
    };
}
