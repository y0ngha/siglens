import { groupOfSource } from '@/entities/market-expectations/lib/sourceGroup';
import {
    EXPECTATION_SOURCE_GROUPS,
    type ExpectationSourceGroup,
    type MarketExpectation,
    type SourceStatus,
} from '@/entities/market-expectations/model';
import { FRED_SERIES } from '@/shared/config/marketExpectations';
import { MS_PER_HOUR } from '@/shared/config/time';

/**
 * 건강을 재는 단위의 이름. 대부분은 수집 단위(`zq`) 그대로고, 부분마다 재는 단위는 `fred:T10YIE`처럼 부분을 붙인다.
 * Redis 키(`mx:health:v1:<이름>`)와 알림의 `staleSources` 목록이 이 이름을 쓴다.
 */
export type HealthUnitKey =
    | ExpectationSourceGroup
    | `${ExpectationSourceGroup}:${string}`;

/**
 * 부분마다 건강을 따로 재는 수집 단위와 그 부분. FRED는 시리즈가 따로 받아지고 따로 사본에 남으므로, 한 시리즈가 막힌
 * 동안 나머지가 정상이어도 단위 전체를 실패로 세면 알림이 "FRED 몇십 시간째"로 부풀고 어느 시리즈인지 알 수 없다.
 */
const HEALTH_PARTS: Readonly<
    Partial<Record<ExpectationSourceGroup, readonly string[]>>
> = {
    fred: FRED_SERIES.map(config => config.id),
};

/** 수집 단위 하나가 건강을 재는 이름들. 부분이 없으면 단위 이름 하나다. */
export function healthUnitsOf(group: ExpectationSourceGroup): HealthUnitKey[] {
    const parts = HEALTH_PARTS[group];
    return parts === undefined
        ? [group]
        : parts.map((part): HealthUnitKey => `${group}:${part}`);
}

/** 건강 단위 이름 → 수집 단위와 부분. 알 수 없는 이름이면 `null`. */
function splitUnit(
    key: HealthUnitKey
): { group: ExpectationSourceGroup; part: string | null } | null {
    const group = EXPECTATION_SOURCE_GROUPS.find(
        candidate => key === candidate || key.startsWith(`${candidate}:`)
    );
    if (group === undefined) return null;
    return {
        group,
        part: key === group ? null : key.slice(group.length + 1),
    };
}

/** 한 수집 단위의 건강 상태. Redis에 JSON으로 둔다. */
export interface SourceHealthState {
    /** 마지막으로 성공한 시각 ISO. 한 번도 없으면 `null`. */
    readonly lastOkAt: string | null;
    /** 지금 실패가 이어지고 있다면 그 첫 시각 ISO, 정상이면 `null`. */
    readonly failingSince: string | null;
}

/** 어느 소스든 이만큼(시간) 비어 있거나 실패하면 알린다. */
const SOURCE_ALERT_AFTER_HOURS = 24;
/** ZQ는 일일 스냅샷에 쓰는 마지막 정상 원본의 유효 기간이라 더 짧다. */
const ZQ_ALERT_AFTER_HOURS = 26;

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
    /** 부분마다 재는 단위에서 낡은 부분(`T10YIE`). 단위 전체면 없다. */
    readonly part?: string;
    /** 마지막 정상(없으면 실패 시작)에서 지난 시간. */
    readonly hours: number;
}

/** 낡은 소스 → 건강 단위 이름(`fred:T10YIE`, `zq`). 로그와 결과 기록에 쓴다. */
export const staleSourceKey = (source: StaleSource): HealthUnitKey =>
    source.part === undefined ? source.group : `${source.group}:${source.part}`;

/**
 * 알려야 할 소스. 지금 실패 중이고, 마지막 정상(한 번도 없으면 실패가 시작된 때)에서 기준 시간을 넘긴 것만이다 —
 * 정상 tick 한 번이면 지난 실패는 잊는다.
 */
export function staleSources(
    states: ReadonlyMap<HealthUnitKey, SourceHealthState>,
    now: Date
): StaleSource[] {
    return [...states].flatMap(([key, state]): StaleSource[] => {
        const unit = splitUnit(key);
        const reference =
            state.failingSince === null
                ? null
                : (state.lastOkAt ?? state.failingSince);
        if (unit === null || reference === null) return [];
        const hours = (now.getTime() - Date.parse(reference)) / MS_PER_HOUR;
        if (hours <= ALERT_AFTER_HOURS[unit.group]) return [];
        return [
            unit.part === null
                ? { group: unit.group, hours }
                : { group: unit.group, part: unit.part, hours },
        ];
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

/**
 * 수집 결과 목록 → 건강 단위별 성공 여부. 부분이 없는 단위는 `okByGroup`과 같다. 부분마다 재는 단위는 상태가
 * `failedParts`를 실으면 그 부분만 실패고 나머지는 정상이며, 싣지 않으면 단위 전체의 결과를 모든 부분에 쓴다.
 */
export function okByUnit(
    statuses: readonly SourceStatus[],
    items: readonly MarketExpectation[]
): Map<HealthUnitKey, boolean> {
    const failedParts = new Map(
        statuses.flatMap(status =>
            status.failedParts === undefined
                ? []
                : [[status.group, new Set(status.failedParts)] as const]
        )
    );
    const byGroup = okByGroup(statuses, items);
    return new Map(
        [...byGroup].flatMap(([group, groupOk]) => {
            const failed = failedParts.get(group);
            return healthUnitsOf(group).map((key): [HealthUnitKey, boolean] => {
                const part = key === group ? null : splitUnit(key)?.part;
                if (
                    part === null ||
                    part === undefined ||
                    failed === undefined
                ) {
                    return [key, groupOk];
                }
                return [key, !failed.has(part)];
            });
        })
    );
}
