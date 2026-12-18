import {
    VIX_3M_SYMBOL,
    VIX_9D_SYMBOL,
    VIX_INDEX_SYMBOL,
    usablePrice,
    vixTermShape,
    type VixTermShape,
} from '@/entities/market-article/lib/volatilityTerm';
import type { QuoteRow } from '@/entities/market-article/model';

export interface VolatilityTermTable {
    /** 9일물 → 30일물 → 3개월물. 읽지 못한 만기는 빠진다. */
    readonly rows: readonly QuoteRow[];
    /** 30일물과 3개월물을 견준 모양. 둘 중 하나라도 없으면 `null`이라 문장을 그리지 않는다. */
    readonly shape: VixTermShape | null;
}

/**
 * 마감 글의 VIX 기간구조 표. 9일물·3개월물은 스냅샷의 `volatilityTerm`, 30일물은 지수 표의 VIX 행이다(같은 값을 두 번
 * 모으지 않는다). 기간구조 줄이 하나도 없으면(옛 글, 못 읽은 날) `null`이라 구역을 그리지 않는다.
 */
export function volatilityTermTable(
    indices: readonly QuoteRow[],
    term: readonly QuoteRow[] | undefined,
    vix30Name: string
): VolatilityTermTable | null {
    if (term === undefined || term.length === 0) return null;
    const vix30 = indices.find(row => row.symbol === VIX_INDEX_SYMBOL);
    const ordered = [
        term.find(row => row.symbol === VIX_9D_SYMBOL),
        vix30 === undefined ? undefined : { ...vix30, nameKo: vix30Name },
        term.find(row => row.symbol === VIX_3M_SYMBOL),
    ].filter((row): row is QuoteRow => row !== undefined);
    const vix = usablePrice(indices, VIX_INDEX_SYMBOL);
    const vix3m = usablePrice(term, VIX_3M_SYMBOL);
    return {
        rows: ordered,
        shape: vix === null || vix3m === null ? null : vixTermShape(vix, vix3m),
    };
}

/** 모양별 문장. 호출부가 `t('vixTermContango')`처럼 키를 글자 그대로 불러 넘긴다(추출 스크립트가 키를 찾게). */
export type VixTermShapeTexts = Readonly<Record<VixTermShape, string>>;

/** 표의 모양 → 문장. 표가 없거나 모양을 못 가렸으면 `null`이라 문장을 그리지 않는다. */
export function volatilityTermShapeNote(
    table: VolatilityTermTable | null,
    texts: VixTermShapeTexts
): string | null {
    return table === null || table.shape === null ? null : texts[table.shape];
}
