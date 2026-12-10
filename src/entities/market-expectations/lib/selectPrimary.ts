import type { MarketExpectation } from '@/entities/market-expectations/model';

/** 거래액이 없는 쪽은 어떤 거래액보다 작게 센다. */
const volumeOf = (item: MarketExpectation): number =>
    item.liquidity.volume24hUsd ?? -1;

const groupOf = (item: MarketExpectation): string =>
    `${item.subject}|${item.sourceKind}`;

/**
 * 같은 대상(`subject`)을 같은 종류의 출처(`sourceKind`)가 여럿 다루면 24시간 거래액이 가장 큰 하나만
 * `primary`다. 종류가 다르면 서로 대표를 다투지 않는다 — 금리는 선물(정본)과 예측시장(보조)이 따로 보인다.
 * 거래액이 같으면 입력 순서가 앞선 쪽이 대표다. 입력은 바꾸지 않고 순서를 유지한 새 배열을 돌려준다.
 *
 * 한 번에 수십 건이라 항목마다 같은 묶음을 다시 훑는 O(N²)로 충분하다.
 */
export function selectPrimary(
    items: readonly MarketExpectation[]
): MarketExpectation[] {
    return items.map((item, index) => ({
        ...item,
        primary: !items.some(
            (other, otherIndex) =>
                groupOf(other) === groupOf(item) &&
                (volumeOf(other) > volumeOf(item) ||
                    (volumeOf(other) === volumeOf(item) && otherIndex < index))
        ),
    }));
}
