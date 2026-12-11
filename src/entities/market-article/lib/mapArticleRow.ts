import type { marketArticles } from '@/shared/db/schema';
import type {
    KrCloseArticleRecord,
    KrPreopenArticleRecord,
    MarketArticleIndexEntry,
    MarketArticleListItem,
    MarketArticleRecord,
    PreopenArticleRecord,
} from '../model';
import {
    parseKrCloseSnapshot,
    parseKrPreopenSnapshot,
    parseNarrative,
    parsePreopenSnapshot,
    parseSnapshot,
    parseSources,
    parseVerification,
} from './parseArticleJson';

/** `select()`가 돌려주는 행(타임스탬프는 `Date`, jsonb는 `unknown`). */
export type MarketArticleDbRow = typeof marketArticles.$inferSelect;

function isoOrNull(value: Date | null): string | null {
    return value === null ? null : value.toISOString();
}

function toArticleRecordBase(row: MarketArticleDbRow) {
    return {
        id: row.id,
        kind: row.kind,
        market: row.market,
        slug: row.slug,
        sessionDate: row.sessionDate,
        locale: row.locale,
        title: row.title,
        summary: row.summary,
        narrative: parseNarrative(row.narrative, row.slug),
        sources: parseSources(row.sources, row.slug),
        status: row.status,
        verification: parseVerification(row.verification, row.slug),
        model: row.model,
        promptVersion: row.promptVersion,
        indexable: row.indexable,
        attempts: row.attempts,
        publishedAt: isoOrNull(row.publishedAt),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
    };
}

/** 전체 행 → 장 마감 글 기록. 날짜는 ISO 문자열로 바꾼다(데이터 캐시가 JSON이라). 깨진 jsonb는 던진다. */
export function toArticleRecord(row: MarketArticleDbRow): MarketArticleRecord {
    return {
        ...toArticleRecordBase(row),
        data: parseSnapshot(row.data, row.slug),
    };
}

/** 장 시작 전 글 행 → 기록. `data`만 장 시작 전 스냅샷으로 읽고 나머지는 `toArticleRecord`와 같다. */
export function toPreopenArticleRecord(
    row: MarketArticleDbRow
): PreopenArticleRecord {
    return {
        ...toArticleRecordBase(row),
        data: parsePreopenSnapshot(row.data, row.slug),
    };
}

/** 한국 장 마감 글 행 → 기록. `data`만 한국 스냅샷으로 읽는다. 깨진 jsonb는 던진다. */
export function toKrCloseArticleRecord(
    row: MarketArticleDbRow
): KrCloseArticleRecord {
    return {
        ...toArticleRecordBase(row),
        data: parseKrCloseSnapshot(row.data, row.slug),
    };
}

/** 한국 장 시작 전 글 행 → 기록. */
export function toKrPreopenArticleRecord(
    row: MarketArticleDbRow
): KrPreopenArticleRecord {
    return {
        ...toArticleRecordBase(row),
        data: parseKrPreopenSnapshot(row.data, row.slug),
    };
}

/** 목록용 행(`data`·`sources`·`verification` 없이 읽은 것) → 목록 항목. */
export type MarketArticleListDbRow = Pick<
    MarketArticleDbRow,
    | 'id'
    | 'kind'
    | 'market'
    | 'slug'
    | 'sessionDate'
    | 'locale'
    | 'title'
    | 'summary'
    | 'narrative'
    | 'status'
    | 'model'
    | 'promptVersion'
    | 'indexable'
    | 'attempts'
    | 'publishedAt'
    | 'updatedAt'
>;

export function toArticleListItem(
    row: MarketArticleListDbRow
): MarketArticleListItem {
    return {
        id: row.id,
        kind: row.kind,
        market: row.market,
        slug: row.slug,
        sessionDate: row.sessionDate,
        locale: row.locale,
        title: row.title,
        summary: row.summary,
        narrative: parseNarrative(row.narrative, row.slug),
        status: row.status,
        model: row.model,
        promptVersion: row.promptVersion,
        indexable: row.indexable,
        attempts: row.attempts,
        publishedAt: isoOrNull(row.publishedAt),
        updatedAt: row.updatedAt.toISOString(),
    };
}

export function toIndexEntry(
    row: Pick<
        MarketArticleDbRow,
        'kind' | 'slug' | 'sessionDate' | 'publishedAt' | 'updatedAt'
    > &
        Partial<Pick<MarketArticleDbRow, 'market'>>
): MarketArticleIndexEntry {
    return {
        kind: row.kind,
        ...(row.market === undefined ? {} : { market: row.market }),
        slug: row.slug,
        sessionDate: row.sessionDate,
        publishedAt: isoOrNull(row.publishedAt),
        updatedAt: row.updatedAt.toISOString(),
    };
}
