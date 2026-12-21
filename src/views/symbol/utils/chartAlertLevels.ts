import type { ChartAlertLevel } from '@/entities/mail-alert/lib/chartPriceAlert';
import type {
    ConclusionModel,
    ConclusionValue,
} from '@/widgets/analysis/utils/conclusionModel';

/** 카드가 가격으로 보여 주는 세 줄의 값. 가격으로 보이지 않는 줄은 `null`이다. */
export interface ChartAlertPrices {
    readonly resistance: number | null;
    readonly support: number | null;
    readonly invalidation: number | null;
}

const NO_PRICES: ChartAlertPrices = {
    resistance: null,
    support: null,
    invalidation: null,
};

function priceOf(value: ConclusionValue | null): number | null {
    return value !== null && value.kind === 'price' ? value.price : null;
}

/**
 * 결론 카드가 **가격으로 보여 주는** 줄의 값. 가려진 값(`locked`)·없는 값(`none`)·약세라 그리지 않는 흐름이 깨지는 가격(`null`)은
 * `null`이다. 모델이 없으면(로딩 중) 모두 `null`이다.
 */
export function chartAlertPricesOf(
    model: ConclusionModel | null
): ChartAlertPrices {
    if (model === null) return NO_PRICES;
    return {
        resistance: priceOf(model.resistance),
        support: priceOf(model.support),
        invalidation: priceOf(model.invalidation),
    };
}

/**
 * "이 가격대 알림 받기"가 고르게 할 항목. 보이는 가격만 항목이 되고 순서는 카드와 같다(저항선, 지지선, 흐름이 깨지는 가격).
 */
export function chartAlertLevelsOf({
    resistance,
    support,
    invalidation,
}: ChartAlertPrices): readonly ChartAlertLevel[] {
    const picks: readonly (readonly [
        ChartAlertLevel['kind'],
        number | null,
    ])[] = [
        ['resistance', resistance],
        ['support', support],
        ['invalidation', invalidation],
    ];
    return picks.flatMap(([kind, price]) =>
        price === null ? [] : [{ kind, price }]
    );
}
