import { summarizeExpectationTrack } from '@y0ngha/siglens-core';
import type {
    OutcomeRecordInput,
    TrackRecordModel,
} from '@/entities/market-expectations/lib/displayModel';

/** 발표 뒤 크게 움직였는지 보는 지표. 암호화폐·원자재는 늘 크게 움직여 기준에 넣지 않는다. */
const REACTION_INSTRUMENTS = ['^GSPC', '^IXIC', '^TNX', '2YY=F'] as const;
/** 큰 반응의 기준: 지수는 1%, 금리는 10bp 이상 움직임. */
const BIG_REACTION_PCT = 1;
const BIG_REACTION_BP = 10;

/**
 * 발표 뒤 60분 반응이 컸는가. 반응을 재지 못했으면 `null`(센 적 없는 것과 작았던 것은 다르다).
 */
export function isBigReaction(
    reaction: OutcomeRecordInput['indexReaction']
): boolean | null {
    if (reaction === null) return null;
    const measured = REACTION_INSTRUMENTS.flatMap(name => {
        const entry = reaction[name];
        return entry === undefined ? [] : [entry];
    });
    if (measured.length === 0) return null;
    return measured.some(
        entry =>
            Math.abs(entry.change) >=
            (entry.unit === 'bp' ? BIG_REACTION_BP : BIG_REACTION_PCT)
    );
}

/** 결과 기록을 세어 "N번 중 M번 구간 안"으로 읽을 수 있게 한다. 잰 기록이 없으면 `null`이라 접힌 칸도 그리지 않는다. */
export function buildTrackRecord(
    records: readonly OutcomeRecordInput[]
): TrackRecordModel | null {
    const summary = summarizeExpectationTrack(
        records.map(record => ({
            hitBucket: record.hitBucket,
            bigReaction: isBigReaction(record.indexReaction),
        }))
    );
    return summary.total === 0 ? null : summary;
}
