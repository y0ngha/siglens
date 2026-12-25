import {
    CO_MOVE_MAX_QUOTE_GAP_MS,
    CO_MOVE_MIN_GROUPS,
    CO_MOVE_MIN_INSTRUMENTS,
    CO_MOVE_RULES,
    MACRO_SLOT_MS,
    macroChangeUnit,
    type MacroChangeUnit,
} from '@/shared/config/macroPulse';
import type { MacroSnapshotRow } from '../model';
import { isContractRoll } from './contractRoll';

/** 한 슬롯에서 한 지표의 변화(바로 앞 슬롯 대비). */
export interface SlotMove {
    instrument: string;
    /** `unit`이 `pct`면 %, `bp`면 베이시스포인트. 앞 슬롯이 없거나 휴장 갭이면 `null`이라 목록에 싣지 않는다. */
    change: number;
    unit: MacroChangeUnit;
    /** 이 지표의 임계값을 넘었나(절대값 기준). */
    breach: boolean;
}

export interface CoMoveSlot {
    slotAt: Date;
    /** 앞 슬롯 대비 변화를 잴 수 있던 지표 전부(임계값을 넘은 것과 아닌 것). */
    moves: SlotMove[];
    breachCount: number;
    groupCount: number;
}

/** 이어진 "같이 움직인 슬롯"의 묶음. `to`는 마지막 슬롯이 끝나는 시각이다. */
export interface CoMoveEpisode {
    from: Date;
    to: Date;
    slots: number;
    /** 에피소드 안에서 한 번이라도 임계값을 넘은 지표. */
    instruments: string[];
}

export interface CoMovementResult {
    slotsRead: number;
    firstSlot: Date | null;
    lastSlot: Date | null;
    slots: CoMoveSlot[];
    episodes: CoMoveEpisode[];
}

function changeOf(
    instrument: string,
    prev: MacroSnapshotRow,
    cur: MacroSnapshotRow
): { change: number; unit: MacroChangeUnit } | null {
    const prevAt = (prev.quoteAt ?? prev.slotAt).getTime();
    const curAt = (cur.quoteAt ?? cur.slotAt).getTime();
    if (curAt - prevAt > CO_MOVE_MAX_QUOTE_GAP_MS) return null;
    if (isContractRoll(instrument, prev, cur)) return null;
    const unit = macroChangeUnit(instrument);
    if (unit === 'bp') return { change: (cur.price - prev.price) * 100, unit };
    if (prev.price === 0) return null;
    return { change: ((cur.price - prev.price) / prev.price) * 100, unit };
}

/**
 * 한 날의 15분 슬롯 행(여러 지표 섞임)에서 "여러 지표가 같이 임계값을 넘어 움직인 슬롯"을 찾는다.
 *
 * - 변화는 같은 지표의 **바로 앞 슬롯**(연속, 15분 간격)과 견준다. 앞 슬롯이 없거나 시세 시각이 1시간 넘게 벌어졌으면
 *   (휴장 뒤 첫 시세) 그 슬롯의 그 지표는 변화를 재지 않는다. 연속 선물의 월물이 바뀐 슬롯(`isContractRoll`)도 재지 않는다.
 * - 같이 움직임: 임계값(`CO_MOVE_RULES`)을 넘은 지표가 `CO_MOVE_MIN_INSTRUMENTS`개 이상이고 `CO_MOVE_MIN_GROUPS`개 이상의
 *   묶음에 걸쳐 있다. 방향은 맞추지 않는다 — 어느 쪽이든 함께 크게 움직인 것이고, 방향은 각 지표의 부호로 읽힌다.
 * - `episodes`는 이어진 슬롯을 합친 것이라 "몇 시부터"에 답한다. 입력 순서와 무관하고 계산은 반올림하지 않는다.
 *
 * `windowFrom`을 주면 그 시각 앞의 행은 비교 기준으로만 쓴다. 목록에 없는 지표는 무시한다(`CO_MOVE_RULES`가 판정 대상의 정본).
 */
export function findCoMovements(
    rows: readonly MacroSnapshotRow[],
    windowFrom: Date | null = null
): CoMovementResult {
    const bySlot = new Map(
        [
            ...Map.groupBy(
                rows.filter(r => Object.hasOwn(CO_MOVE_RULES, r.instrument)),
                r => r.slotAt.getTime()
            ),
        ].map(([time, slotRows]) => [
            time,
            new Map(slotRows.map(r => [r.instrument, r])),
        ])
    );
    // `windowFrom` 앞의 슬롯은 첫 슬롯의 "바로 앞 슬롯"으로만 쓰고 결과에는 세지 않는다.
    const slotTimes = [...bySlot.keys()]
        .filter(time => windowFrom === null || time >= windowFrom.getTime())
        .toSorted((a, b) => a - b);

    const slots = slotTimes.flatMap((time): CoMoveSlot[] => {
        const current = bySlot.get(time);
        const previous = bySlot.get(time - MACRO_SLOT_MS);
        if (current === undefined || previous === undefined) return [];
        const moves = [...current].flatMap(([instrument, cur]): SlotMove[] => {
            const prev = previous.get(instrument);
            const rule =
                CO_MOVE_RULES[instrument as keyof typeof CO_MOVE_RULES];
            if (prev === undefined) return [];
            const measured = changeOf(instrument, prev, cur);
            if (measured === null) return [];
            return [
                {
                    instrument,
                    ...measured,
                    breach: Math.abs(measured.change) >= rule.threshold,
                },
            ];
        });
        const breached = moves.filter(m => m.breach);
        const groups = new Set(
            breached.map(
                m =>
                    CO_MOVE_RULES[m.instrument as keyof typeof CO_MOVE_RULES]
                        .group
            )
        );
        return breached.length >= CO_MOVE_MIN_INSTRUMENTS &&
            groups.size >= CO_MOVE_MIN_GROUPS
            ? [
                  {
                      slotAt: new Date(time),
                      moves,
                      breachCount: breached.length,
                      groupCount: groups.size,
                  },
              ]
            : [];
    });

    return {
        slotsRead: slotTimes.length,
        firstSlot: slotTimes.length > 0 ? new Date(slotTimes[0]) : null,
        lastSlot:
            slotTimes.length > 0
                ? new Date(slotTimes[slotTimes.length - 1])
                : null,
        slots,
        episodes: toEpisodes(slots),
    };
}

/** 이어진(15분 간격) 슬롯을 한 에피소드로 합친다. 입력은 시간 오름차순이다. */
function toEpisodes(slots: readonly CoMoveSlot[]): CoMoveEpisode[] {
    return slots.reduce<CoMoveEpisode[]>((episodes, slot) => {
        const breached = slot.moves
            .filter(m => m.breach)
            .map(m => m.instrument);
        const last = episodes[episodes.length - 1];
        if (last !== undefined && slot.slotAt.getTime() <= last.to.getTime()) {
            return [
                ...episodes.slice(0, -1),
                {
                    from: last.from,
                    to: new Date(slot.slotAt.getTime() + MACRO_SLOT_MS),
                    slots: last.slots + 1,
                    instruments: [
                        ...new Set([...last.instruments, ...breached]),
                    ],
                },
            ];
        }
        return [
            ...episodes,
            {
                from: slot.slotAt,
                to: new Date(slot.slotAt.getTime() + MACRO_SLOT_MS),
                slots: 1,
                instruments: [...new Set(breached)],
            },
        ];
    }, []);
}
