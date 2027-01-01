import type { MarketDailyClose } from '@y0ngha/siglens-core';

/**
 * 쓸 수 있는 종가인가(유한하고 0보다 크다). core `computePriceStats`가 행을 버리는 기준과 같다. 지금의 공급원은 그런 행을 먼저
 * 버리지만(`loadPriceStatsCloses`), "마지막 종가"를 직접 정하는 자리가 이 판정을 거치면 행이 섞여 와도 core와 같은 날을 고른다.
 */
export const isUsableClose = ({ close }: MarketDailyClose): boolean =>
    Number.isFinite(close) && close > 0;
