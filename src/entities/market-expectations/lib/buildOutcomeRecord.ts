import { didHitTopBucket } from '@/entities/market-expectations/lib/bucketHit';
import {
    subjectPrefix,
    type MatchedCalendarEvent,
} from '@/entities/market-expectations/lib/calendarEventMatch';
import type {
    ExpectationOutcomeRecord,
    ExpectationSnapshotRow,
    IndexReactionEntry,
} from '@/entities/market-expectations/model';
import { KALSHI_SERIES } from '@/shared/config/marketExpectations';

/** 발표값 단위와 구간 단위가 같을 때만 구간에 넣을 수 있다. 다르면(`K` 대 천 단위 등) 적중을 판정하지 않는다. */
const PERCENT_UNIT = '%';

function unitsAgree(subject: string, calendarUnit: string): boolean {
    const series = KALSHI_SERIES.find(
        entry => entry.subjectPrefix === subjectPrefix(subject)
    );
    return (
        series?.valueSuffix === PERCENT_UNIT && calendarUnit === PERCENT_UNIT
    );
}

/**
 * 발표가 나온 기대 하나의 결과 기록. `candidate`는 그 대상의 가장 최근 스냅샷(발표 직전 분포)이고, `reaction`이 없으면
 * (시세 공백) `indexReaction`은 `null`이다.
 */
export function buildOutcomeRecord(
    candidate: ExpectationSnapshotRow,
    matched: MatchedCalendarEvent,
    reaction: Readonly<Record<string, IndexReactionEntry>> | null
): ExpectationOutcomeRecord {
    const { event, at } = matched;
    const outcomes = candidate.outcomes;
    const hitBucket =
        outcomes === null || !unitsAgree(candidate.subject, event.unit)
            ? null
            : didHitTopBucket(outcomes, event.actual);
    return {
        subject: candidate.subject,
        resolvedAt: at,
        actual: event.actual,
        unit: event.unit,
        hitBucket,
        expected:
            outcomes === null
                ? null
                : {
                      source: candidate.source,
                      asOfDate: candidate.asOfDate,
                      outcomes,
                  },
        indexReaction:
            reaction !== null && Object.keys(reaction).length > 0
                ? reaction
                : null,
    };
}
