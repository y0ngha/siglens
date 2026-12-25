import {
    MACRO_SLOT_MS,
    macroChangeUnit,
    type MacroChangeUnit,
} from '@/shared/config/macroPulse';
import { MS_PER_MINUTE } from '@/shared/config/time';
import type { MacroPricePoint } from '../model';
import { spansContractRoll } from './contractRoll';

/**
 * 기준 슬롯이 사건보다 이만큼(슬롯 수) 넘게 앞서면 낡은 값이라 반응을 계산하지 않는다.
 *
 * 반응 쪽(`MAX_REACTION_LATE_SLOTS`)보다 넉넉한 비대칭이다: 사건 직전의 마지막 시세는 한산한 시간대에 발표보다
 * 한두 슬롯 앞에 있을 수 있다. 반응은 목표 시각에 가까워야 의도한 창(`windowMinutes`)의 변화를 잰다.
 */
const MAX_BASELINE_STALE_SLOTS = 2;
/** 반응 슬롯이 목표 시각(`eventAt + windowMinutes`)보다 이만큼(슬롯 수) 넘게 늦으면 계산하지 않는다. */
const MAX_REACTION_LATE_SLOTS = 1;

export interface MacroReaction {
    baseline: MacroPricePoint;
    reaction: MacroPricePoint;
    /** 종목 단위(`unit`)로 본 변화: `pct`는 %, `bp`는 베이시스포인트. */
    change: number;
    unit: MacroChangeUnit;
}

/**
 * 사건(`eventAt`) 전후 반응.
 *
 * - 기준: `eventAt` **이전**에 시작한 마지막 슬롯(사건과 같은 슬롯 시작은 사건 뒤에 찍혔을 수 있어 쓰지 않는다).
 *   그 슬롯이 사건보다 2슬롯 넘게 앞서면(수집 공백) 계산하지 않는다.
 * - 반응: `eventAt + windowMinutes` 이후 첫 슬롯. 목표 시각에서 한 슬롯 넘게 밀려 있으면(공백) 계산하지 않는다.
 * - 변화: 금리(`^TNX`, `2YY=F`)는 시세가 이미 %라서 차이를 bp(1%p = 100bp)로, 나머지는 기준 대비 %다.
 *   기준이 0이면 %를 정의할 수 없어 `null`이다.
 * - 기준과 반응 사이에 연속 선물의 월물이 바뀌었으면(`spansContractRoll`) 가격 차이가 시장 반응이 아니라 `null`이다.
 *
 * 시세 자체의 신선도(`quote_at`)는 보지 않는다. 필요한 호출자는 점을 먼저 걸러서 넘긴다.
 *
 * 입력 순서는 상관없다. 계산은 순수하고 반올림하지 않는다(표시 쪽이 자리수를 정한다).
 */
export function reactionWindow(
    instrument: string,
    points: readonly MacroPricePoint[],
    eventAt: Date,
    windowMinutes: number
): MacroReaction | null {
    const eventMs = eventAt.getTime();
    const targetMs = eventMs + windowMinutes * MS_PER_MINUTE;

    const baseline = points.reduce<MacroPricePoint | null>((best, p) => {
        const ms = p.slotAt.getTime();
        if (ms >= eventMs) return best;
        return best === null || ms > best.slotAt.getTime() ? p : best;
    }, null);
    if (baseline === null) return null;
    if (
        eventMs - baseline.slotAt.getTime() >
        MAX_BASELINE_STALE_SLOTS * MACRO_SLOT_MS
    ) {
        return null;
    }

    const reaction = points.reduce<MacroPricePoint | null>((best, p) => {
        const ms = p.slotAt.getTime();
        if (ms < targetMs) return best;
        return best === null || ms < best.slotAt.getTime() ? p : best;
    }, null);
    if (reaction === null) return null;
    if (
        reaction.slotAt.getTime() - targetMs >
        MAX_REACTION_LATE_SLOTS * MACRO_SLOT_MS
    ) {
        return null;
    }

    if (
        spansContractRoll(
            instrument,
            points,
            baseline.slotAt.getTime(),
            reaction.slotAt.getTime()
        )
    ) {
        return null;
    }

    const unit = macroChangeUnit(instrument);
    if (unit === 'bp') {
        return {
            baseline,
            reaction,
            change: (reaction.price - baseline.price) * 100,
            unit,
        };
    }
    if (baseline.price === 0) return null;
    return {
        baseline,
        reaction,
        change: ((reaction.price - baseline.price) / baseline.price) * 100,
        unit,
    };
}
