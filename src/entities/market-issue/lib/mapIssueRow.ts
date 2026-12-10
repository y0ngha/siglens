import type { marketIssueEvents, marketIssues } from '@/shared/db/schema';
import type { MarketIssueRecord, MarketIssueStageEvent } from '../model';
import {
    MarketIssueRowError,
    parseEventReaction,
    parseReaction,
    parseVerification,
} from './parseIssueJson';

/** `select()`가 돌려주는 행(타임스탬프는 `Date`, jsonb는 `unknown`). */
export type MarketIssueDbRow = typeof marketIssues.$inferSelect;
export type MarketIssueEventDbRow = typeof marketIssueEvents.$inferSelect;

/** 행 → 기록. 날짜는 ISO 문자열로 바꾼다. 깨진 jsonb는 던진다. */
export function toIssueRecord(row: MarketIssueDbRow): MarketIssueRecord {
    return {
        id: row.id,
        slug: row.slug,
        market: row.market,
        topic: row.topic,
        eventKey: row.eventKey,
        titleKo: row.titleKo,
        summaryKo: row.summaryKo,
        stage: row.stage,
        status: row.status,
        scheduled: row.scheduled,
        firstSeen: row.firstSeen.toISOString(),
        lastSeen: row.lastSeen.toISOString(),
        articleCount: row.articleCount,
        outletCount: row.outletCount,
        reaction: parseReaction(row.reaction, row.slug),
        verification: parseVerification(row.verification, row.slug),
        indexable: row.indexable,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
    };
}

/**
 * 목록 읽기용: 깨진 행(`MarketIssueRowError`)은 건너뛰고 `onSkip`으로 알린다. 행 하나가 목록 전체(허브·sitemap)를
 * 내리지 않게 한다. 다른 에러는 그대로 던진다. 단건 읽기(`findBySlug`)는 이 함수를 쓰지 않고 던진다.
 */
export function toIssueRecords(
    rows: readonly MarketIssueDbRow[],
    onSkip: (error: MarketIssueRowError) => void
): MarketIssueRecord[] {
    return rows.flatMap(row => {
        try {
            return [toIssueRecord(row)];
        } catch (error) {
            if (error instanceof MarketIssueRowError) {
                onSkip(error);
                return [];
            }
            throw error;
        }
    });
}

export function toStageEvent(
    row: MarketIssueEventDbRow,
    slug: string
): MarketIssueStageEvent {
    return {
        id: row.id,
        issueId: row.issueId,
        stage: row.stage,
        at: row.at.toISOString(),
        reaction: parseEventReaction(row.reaction, slug),
    };
}
