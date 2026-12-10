import { groupOfSource } from '@/entities/market-expectations/lib/sourceGroup';
import type {
    ExpectationSourceGroup,
    MarketExpectation,
    SourceStatus,
} from '@/entities/market-expectations/model';
import { MS_PER_HOUR } from '@/shared/config/time';

/** 한 수집 단위의 건강 상태. Redis에 JSON으로 둔다. */
export interface SourceHealthState {
    /** 마지막으로 성공한 시각 ISO. 한 번도 없으면 `null`. */
    readonly lastOkAt: string | null;
    /** 지금 실패가 이어지고 있다면 그 첫 시각 ISO, 정상이면 `null`. */
    readonly failingSince: string | null;
}

/** 어느 소스든 이만큼(시간) 비어 있거나 실패하면 알린다. */
export const SOURCE_ALERT_AFTER_HOURS = 24;
/** ZQ는 일일 스냅샷에 쓰는 마지막 정상 원본의 유효 기간이라 더 짧다. */
export const ZQ_ALERT_AFTER_HOURS = 26;

const ALERT_AFTER_HOURS: Readonly<Record<ExpectationSourceGroup, number>> = {
    zq: ZQ_ALERT_AFTER_HOURS,
    kalshi: SOURCE_ALERT_AFTER_HOURS,
    polymarket: SOURCE_ALERT_AFTER_HOURS,
    fred: SOURCE_ALERT_AFTER_HOURS,
    cftc: SOURCE_ALERT_AFTER_HOURS,
    deribit: SOURCE_ALERT_AFTER_HOURS,
    funding: SOURCE_ALERT_AFTER_HOURS,
};

export const EMPTY_HEALTH: SourceHealthState = {
    lastOkAt: null,
    failingSince: null,
};

/** 이번 결과를 반영한 새 상태. 성공은 실패 구간을 닫고, 실패는 구간이 이미 열려 있으면 시작을 유지한다. */
export function nextHealth(
    previous: SourceHealthState,
    ok: boolean,
    now: Date
): SourceHealthState {
    const iso = now.toISOString();
    if (ok) return { lastOkAt: iso, failingSince: null };
    return {
        lastOkAt: previous.lastOkAt,
        failingSince: previous.failingSince ?? iso,
    };
}

export interface StaleSource {
    readonly group: ExpectationSourceGroup;
    /** 마지막 정상(없으면 실패 시작)에서 지난 시간. */
    readonly hours: number;
}

/**
 * 알려야 할 소스. 지금 실패 중이고, 마지막 정상(한 번도 없으면 실패가 시작된 때)에서 기준 시간을 넘긴 것만이다 —
 * 정상 tick 한 번이면 지난 실패는 잊는다.
 */
export function staleSources(
    states: ReadonlyMap<ExpectationSourceGroup, SourceHealthState>,
    now: Date
): StaleSource[] {
    return [...states].flatMap(([group, state]): StaleSource[] => {
        const reference =
            state.failingSince === null
                ? null
                : (state.lastOkAt ?? state.failingSince);
        if (reference === null) return [];
        const hours = (now.getTime() - Date.parse(reference)) / MS_PER_HOUR;
        return hours > ALERT_AFTER_HOURS[group] ? [{ group, hours }] : [];
    });
}

/**
 * 항상 항목이 있어야 하는 수집 단위. 이 단위가 호출은 성공했는데 항목이 0건이면 조용히 비는 장애(스키마 변경, 빈 응답)라
 * 실패로 센다. Kalshi·Polymarket은 열린 시장이 정말 없을 수 있어 비어도 정상이다.
 *
 * 건강 상태는 Redis에만 있다. Redis가 죽어 있으면 읽기가 `EMPTY_HEALTH`로 돌아가 실패 구간이 쌓이지 않으므로 알림이
 * 서지 않는다(쓰기 실패는 `expectationHealthStore`가 경고 로그로 남긴다).
 */
const ALWAYS_PRESENT_GROUPS: ReadonlySet<ExpectationSourceGroup> = new Set([
    'zq',
    'fred',
    'cftc',
    'deribit',
    'funding',
]);

/**
 * 수집 결과 목록 → 단위별 성공 여부. 같은 단위가 여럿이면 하나라도 실패면 실패다. 항상 항목이 있어야 하는 단위가
 * `items`에 0건이면 호출이 성공했어도 실패다.
 */
export function okByGroup(
    statuses: readonly SourceStatus[],
    items: readonly MarketExpectation[]
): Map<ExpectationSourceGroup, boolean> {
    const withItems = new Set(items.map(item => groupOfSource(item.source)));
    return statuses.reduce((map, status) => {
        const hasItems =
            !ALWAYS_PRESENT_GROUPS.has(status.group) ||
            withItems.has(status.group);
        map.set(
            status.group,
            (map.get(status.group) ?? true) && status.ok && hasItems
        );
        return map;
    }, new Map<ExpectationSourceGroup, boolean>());
}
