import type { AutoscaleInfo } from 'lightweight-charts';

/** 한쪽으로 늘리는 폭의 상한(보이는 가격 폭 대비). 이보다 먼 선까지 담으면 캔들이 납작해진다. */
const MAX_EXTENSION_RATIO = 0.5;

/**
 * 보이는 봉의 가격 범위를 가까운 가격선까지 넓힌다. 가격선은 라이브러리의 자동 눈금에 들어가지 않아, 범위 바로 밖의 저항선은 카드에만
 * 있고 차트에는 보이지 않는다. 먼 선은 담지 않는다 — 값은 카드의 가격 줄이 말하고, 차트는 봉이 읽혀야 한다.
 */
export function extendToNearLevels(
    info: AutoscaleInfo | null,
    levels: readonly (number | null)[]
): AutoscaleInfo | null {
    if (info === null || info.priceRange === null) return info;
    const { minValue, maxValue } = info.priceRange;
    const reach = (maxValue - minValue) * MAX_EXTENSION_RATIO;
    const near = levels.filter(
        (level): level is number =>
            level !== null &&
            level >= minValue - reach &&
            level <= maxValue + reach
    );
    return {
        ...info,
        priceRange: {
            minValue: Math.min(minValue, ...near),
            maxValue: Math.max(maxValue, ...near),
        },
    };
}
