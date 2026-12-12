import type { FearGreedLabel } from '@y0ngha/siglens-core';
import {
    DEFAULT_FEAR_GREED_ALERT_ZONES,
    FEAR_GREED_ALERT_ZONES,
} from '@/entities/mail-alert/lib/mailAlertConstants';
import type {
    FearGreedMailAlertState,
    MailAlertFearGreedMarket,
} from '@/entities/mail-alert/model';
import { toggledList } from './symbolAlertState';

export type ReadyFearGreedAlertState = Extract<
    FearGreedMailAlertState,
    { status: 'ready' }
>;

/** 이 시장에서 받는 구간(받지 않으면 빈 배열). */
export function zonesOf(
    state: ReadyFearGreedAlertState,
    market: MailAlertFearGreedMarket
): readonly FearGreedLabel[] {
    return state.zones[market] ?? [];
}

/** 시장 하나를 켜거나 끈 뒤의 상태(낙관적 값). 켜면 극단 구간이 기본이다(서버가 새 항목을 만드는 규칙과 같다). */
export function withMarket(
    state: ReadyFearGreedAlertState,
    market: MailAlertFearGreedMarket,
    on: boolean
): ReadyFearGreedAlertState {
    return {
        ...state,
        zones: {
            ...state.zones,
            [market]: on ? DEFAULT_FEAR_GREED_ALERT_ZONES : [],
        },
    };
}

/** 시장 하나의 구간 하나를 켜거나 끈 뒤의 상태. 고른 구간이 없으면 그 시장은 꺼진 것이다(서버가 항목을 지운다). */
export function withMarketZone(
    state: ReadyFearGreedAlertState,
    market: MailAlertFearGreedMarket,
    zone: FearGreedLabel,
    on: boolean
): ReadyFearGreedAlertState {
    return {
        ...state,
        zones: {
            ...state.zones,
            [market]: toggledList(
                FEAR_GREED_ALERT_ZONES,
                zonesOf(state, market),
                zone,
                on
            ),
        },
    };
}

/** 실패해서 누르기 전으로 되돌릴 때: 그 시장의 구간만 `previous`로 되돌린다. */
export function restoreMarket(
    current: ReadyFearGreedAlertState,
    previous: ReadyFearGreedAlertState,
    market: MailAlertFearGreedMarket
): ReadyFearGreedAlertState {
    return {
        ...current,
        zones: { ...current.zones, [market]: zonesOf(previous, market) },
    };
}

/** 물어본 시장 가운데 하나라도 받는가. */
export function receivesAny(
    state: ReadyFearGreedAlertState,
    markets: readonly MailAlertFearGreedMarket[]
): boolean {
    return markets.some(market => zonesOf(state, market).length > 0);
}
