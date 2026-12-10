import type { MacroSnapshotRow } from '@/entities/macro-snapshot/model';
import {
    MACRO_FMP_INSTRUMENTS,
    MACRO_YAHOO_INSTRUMENTS,
    type MacroSnapshotSource,
} from '@/shared/config/macroPulse';
import type { PulseQuotes } from './types';

interface BuildSnapshotRowsInput {
    slotAt: Date;
    fmp: PulseQuotes;
    yahoo: PulseQuotes;
}

interface BuildSnapshotRowsResult {
    rows: MacroSnapshotRow[];
    /** 시세를 못 받은 지표(가격이 유한하지 않은 경우 포함). */
    missing: string[];
    /** 행을 하나도 못 만든 소스. 한 소스가 통째로 비면 부분 성공으로 덮이지 않게 따로 알린다. */
    emptySources: MacroSnapshotSource[];
}

function rowsFor(
    source: MacroSnapshotSource,
    instruments: readonly string[],
    quotes: PulseQuotes,
    slotAt: Date
): BuildSnapshotRowsResult {
    const rows: MacroSnapshotRow[] = [];
    const missing: string[] = [];
    for (const instrument of instruments) {
        const quote = quotes.get(instrument);
        if (
            quote === undefined ||
            quote === null ||
            !Number.isFinite(quote.price)
        ) {
            missing.push(instrument);
            continue;
        }
        rows.push({
            slotAt,
            instrument,
            price: quote.price,
            changePct: quote.changePct,
            quoteAt: quote.quoteAt,
            source,
        });
    }
    return { rows, missing, emptySources: rows.length === 0 ? [source] : [] };
}

/** 슬롯 한 개의 행을 만든다. 못 받은 지표는 행 없이 `missing`에만 남는다(나머지는 저장한다). */
export function buildSnapshotRows({
    slotAt,
    fmp,
    yahoo,
}: BuildSnapshotRowsInput): BuildSnapshotRowsResult {
    const fromFmp = rowsFor('fmp', MACRO_FMP_INSTRUMENTS, fmp, slotAt);
    const fromYahoo = rowsFor('yahoo', MACRO_YAHOO_INSTRUMENTS, yahoo, slotAt);
    return {
        rows: [...fromFmp.rows, ...fromYahoo.rows],
        missing: [...fromFmp.missing, ...fromYahoo.missing],
        emptySources: [...fromFmp.emptySources, ...fromYahoo.emptySources],
    };
}
