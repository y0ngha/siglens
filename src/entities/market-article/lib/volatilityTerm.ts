import type { QuoteRow } from '../model';

/** VIX 9일물·3개월물의 야후 심볼. 30일물(VIX)은 지수 표의 행이다. */
export const VIX_9D_SYMBOL = '^VIX9D';
export const VIX_3M_SYMBOL = '^VIX3M';
/** 지수 표의 VIX 행 심볼(캐럿 없는 대시보드 표기). */
export const VIX_INDEX_SYMBOL = 'VIX';

/** 다른 만기의 변동성 지수가 30일물 VIX보다 높은가(`above`)·낮은가(`below`)·비슷한가(`flat`). */
export type VixGap = 'above' | 'below' | 'flat';

/**
 * 두 값의 차이가 이 폭 안이면 `flat`이다 — 소수 둘째 자리 반올림 잡음으로 위아래가 뒤집혀 보이지 않게 한다.
 */
const FLAT_BAND = 0.1;

export function vixGap(vix: number, other: number): VixGap {
    const gap = other - vix;
    if (Math.abs(gap) < FLAT_BAND) return 'flat';
    return gap > 0 ? 'above' : 'below';
}

/**
 * VIX 기간구조의 모양. 3개월물이 30일물보다 높으면 평소 모양(`contango`), 낮으면 단기 불안이 더 큰 역전(`backwardation`)이다.
 */
export type VixTermShape = 'contango' | 'backwardation' | 'flat';

const SHAPE_OF_GAP: Readonly<Record<VixGap, VixTermShape>> = {
    above: 'contango',
    below: 'backwardation',
    flat: 'flat',
};

export function vixTermShape(vix: number, vix3m: number): VixTermShape {
    return SHAPE_OF_GAP[vixGap(vix, vix3m)];
}

/** 시세 행 중 `symbol`의 쓸 수 있는 가격(0은 조회 실패의 신호라 없음으로 본다). */
export function usablePrice(
    rows: readonly QuoteRow[],
    symbol: string
): number | null {
    const price = rows.find(row => row.symbol === symbol)?.price;
    return price === undefined || price <= 0 ? null : price;
}
