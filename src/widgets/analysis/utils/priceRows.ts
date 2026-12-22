/**
 * "한눈에 보기" 가격 줄의 표시 순서와 현재가 대비 거리, 지금 가격의 자리 — 화면에 보이는 값끼리 견줄 뿐이다(분석 판정이 아니다).
 */
import type { ConclusionModel, ConclusionValue } from './conclusionModel';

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

/** 지금 가격이 저항선과 지지선에 대해 어디 있는가. */
export type PricePosition =
    | 'aboveResistance'
    | 'belowSupport'
    | 'nearResistance'
    | 'nearSupport'
    | 'between'
    | 'belowResistance'
    | 'aboveSupport';

/** 가격대까지의 거리가 이 값(%) 이하면 "가까이"라고 말한다. */
const NEAR_LEVEL_PERCENT = 1;

/**
 * 지금 가격의 자리. 두 선 모두 가까우면 어느 한쪽을 고르지 않고 "사이"다. 가격으로 열린 선이 하나도 없거나 현재가를 모르면 `null`이라
 * 화면은 추세 문장을 보인다.
 */
export function pricePosition(
    currentPrice: number,
    resistance: number | null,
    support: number | null
): PricePosition | null {
    if (!(currentPrice > 0)) return null;
    if (resistance !== null && currentPrice > resistance) {
        return 'aboveResistance';
    }
    if (support !== null && currentPrice < support) return 'belowSupport';
    const isNear = (level: number | null): boolean =>
        level !== null &&
        (Math.abs(level - currentPrice) / currentPrice) * 100 <=
            NEAR_LEVEL_PERCENT;
    const nearResistance = isNear(resistance);
    const nearSupport = isNear(support);
    if (nearResistance !== nearSupport) {
        return nearResistance ? 'nearResistance' : 'nearSupport';
    }
    if (resistance !== null && support !== null) return 'between';
    if (resistance !== null) return 'belowResistance';
    return support !== null ? 'aboveSupport' : null;
}

/** 결론 모델에서 화면에 열린 값만으로 낸 지금 가격의 자리. */
export function conclusionPosition(
    model: ConclusionModel | null,
    currentPrice: number | undefined
): PricePosition | null {
    if (model === null || currentPrice === undefined) return null;
    const openPrice = (value: ConclusionValue): number | null =>
        value.kind === 'price' ? value.price : null;
    return pricePosition(
        currentPrice,
        openPrice(model.resistance),
        openPrice(model.support)
    );
}
