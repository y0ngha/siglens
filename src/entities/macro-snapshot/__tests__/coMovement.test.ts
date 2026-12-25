import { describe, expect, it } from 'vitest';
import {
    CO_MOVE_MIN_GROUPS,
    CO_MOVE_MIN_INSTRUMENTS,
    CO_MOVE_RULES,
    MACRO_SLOT_MS,
    macroChangeUnit,
} from '@/shared/config/macroPulse';
import { findCoMovements } from '../lib/coMovement';
import type { MacroSnapshotRow } from '../model';

const T0 = Date.parse('2026-12-10T14:00:00.000Z');
const at = (slot: number): Date => new Date(T0 + slot * MACRO_SLOT_MS);

const row = (
    slot: number,
    instrument: string,
    price: number,
    over: Partial<MacroSnapshotRow> = {}
): MacroSnapshotRow => ({
    slotAt: at(slot),
    instrument,
    price,
    changePct: null,
    quoteAt: at(slot),
    source: 'yahoo',
    ...over,
});

/** 슬롯 0은 기준 가격, 슬롯 1에서 `moves`의 비율(%)만큼 움직인다. */
function twoSlots(
    base: Record<string, number>,
    movesPct: Record<string, number>
): MacroSnapshotRow[] {
    return Object.entries(base).flatMap(([instrument, price]) => [
        row(0, instrument, price),
        row(1, instrument, price * (1 + (movesPct[instrument] ?? 0) / 100)),
    ]);
}

const BASE = {
    '^GSPC': 6000,
    '^VIX': 20,
    'CL=F': 70,
    'DX-Y.NYB': 105,
    '^TNX': 4.2,
    GCUSD: 2700,
};

