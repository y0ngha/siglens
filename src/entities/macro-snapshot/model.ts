import type { MacroSnapshotSource } from '@/shared/config/macroPulse';

/**
 * 거시 지표 한 슬롯의 한 종목 시세(`macro_snapshots` 한 행).
 * 키는 (`slotAt`, `instrument`)다. 같은 키를 다시 쓰면 첫 값이 남는다(`insertSlot`).
 */
export interface MacroSnapshotRow {
    /** 15분 슬롯의 시작(UTC). `slotOf`로 맞춘 값이어야 한다. */
    slotAt: Date;
    instrument: string;
    /** 소스가 준 시세 그대로의 단위. */
    price: number;
    /** 소스가 준 전일 대비 등락률(%). 없으면 null. */
    changePct: number | null;
    /** 시세 자체의 시각. 소스가 주지 않으면 null. */
    quoteAt: Date | null;
    source: MacroSnapshotSource;
}

/** 가격만 있는 시점. `reactionWindow`가 입력으로 받는다. */
export interface MacroPricePoint {
    slotAt: Date;
    price: number;
}
