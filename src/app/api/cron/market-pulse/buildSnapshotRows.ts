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
    /** 시세를 못 받은 지표(가격이 유한하지 않거나 0 이하인 경우 포함). */
    missing: string[];
    /** 행을 하나도 못 만든 소스. 한 소스가 통째로 비면 부분 성공으로 덮이지 않게 따로 알린다. */
    emptySources: MacroSnapshotSource[];
}

/**
 * 0 이하 가격은 공급자가 빈 값·장애 응답을 0으로 채운 경우가 거의 전부라 받지 못한 것으로 친다. 예외는 원유 선물(CL=F)이다.
 * 2020년 4월처럼 만기 직전 음수 가격이 실제로 날 수 있는데, 그 드문 틱은 빠진 것으로 기록하는 쪽을 택했다
 * (0을 진짜 시세로 저장해 반응 계산을 망치는 것보다 낫다).
 */
function isUsablePrice(price: number): boolean {
    return Number.isFinite(price) && price > 0;
}

function rowsFor(
    source: MacroSnapshotSource,
    instruments: readonly string[],
    quotes: PulseQuotes,
    slotAt: Date
): BuildSnapshotRowsResult {
    const rows = instruments.flatMap((instrument): MacroSnapshotRow[] => {
        const quote = quotes.get(instrument);
        if (quote === undefined || quote === null) return [];
        if (!isUsablePrice(quote.price)) return [];
        return [
            {
                slotAt,
                instrument,
                price: quote.price,
                changePct: quote.changePct,
                quoteAt: quote.quoteAt,
                source,
            },
        ];
    });
    const stored = new Set(rows.map(row => row.instrument));
    const missing = instruments.filter(instrument => !stored.has(instrument));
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
