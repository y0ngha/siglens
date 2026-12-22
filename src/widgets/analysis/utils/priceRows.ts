/**
 * "한눈에 보기" 가격 줄의 표시 순서와 현재가 대비 거리 — 화면 배치만 정한다(분석 판정이 아니다).
 */

export type PriceRowKey = 'resistance' | 'current' | 'support' | 'invalidation';

export interface PriceRowSlot {
    key: PriceRowKey;
    /** 화면에 보이는 가격. 잠금·없음·대기면 `null`. */
    price: number | null;
}

/** 거리가 이 값(%) 미만이면 반올림하지 않고 "<0.1%"로 적는다. */
const MIN_SHOWN_PERCENT = 0.1;

/**
 * 가격 없는 줄은 자기 자리를 지키고, 가격이 있는 자리들만 높은 가격부터 다시 채운다. 같은 가격은 기본 순서를 따른다.
 */
export function orderPriceRows(
    slots: readonly PriceRowSlot[]
): readonly PriceRowKey[] {
    const priced = slots
        .flatMap(slot =>
            slot.price === null ? [] : [{ key: slot.key, price: slot.price }]
        )
        .toSorted((a, b) => b.price - a.price);
    const next = priced.values();
    return slots.map(slot => {
        if (slot.price === null) return slot.key;
        return next.next().value?.key ?? slot.key;
    });
}

export interface PriceDistance {
    direction: 'above' | 'below';
    /** 예: "3.1%", "<0.1%". */
    percent: string;
}

/** 현재가에서 그 가격까지의 거리. 현재가가 0 이하면 `null`. */
export function priceDistance(
    price: number,
    currentPrice: number
): PriceDistance | null {
    if (!(currentPrice > 0)) return null;
    const ratio = ((price - currentPrice) / currentPrice) * 100;
    const magnitude = Math.abs(ratio);
    return {
        direction: ratio >= 0 ? 'above' : 'below',
        percent:
            magnitude < MIN_SHOWN_PERCENT
                ? `<${MIN_SHOWN_PERCENT}%`
                : `${magnitude.toFixed(1)}%`,
    };
}
