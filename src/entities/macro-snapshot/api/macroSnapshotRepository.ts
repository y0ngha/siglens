import 'server-only';
import { and, asc, eq, gte, lt, lte, sql } from 'drizzle-orm';
import type { MacroSnapshotSource } from '@/shared/config/macroPulse';
import { MS_PER_MINUTE } from '@/shared/config/time';
import { DB_TRANSIENT_RETRY } from '@/shared/db/isTransientDbError';
import { macroSnapshots } from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';
import { withRetry } from '@/shared/lib/withRetry';
import type { MacroSnapshotRow } from '../model';

export interface MacroSnapshotRepository {
    /**
     * 한 슬롯의 행들을 넣는다. 같은 (`slotAt`, `instrument`)가 이미 있으면 **기존 값을 두고** 건너뛴다(크론 재시도·
     * 중복 실행에 멱등). 새로 쓴 행 수를 돌려준다.
     * `price`가 유한하지 않은 행(NaN·Infinity)은 쓰지 않고 건너뛴다. 유한하지 않은 `changePct`는 `null`로 쓴다.
     */
    insertSlot(rows: readonly MacroSnapshotRow[]): Promise<number>;
    /** `[from, to)` 범위의 한 종목 행(슬롯 오름차순). */
    readRange(
        instrument: string,
        from: Date,
        to: Date
    ): Promise<MacroSnapshotRow[]>;
    /** `at`에서 ±`toleranceMin`분 안에서 가장 가까운 슬롯. 같은 거리면 이른 쪽. 없으면 `null`. */
    readNearest(
        instrument: string,
        at: Date,
        toleranceMin: number
    ): Promise<MacroSnapshotRow | null>;
    /** `date`보다 앞선 슬롯을 지운다. 지운 행 수를 돌려준다. */
    pruneBefore(date: Date): Promise<number>;
}

type MacroSnapshotDbRow = typeof macroSnapshots.$inferSelect;

/** numeric은 문자열로 온다. 컬럼 정밀도(20,6)·(10,4)는 double이 담을 수 있는 범위다. */
function toRow(row: MacroSnapshotDbRow): MacroSnapshotRow {
    return {
        slotAt: row.slotAt,
        instrument: row.instrument,
        price: Number(row.price),
        changePct: row.changePct === null ? null : Number(row.changePct),
        quoteAt: row.quoteAt,
        source: row.source as MacroSnapshotSource,
    };
}

export class DrizzleMacroSnapshotRepository implements MacroSnapshotRepository {
    constructor(private readonly db: SiglensDatabase) {}

    async insertSlot(rows: readonly MacroSnapshotRow[]): Promise<number> {
        const values = rows
            .filter(r => Number.isFinite(r.price))
            .map(r => ({
                slotAt: r.slotAt,
                instrument: r.instrument,
                price: String(r.price),
                changePct:
                    r.changePct === null || !Number.isFinite(r.changePct)
                        ? null
                        : String(r.changePct),
                quoteAt: r.quoteAt,
                source: r.source,
            }));
        if (values.length === 0) return 0;
        const written = await withRetry(
            () =>
                this.db
                    .insert(macroSnapshots)
                    .values(values)
                    .onConflictDoNothing({
                        target: [
                            macroSnapshots.slotAt,
                            macroSnapshots.instrument,
                        ],
                    })
                    .returning({ instrument: macroSnapshots.instrument }),
            DB_TRANSIENT_RETRY
        );
        return written.length;
    }

    async readRange(
        instrument: string,
        from: Date,
        to: Date
    ): Promise<MacroSnapshotRow[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select()
                    .from(macroSnapshots)
                    .where(
                        and(
                            eq(macroSnapshots.instrument, instrument),
                            gte(macroSnapshots.slotAt, from),
                            lt(macroSnapshots.slotAt, to)
                        )
                    )
                    .orderBy(asc(macroSnapshots.slotAt)),
            DB_TRANSIENT_RETRY
        );
        return rows.map(toRow);
    }

    /**
     * `[from, to)` 범위의 **모든 종목** 행(슬롯 오름차순, 같은 슬롯은 종목 오름차순). 하루치 15분 슬롯을 한 번에 읽어
     * 같이 움직임을 계산하는 데 쓴다(`findCoMovements`). 인터페이스에는 올리지 않는다 — 크론 쪽 대역이 구현할 필요가 없다.
     */
    async readAllInstruments(
        from: Date,
        to: Date
    ): Promise<MacroSnapshotRow[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select()
                    .from(macroSnapshots)
                    .where(
                        and(
                            gte(macroSnapshots.slotAt, from),
                            lt(macroSnapshots.slotAt, to)
                        )
                    )
                    .orderBy(
                        asc(macroSnapshots.slotAt),
                        asc(macroSnapshots.instrument)
                    ),
            DB_TRANSIENT_RETRY
        );
        return rows.map(toRow);
    }

    async readNearest(
        instrument: string,
        at: Date,
        toleranceMin: number
    ): Promise<MacroSnapshotRow | null> {
        const toleranceMs = toleranceMin * MS_PER_MINUTE;
        const [row] = await withRetry(
            () =>
                this.db
                    .select()
                    .from(macroSnapshots)
                    .where(
                        and(
                            eq(macroSnapshots.instrument, instrument),
                            gte(
                                macroSnapshots.slotAt,
                                new Date(at.getTime() - toleranceMs)
                            ),
                            lte(
                                macroSnapshots.slotAt,
                                new Date(at.getTime() + toleranceMs)
                            )
                        )
                    )
                    .orderBy(
                        sql`abs(extract(epoch from (${macroSnapshots.slotAt} - ${at.toISOString()}::timestamptz)))`,
                        asc(macroSnapshots.slotAt)
                    )
                    .limit(1),
            DB_TRANSIENT_RETRY
        );
        return row === undefined ? null : toRow(row);
    }

    async pruneBefore(date: Date): Promise<number> {
        const deleted = await withRetry(
            () =>
                this.db
                    .delete(macroSnapshots)
                    .where(lt(macroSnapshots.slotAt, date))
                    .returning({ instrument: macroSnapshots.instrument }),
            DB_TRANSIENT_RETRY
        );
        return deleted.length;
    }
}
