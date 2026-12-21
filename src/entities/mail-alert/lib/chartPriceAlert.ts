import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import type { PriceAlertRecord } from '@/shared/db/types';

/**
 * 분석 카드에서 걸 수 있는 가격대 알림의 종류. 카드가 보이는 세 값에 하나씩 대응한다.
 * - `resistance`: 저항선 위로 마감하면
 * - `support`: 지지선 아래로 마감하면
 * - `invalidation`: 흐름이 깨지는 가격(매수 계획의 손절) 아래로 마감하면
 *
 * 클라이언트는 이 종류만 보낸다. 가격은 서버가 최신 분석에서 다시 읽는다.
 */
export const CHART_PRICE_ALERT_KINDS = [
    'resistance',
    'support',
    'invalidation',
] as const;
export type ChartPriceAlertKind = (typeof CHART_PRICE_ALERT_KINDS)[number];

export function isChartPriceAlertKind(
    value: unknown
): value is ChartPriceAlertKind {
    return CHART_PRICE_ALERT_KINDS.some(kind => kind === value);
}

/**
 * 카드 알림이 읽는 분석의 최대 나이(일). 분석 이력(`analysis_history`)에서 가장 최근의 맞춤이 아닌 일봉 분석을 읽는데,
 * 오래 방치된 분석의 가격대로 알림을 걸지 않는다. 일봉 분석은 하루에 한 번은 새로 만들어지므로 일주일이면 넉넉하다.
 */
export const CHART_PRICE_ALERT_ANALYSIS_MAX_AGE_DAYS = 7;

/**
 * 패널이 읽는 옵션의 결과. 읽기 한도에 걸린 것(`rate_limited`)은 "고를 것이 없음"(`ready`의 빈 목록)과 다른 안내가 필요해
 * 따로 돌려준다.
 */
export type ChartAlertOptionsResult =
    | { readonly status: 'ready'; readonly options: readonly ChartAlertLevel[] }
    | { readonly status: 'rate_limited' };

/** 카드가 지금 보여 주는 가격 한 줄 — 알림 패널이 고르게 할 항목이다. 가격은 표시용이고 서버는 이 값을 읽지 않는다. */
export interface ChartAlertLevel {
    readonly kind: ChartPriceAlertKind;
    readonly price: number;
}

/** 알림을 걸 수 있는 시장. 미국 주식과 한국 주식만이다(코인 등은 `null`). 서버 규칙과 화면의 버튼 노출이 같은 판정을 쓴다. */
export function alertMarketOf(
    profile: MarketProfileId
): PriceAlertRecord['market'] | null {
    if (profile === 'us-equity') return 'us';
    if (profile === 'kr-equity') return 'kr';
    return null;
}
