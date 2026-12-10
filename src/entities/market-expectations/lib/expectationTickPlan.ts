import {
    EXPECTATION_SOURCE_GROUPS,
    type ExpectationSourceGroup,
} from '@/entities/market-expectations/model';
import { MACRO_SLOT_MINUTES } from '@/shared/config/macroPulse';

/** 일일 스냅샷이 열리는 UTC 시. 미국 정규장이 끝나고 연장 거래도 잦아든 뒤다. */
export const DAILY_SNAPSHOT_HOUR_UTC = 22;

/**
 * 일일 스냅샷에 반드시 한 행 이상 있어야 하는 수집 단위. 펀딩비는 거래소 대체(binance→okx)라 소스 이름이 매일
 * 같지 않고, 없어도 하루 기록의 본질이 아니라 뺀다.
 */
export const SNAPSHOT_REQUIRED_GROUPS: readonly ExpectationSourceGroup[] =
    EXPECTATION_SOURCE_GROUPS.filter(group => group !== 'funding');

/** 15분 tick 중 시간당 한 번(분 < 15)만 true. */
export function isHourlyTick(now: Date): boolean {
    return now.getUTCMinutes() < MACRO_SLOT_MINUTES;
}

/** 오늘(UTC) 일일 스냅샷을 쓸 수 있는 시각인가. */
export function isDailySnapshotWindow(now: Date): boolean {
    return now.getUTCHours() >= DAILY_SNAPSHOT_HOUR_UTC;
}

export interface TickPlanInput {
    now: Date;
    /** 오늘(UTC) 이미 행이 있는 수집 단위. 일일 창이 아니면 조회하지 않으므로 비어 있어도 된다. */
    groupsWrittenToday: ReadonlySet<ExpectationSourceGroup>;
}

export interface TickPlan {
    /** Redis 최신값을 새로 받는다. */
    refresh: boolean;
    /** 일일 스냅샷을 쓴다. */
    daily: boolean;
    /** 발표된 기대의 결과 기록을 시도한다. */
    outcomes: boolean;
}

/**
 * 이번 tick에 할 일.
 *
 * - 일일 스냅샷: 22:00 이후 첫 tick. 오늘 행이 하나도 없으면 바로 쓰고, 일부 수집 단위만 빠졌으면 그 뒤 시간당
 *   tick(분 < 15)에서만 다시 시도한다 — 한 소스의 지속 장애가 15분마다 전체 수집을 되풀이하지 않게 한다.
 * - 새로 받기와 결과 기록: 시간당 한 번. 일일 스냅샷 tick은 같은 수집을 재사용하려고 새로 받기를 겸한다.
 */
export function planExpectationsTick({
    now,
    groupsWrittenToday,
}: TickPlanInput): TickPlan {
    const hourly = isHourlyTick(now);
    const missing = SNAPSHOT_REQUIRED_GROUPS.some(
        group => !groupsWrittenToday.has(group)
    );
    const daily =
        isDailySnapshotWindow(now) &&
        (groupsWrittenToday.size === 0 || (hourly && missing));
    return { refresh: hourly || daily, daily, outcomes: hourly };
}