describe('findCoMovements', () => {
    it('임계값을 넘은 지표가 3개 이상이고 2개 묶음에 걸치면 그 슬롯을 돌려준다', () => {
        const result = findCoMovements(
            twoSlots(BASE, { '^GSPC': -0.5, '^VIX': 6, 'CL=F': -1 })
        );
        expect(result.slots).toHaveLength(1);
        const [slot] = result.slots;
        expect(slot?.slotAt).toEqual(at(1));
        expect(slot?.breachCount).toBe(3);
        expect(slot?.groupCount).toBe(3);
        expect(
            slot?.moves.filter(m => m.breach).map(m => m.instrument)
        ).toEqual(expect.arrayContaining(['^GSPC', '^VIX', 'CL=F']));
    });

    it('임계값 바로 아래의 움직임은 세지 않는다(2개만 넘음)', () => {
        const result = findCoMovements(
            twoSlots(BASE, { '^GSPC': -0.5, '^VIX': 6, 'CL=F': -0.39 })
        );
        expect(result.slots).toEqual([]);
    });

    it('지수 여럿이 같이 움직여도 한 묶음(equity)뿐이면 같이 움직인 슬롯이 아니다', () => {
        const base = { '^GSPC': 6000, '^DJI': 44000, '^IXIC': 19000 };
        const result = findCoMovements(
            twoSlots(base, { '^GSPC': -0.5, '^DJI': -0.5, '^IXIC': -0.5 })
        );
        expect(result.slots).toEqual([]);
    });

    it('금리는 가격 차이 x 100을 bp로 재서 2bp 이상이면 넘은 것이다', () => {
        const result = findCoMovements(
            [
                ...twoSlots(BASE, { '^GSPC': -0.5, '^VIX': 6 }),
                // 4.2 -> 4.23 = 3bp
            ].map(r =>
                r.instrument === '^TNX' &&
                r.slotAt.getTime() === at(1).getTime()
                    ? { ...r, price: 4.23 }
                    : r
            )
        );
        const tnx = result.slots[0]?.moves.find(m => m.instrument === '^TNX');
        expect(tnx?.unit).toBe('bp');
        expect(tnx?.change).toBeCloseTo(3, 6);
        expect(tnx?.breach).toBe(true);
    });

    it('임계값과 정확히 같은 움직임은 넘은 것으로 센다(VIX 4%)', () => {
        const result = findCoMovements(
            twoSlots(
                { ...BASE, '^VIX': 100 },
                {
                    '^GSPC': -0.5,
                    'CL=F': -1,
                    '^VIX': 4,
                }
            )
        );
        const vix = result.slots[0]?.moves.find(m => m.instrument === '^VIX');
        expect(vix?.change).toBe(4);
        expect(vix?.breach).toBe(true);
    });

    it('시세 시각 차이가 정확히 1시간이면 잰다(경계), 1분 넘으면 건너뛴다', () => {
        const rowsWithGap = (gapMs: number) =>
            Object.entries(BASE).flatMap(([i, p]) => [
                row(0, i, p, { quoteAt: new Date(T0 - gapMs) }),
                row(1, i, p * 1.05, { quoteAt: new Date(T0 + MACRO_SLOT_MS) }),
            ]);
        const slotGap = MACRO_SLOT_MS;
        const hour = 3_600_000;
        expect(findCoMovements(rowsWithGap(hour - slotGap)).slots).toHaveLength(
            1
        );
        expect(
            findCoMovements(rowsWithGap(hour - slotGap + 60_000)).slots
        ).toEqual([]);
    });

    it('방향이 달라도 임계값을 넘으면 함께 센다(부호는 변화에 남는다)', () => {
        const result = findCoMovements(
            twoSlots(BASE, { '^GSPC': 0.5, '^VIX': -6, 'DX-Y.NYB': 0.2 })
        );
        const moves = result.slots[0]?.moves ?? [];
        expect(moves.find(m => m.instrument === '^VIX')?.change).toBeLessThan(
            0
        );
        expect(
            moves.find(m => m.instrument === '^GSPC')?.change
        ).toBeGreaterThan(0);
        expect(result.slots).toHaveLength(1);
    });

    it('앞 슬롯이 없는 첫 슬롯은 판정하지 않는다', () => {
        const result = findCoMovements(
            Object.entries(BASE).map(([i, p]) => row(0, i, p))
        );
        expect(result.slots).toEqual([]);
        expect(result.slotsRead).toBe(1);
    });

    it('시세 시각이 1시간 넘게 벌어진 변화(휴장 뒤 첫 시세)는 재지 않는다', () => {
        const rows = Object.entries(BASE).flatMap(([i, p]) => [
            row(0, i, p, { quoteAt: new Date(T0 - 18 * 3_600_000) }),
            row(1, i, p * 1.05),
        ]);
        const result = findCoMovements(rows);
        expect(result.slots).toEqual([]);
    });

    it('에피소드는 이어진 슬롯을 합치고 끊긴 슬롯은 따로 센다', () => {
        const hit = (slot: number) =>
            Object.entries({ '^GSPC': 6000, '^VIX': 20, 'CL=F': 70 }).map(
                ([i, p]) => row(slot, i, p)
            );
        const prices = (slot: number, mult: Record<string, number>) =>
            Object.entries({ '^GSPC': 6000, '^VIX': 20, 'CL=F': 70 }).map(
                ([i, p]) => row(slot, i, p * (mult[i] ?? 1))
            );
        const rows = [
            ...hit(0),
            ...prices(1, { '^GSPC': 0.99, '^VIX': 1.1, 'CL=F': 0.98 }),
            ...prices(2, { '^GSPC': 0.97, '^VIX': 1.2, 'CL=F': 0.96 }),
            // 슬롯 3은 조용하다
            ...prices(3, { '^GSPC': 0.97, '^VIX': 1.2, 'CL=F': 0.96 }),
            ...prices(4, { '^GSPC': 0.97, '^VIX': 1.2, 'CL=F': 0.96 }),
        ];
        const result = findCoMovements(rows);
        expect(result.slots.map(s => s.slotAt.getTime())).toEqual([
            at(1).getTime(),
            at(2).getTime(),
        ]);
        expect(result.episodes).toHaveLength(1);
        expect(result.episodes[0]).toMatchObject({
            from: at(1),
            to: at(3),
            slots: 2,
        });
        expect(result.episodes[0]?.instruments).toEqual(
            expect.arrayContaining(['^GSPC', '^VIX', 'CL=F'])
        );
    });

    it('windowFrom 앞의 슬롯은 기준으로만 쓰고 읽은 슬롯 수에 세지 않는다', () => {
        const result = findCoMovements(
            twoSlots(BASE, { '^GSPC': -0.5, '^VIX': 6, 'CL=F': -1 }),
            at(1)
        );
        expect(result.slotsRead).toBe(1);
        expect(result.firstSlot).toEqual(at(1));
        expect(result.slots).toHaveLength(1);
    });

    it('앞 슬롯 가격이 0인 % 지표는 변화를 재지 않고 넘은 지표로 세지 않는다', () => {
        const rows = twoSlots(
            { ...BASE, '^GSPC': 0 },
            { '^VIX': 6, 'CL=F': -1, 'DX-Y.NYB': 0.5 }
        ).map(r =>
            r.instrument === '^GSPC' && r.slotAt.getTime() === at(1).getTime()
                ? { ...r, price: 6000 }
                : r
        );

        const [slot] = findCoMovements(rows).slots;

        expect(slot?.moves.map(m => m.instrument)).not.toContain('^GSPC');
        expect(slot?.breachCount).toBe(3);
    });

    it('앞 슬롯에 없던 지표는 변화를 재지 않고 나머지로 판정한다', () => {
        const rows = twoSlots(BASE, {
            '^GSPC': -0.5,
            '^VIX': 6,
            'CL=F': -1,
        }).filter(
            r =>
                !(
                    r.instrument === '^VIX' &&
                    r.slotAt.getTime() === at(0).getTime()
                )
        );

        const result = findCoMovements(rows);

        expect(result.slots).toEqual([]);
        expect(result.slotsRead).toBe(2);
    });

    it('넘은 지표가 최소 개수이고 묶음 수가 최소와 같으면 같이 움직인 슬롯이다', () => {
        const base = { '^GSPC': 6000, '^DJI': 44000, '^VIX': 20 };
        const result = findCoMovements(
            twoSlots(base, { '^GSPC': -0.5, '^DJI': -0.5, '^VIX': 6 })
        );

        expect(result.slots).toHaveLength(1);
        expect(result.slots[0]?.breachCount).toBe(CO_MOVE_MIN_INSTRUMENTS);
        expect(result.slots[0]?.groupCount).toBe(CO_MOVE_MIN_GROUPS);
    });

    it('입력 행의 순서가 뒤섞여도 슬롯과 첫·끝 슬롯은 시간 순이다', () => {
        // 슬롯마다 앞 슬롯 대비 주가 -1%, 변동성 +5%, 유가 -1%로 임계값을 넘는다.
        const stepPct: Record<string, number> = {
            '^GSPC': -1,
            '^VIX': 5,
            'CL=F': -1,
        };
        const hit = (slot: number) =>
            Object.entries({ '^GSPC': 6000, '^VIX': 20, 'CL=F': 70 }).map(
                ([i, p]) => row(slot, i, p * (1 + stepPct[i] / 100) ** slot)
            );
        const rows = [hit(0), hit(1), hit(2), hit(3)].flat();

        const forward = findCoMovements(rows);
        const reversed = findCoMovements([...rows].reverse());

        expect(forward.slots.map(s => s.slotAt)).toEqual([at(1), at(2), at(3)]);
        expect(reversed.slots.map(s => s.slotAt)).toEqual([
            at(1),
            at(2),
            at(3),
        ]);
        expect(reversed.firstSlot).toEqual(at(0));
        expect(reversed.lastSlot).toEqual(at(3));
        expect(reversed.slotsRead).toBe(4);
    });

    it('행이 없으면 읽은 슬롯이 0이고 첫·끝 슬롯은 null이다', () => {
        expect(findCoMovements([])).toEqual({
            slotsRead: 0,
            firstSlot: null,
            lastSlot: null,
            slots: [],
            episodes: [],
        });
    });

    it('목록에 없는 지표는 무시한다', () => {
        const result = findCoMovements(
            twoSlots({ UNKNOWN: 10, FOO: 5, BAR: 1 }, { UNKNOWN: 50, FOO: 50 })
        );
        expect(result.slotsRead).toBe(0);
        expect(result.slots).toEqual([]);
    });
});

