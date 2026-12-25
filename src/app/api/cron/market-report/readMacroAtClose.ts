import {
    SAME_TIME_TOLERANCE_MINUTES,
    sameTimePrevSession,
} from '@/entities/macro-snapshot/lib/sameTimePrevSession';
import type { MacroSnapshotRow } from '@/entities/macro-snapshot/model';
import type { QuoteRow } from '@/entities/market-article/model';
import {
    isContinuousFuture,
    MACRO_INSTRUMENTS,
    type MacroInstrument,
} from '@/shared/config/macroPulse';
import { roundTo2Decimals } from '@/shared/lib/roundTo2Decimals';

/** `macro_snapshots.readNearest`와 같은 시그니처. 실제 구현은 `createDeps.ts`, 테스트는 가짜다. */
export type ReadMacroNearest = (
    instrument: string,
    at: Date,
    toleranceMin: number
) => Promise<MacroSnapshotRow | null>;

/** 마감 슬롯 값과 전 거래일 같은 ET 시각 슬롯 값. 슬롯이 없으면 그 종목은 맵에 없다. */
export interface MacroAtClose {
    readonly current: ReadonlyMap<string, MacroSnapshotRow>;
    readonly previous: ReadonlyMap<string, MacroSnapshotRow>;
}

/** 스냅샷 시세 행의 심볼(`GSPC`, `GCUSD`, `CL=F`…)이 가리키는 `macro_snapshots` 종목. 거기에 없는 행(섹터 ETF)은 `null`. */
export function macroInstrumentOf(symbol: string): MacroInstrument | null {
    const found = MACRO_INSTRUMENTS.find(
        instrument => instrument === symbol || instrument === `^${symbol}`
    );
    return found ?? null;
}

/**
 * 마감 슬롯(±`SAME_TIME_TOLERANCE_MINUTES`)과, 그 시각과 **같은 ET 벽시계**의 직전 거래일 슬롯을
 * 종목마다 읽는다. 직전 거래일을 못 찾으면(탐색 상한 밖) 전일 맵은 비어 있다.
 *
 * DB 오류는 던진다 — 호출부가 `macro` 결측으로 흡수한다. 슬롯이 없는 것은 오류가 아니라 맵에서 빠지는 것이다.
 */
export async function readMacroAtClose(
    read: ReadMacroNearest,
    instruments: readonly string[],
    closeAtMs: number
): Promise<MacroAtClose> {
    const closeAt = new Date(closeAtMs);
    const previousAt = sameTimePrevSession(closeAt);
    const unique = [...new Set(instruments)];
    const readAt = async (
        at: Date | null
    ): Promise<Map<string, MacroSnapshotRow>> => {
        if (at === null) return new Map();
        const rows = await Promise.all(
            unique.map(instrument =>
                read(instrument, at, SAME_TIME_TOLERANCE_MINUTES)
            )
        );
        return new Map(
            rows.flatMap((row, index) =>
                row === null ? [] : [[unique[index], row] as const]
            )
        );
    };
    const [current, previous] = await Promise.all([
        readAt(closeAt),
        readAt(previousAt),
    ]);
    return { current, previous };
}

/**
 * 전 거래일 같은 시각 대비 등락률(%). 두 시점 값이 모두 있고 직전 값이 0보다 클 때만 낸다 — 없는 값을 0이나 추정으로
 * 채우지 않는다. 소수 둘째 자리로 반올림한다.
 *
 * 연속 선물(`=F`)은 늘 `null`이다: 두 시점이 서로 다른 월물일 수 있는데 슬롯은 어느 월물인지 담지 않는다.
 */
export function sameTimeChangePct(
    macro: MacroAtClose,
    instrument: string
): number | null {
    if (isContinuousFuture(instrument)) return null;
    const current = macro.current.get(instrument)?.price;
    const previous = macro.previous.get(instrument)?.price;
    if (current === undefined || previous === undefined) return null;
    if (!Number.isFinite(current) || !(previous > 0)) return null;
    return roundTo2Decimals((current / previous - 1) * 100);
}

/** 시세 행에 같은 시각 대비 값을 더한다. 값이 없으면 행을 그대로 둔다(필드를 만들지 않는다). */
export function withSameTimeChange(
    row: QuoteRow,
    macro: MacroAtClose
): QuoteRow {
    const instrument = macroInstrumentOf(row.symbol);
    const pct =
        instrument === null ? null : sameTimeChangePct(macro, instrument);
    return pct === null ? row : { ...row, vsPrevSameTimePct: pct };
}