/**
 * 임계값(잠정, 2σ 어림)이 현실적인 날에 맞는지 보는 시계열 시험. 15분 변동폭의 1σ를 임계값의 절반으로 놓고, 평온한 날은
 * 모든 지표가 1.3σ 안에서 어긋나게 움직이고(드문 단독 2.2σ 튐은 있다), 큰 사건일은 사건 슬롯 몇 개에서 여러 묶음이 함께 튄다.
 */
describe('findCoMovements - 하루치 시계열', () => {
    const START: Record<string, number> = {
        '^GSPC': 6000,
        '^DJI': 44000,
        '^IXIC': 19000,
        '^RUT': 2300,
        '^NDX': 21000,
        'ES=F': 6010,
        'NQ=F': 21100,
        '^VIX': 16,
        GCUSD: 2700,
        BTCUSD: 98000,
        '^TNX': 4.2,
        '2YY=F': 4.1,
        'DX-Y.NYB': 105,
        'KRW=X': 1400,
        'CL=F': 70,
        'NG=F': 3,
    };
    const instruments = Object.keys(START);
    const SLOTS = 26;
    /** 1σ 단위의 평온한 변화 패턴(절대값 1.3 이하). 지표와 슬롯마다 다른 자리를 읽어 서로 어긋난다. */
    const CALM = [0.3, -0.8, 1.1, -0.5, 0.9, -1.3, 0.2, 0.7, -1.0, 0.4, -0.2];
    const sigmaOf = (instrument: string): number =>
        CO_MOVE_RULES[instrument as keyof typeof CO_MOVE_RULES].threshold / 2;

    function nextPrice(
        instrument: string,
        previous: number,
        step: number,
        slot: number
    ): number {
        if (slot === 0) return previous;
        // 금리는 가격이 이미 %라서 변화가 bp(가격 차이 x 100)이고, 나머지는 %다.
        return macroChangeUnit(instrument) === 'bp'
            ? previous + step / 100
            : previous * (1 + step / 100);
    }

    /** `shocks`는 슬롯 번호 → (지표 → 1σ 단위 변화)로 평온한 변화를 덮어쓴다. */
    function day(
        shocks: Record<number, Record<string, number>> = {}
    ): MacroSnapshotRow[] {
        const prices = new Map(Object.entries(START));
        return Array.from({ length: SLOTS }, (_, slot) =>
            instruments.map((instrument, index) => {
                const previous = prices.get(instrument) as number;
                const sigmas =
                    shocks[slot]?.[instrument] ??
                    (CALM[(slot * 3 + index * 5) % CALM.length] as number);
                const step = sigmas * sigmaOf(instrument);
                const next = nextPrice(instrument, previous, step, slot);
                prices.set(instrument, next);
                return row(slot, instrument, next);
            })
        ).flat();
    }

    it('평온한 날은 같이 움직인 슬롯이 0개다', () => {
        const result = findCoMovements(day());
        expect(result.slotsRead).toBe(SLOTS);
        expect(result.slots).toEqual([]);
        expect(result.episodes).toEqual([]);
    });

    it('평온한 날 지표 하나가 단독으로 2.2σ 튀어도 같이 움직인 슬롯이 아니다', () => {
        const result = findCoMovements(
            day({ 6: { '^VIX': 2.2 }, 14: { 'CL=F': -2.2 } })
        );
        expect(result.slots).toEqual([]);
    });

    it('큰 사건일은 사건 슬롯만 같이 움직인 것으로 잡히고 5개 이하다', () => {
        // 사건 슬롯: 주식 하락, 변동성 상승, 금리 상승, 달러 상승, 금 상승이 한꺼번에 2.5σ 안팎. 다음 슬롯은 잔진동.
        const result = findCoMovements(
            day({
                10: {
                    '^GSPC': -3,
                    'ES=F': -3,
                    '^VIX': 3.5,
                    '^TNX': 3,
                    'DX-Y.NYB': 2.5,
                    GCUSD: 2.5,
                },
                11: {
                    '^GSPC': 1.2,
                    '^VIX': -2.5,
                    '^TNX': -2.5,
                    'DX-Y.NYB': -2.4,
                },
            })
        );
        expect(result.slots.length).toBeGreaterThanOrEqual(1);
        expect(result.slots.length).toBeLessThanOrEqual(5);
        expect(result.slots.map(slot => slot.slotAt)).toEqual([at(10), at(11)]);
        expect(result.episodes).toHaveLength(1);
        expect(result.episodes[0]?.from).toEqual(at(10));
    });
});

describe('findCoMovements: 연속 선물의 월물 교체', () => {
    const rows = (curChangePct: number): MacroSnapshotRow[] => [
        row(0, 'CL=F', 70, { changePct: 0.1 }),
        row(1, 'CL=F', 69, { changePct: curChangePct }),
        row(0, '^VIX', 20),
        row(1, '^VIX', 21.2),
        row(0, '^GSPC', 6000),
        row(1, '^GSPC', 5970),
    ];

    it('월물이 바뀐 슬롯의 선물 변화는 재지 않는다', () => {
        // 가격은 -1.4%인데 당일 등락률은 그대로다.
        expect(findCoMovements(rows(0.1)).slots).toEqual([]);
    });

    it('같은 가격 움직임이라도 등락률이 같이 움직였으면 잰다', () => {
        const [slot] = findCoMovements(rows(-1.33)).slots;
        expect(slot?.moves.map(m => m.instrument)).toContain('CL=F');
        expect(slot?.breachCount).toBe(3);
    });
});
