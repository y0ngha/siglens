import 'server-only';
import {
    and,
    asc,
    desc,
    eq,
    gte,
    inArray,
    isNull,
    lte,
    sql,
} from 'drizzle-orm';
import { groupOfSource } from '@/entities/market-expectations/lib/sourceGroup';
import type {
    ExpectationLiquidity,
    ExpectationOutcome,
    ExpectationOutcomeRecord,
    ExpectationScalar,
    ExpectationSnapshotRow,
    ExpectationSourceGroup,
    MarketExpectation,
} from '@/entities/market-expectations/model';
import { MS_PER_DAY } from '@/shared/config/time';
import { DB_TRANSIENT_RETRY } from '@/shared/db/isTransientDbError';
import { expectationOutcomes, expectationSnapshots } from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';
import { withRetry } from '@/shared/lib/withRetry';

export interface ExpectationRepository {
    /**
     * 그날(`asOfDate`, UTC `YYYY-MM-DD`)의 스냅샷을 쓴다. (`asOfDate`, `source`, `subject`)가 이미 있으면 값을 갱신한다 —
     * 크론 재시도와 같은 날의 두 번째 수집이 최신 값을 남긴다. 입력에 같은 키가 여럿이면 마지막 것만 쓴다(DB-9).
     * 쓴 행 수를 돌려준다.
     */
    upsertDailySnapshot(
        asOfDate: string,
        items: readonly MarketExpectation[],
        capturedAt: Date
    ): Promise<number>;
    /** 그날 한 행이라도 쓰인 수집 단위. */
    listGroupsWrittenOn(
        asOfDate: string
    ): Promise<ReadonlySet<ExpectationSourceGroup>>;
    /**
     * 결과 기록이 아직 없는 `macro_print` 대상의 가장 최근 스냅샷(대상마다 하나). `resolvesAt`이 `[from, to]`인 것만 본다.
     */
    listPendingOutcomeCandidates(
        from: Date,
        to: Date
    ): Promise<ExpectationSnapshotRow[]>;
    /** 결과를 기록한다. 이미 있으면 첫 기록을 두고 `false`. */
    recordOutcome(record: ExpectationOutcomeRecord): Promise<boolean>;
    /**
     * 대상마다 `now - 7일`(UTC 날짜)에 가장 가까운 스냅샷 날짜의 행들(출처마다 하나). 한 번의 조회로 읽는다. 그 날짜에서
     * 앞뒤 `WEEK_AGO_TOLERANCE_DAYS`일 안에 행이 없는 대상은 빈 배열이다(키는 요청한 대상마다 있다). 같은 거리의 두
     * 날짜가 있으면 더 이른 날짜를 쓴다.
     */
    weekAgoMany(
        subjects: readonly string[],
        now: Date
    ): Promise<Readonly<Record<string, readonly ExpectationSnapshotRow[]>>>;
    /** 기록된 결과를 정산 시각 최신순으로 `limit`건(같은 시각이면 대상 이름순). `limit`이 0 이하이면 빈 배열. */
    listRecentOutcomes(
        limit: number
    ): Promise<readonly ExpectationOutcomeRecord[]>;
}

/** 1주 전 스냅샷을 찾는 허용 오차(일). 주말·크론 누락으로 정확히 7일 전 행이 없을 수 있다. */
export const WEEK_AGO_TOLERANCE_DAYS = 2;
const WEEK_DAYS = 7;

const isoDate = (date: Date): string => date.toISOString().slice(0, 10);
const dayNumber = (isoDay: string): number =>
    Math.round(new Date(`${isoDay}T00:00:00Z`).getTime() / MS_PER_DAY);

type SnapshotDbRow = typeof expectationSnapshots.$inferSelect;

/** jsonb 컬럼은 우리가 쓴 모양으로만 채워지므로 읽을 때 형을 붙인다. */
function toRow(row: SnapshotDbRow): ExpectationSnapshotRow {
    return {
        asOfDate: row.asOfDate,
        family: row.family as ExpectationSnapshotRow['family'],
        subject: row.subject,
        market: row.market as ExpectationSnapshotRow['market'],
        source: row.source as ExpectationSnapshotRow['source'],
        sourceKind: row.sourceKind as ExpectationSnapshotRow['sourceKind'],
        outcomes: row.outcomes as ExpectationOutcome[] | null,
        scalar: row.scalar as ExpectationScalar | null,
        liquidity: row.liquidity as ExpectationLiquidity,
        quality: row.quality === 'thin' ? 'thin' : 'ok',
        question: row.question,
        resolvesAt: row.resolvesAt,
        sourceRef: row.sourceRef,
        capturedAt: row.capturedAt,
    };
}

function toOutcomeRecord(
    row: typeof expectationOutcomes.$inferSelect
): ExpectationOutcomeRecord {
    return {
        subject: row.subject,
        resolvedAt: row.resolvedAt,
        actual: row.actual,
        unit: row.unit,
        hitBucket: row.hitBucket,
        expected: row.expected as ExpectationOutcomeRecord['expected'],
        indexReaction:
            row.indexReaction as ExpectationOutcomeRecord['indexReaction'],
    };
}

function toValues(
    asOfDate: string,
    item: MarketExpectation,
    capturedAt: Date
): typeof expectationSnapshots.$inferInsert {
    return {
        asOfDate,
        family: item.family,
        subject: item.subject,
        market: item.market,
        source: item.source,
        sourceKind: item.sourceKind,
        outcomes: item.outcomes,
        scalar: item.scalar,
        liquidity: item.liquidity,
        quality: item.quality,
        question: item.question,
        resolvesAt: item.resolvesAt === null ? null : new Date(item.resolvesAt),
        sourceRef: item.sourceRef,
        capturedAt,
    };
}

export class DrizzleExpectationRepository implements ExpectationRepository {
    constructor(private readonly db: SiglensDatabase) {}

    async upsertDailySnapshot(
        asOfDate: string,
        items: readonly MarketExpectation[],
        capturedAt: Date
    ): Promise<number> {
        // 같은 키가 여럿이면 마지막 것이 남는다(`Map`이 같은 키를 덮어쓴다).
        const byKey = new Map(
            items.map(item => [
                `${item.source}\u0000${item.subject}`,
                toValues(asOfDate, item, capturedAt),
            ])
        );
        const values = [...byKey.values()];
        if (values.length === 0) return 0;
        const written = await withRetry(
            () =>
                this.db
                    .insert(expectationSnapshots)
                    .values(values)
                    .onConflictDoUpdate({
                        target: [
                            expectationSnapshots.asOfDate,
                            expectationSnapshots.source,
                            expectationSnapshots.subject,
                        ],
                        set: {
                            family: sql`excluded.family`,
                            market: sql`excluded.market`,
                            sourceKind: sql`excluded.source_kind`,
                            outcomes: sql`excluded.outcomes`,
                            scalar: sql`excluded.scalar`,
                            liquidity: sql`excluded.liquidity`,
                            quality: sql`excluded.quality`,
                            question: sql`excluded.question`,
                            resolvesAt: sql`excluded.resolves_at`,
                            sourceRef: sql`excluded.source_ref`,
                            capturedAt: sql`excluded.captured_at`,
                        },
                    })
                    .returning({ id: expectationSnapshots.id }),
            DB_TRANSIENT_RETRY
        );
        return written.length;
    }

    async listGroupsWrittenOn(
        asOfDate: string
    ): Promise<ReadonlySet<ExpectationSourceGroup>> {
        const rows = await withRetry(
            () =>
                this.db
                    .selectDistinct({ source: expectationSnapshots.source })
                    .from(expectationSnapshots)
                    .where(eq(expectationSnapshots.asOfDate, asOfDate)),
            DB_TRANSIENT_RETRY
        );
        return new Set(
            rows.map(row =>
                groupOfSource(row.source as ExpectationSnapshotRow['source'])
            )
        );
    }

    async listPendingOutcomeCandidates(
        from: Date,
        to: Date
    ): Promise<ExpectationSnapshotRow[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select({ snapshot: expectationSnapshots })
                    .from(expectationSnapshots)
                    .leftJoin(
                        expectationOutcomes,
                        eq(
                            expectationOutcomes.subject,
                            expectationSnapshots.subject
                        )
                    )
                    .where(
                        and(
                            eq(expectationSnapshots.family, 'macro_print'),
                            gte(expectationSnapshots.resolvesAt, from),
                            lte(expectationSnapshots.resolvesAt, to),
                            isNull(expectationOutcomes.subject)
                        )
                    )
                    .orderBy(
                        desc(expectationSnapshots.asOfDate),
                        asc(expectationSnapshots.source)
                    ),
            DB_TRANSIENT_RETRY
        );
        // 날짜 내림차순이라 대상마다 처음 만나는 행이 가장 최근 스냅샷이다. `Map`은 같은 키를 덮어쓰므로 뒤집어 넣어 가장 앞
        // (최근) 행이 남게 하고, 결과 순서는 원래 조회 순서(처음 만난 순)로 되돌린다.
        const latestBySubject = new Map(
            rows
                .toReversed()
                .map(({ snapshot }) => [snapshot.subject, snapshot])
        );
        const subjectsInOrder = new Set(
            rows.map(({ snapshot }) => snapshot.subject)
        );
        return [...subjectsInOrder].flatMap(subject => {
            const snapshot = latestBySubject.get(subject);
            return snapshot === undefined ? [] : [toRow(snapshot)];
        });
    }

    async recordOutcome(record: ExpectationOutcomeRecord): Promise<boolean> {
        const written = await withRetry(
            () =>
                this.db
                    .insert(expectationOutcomes)
                    .values({
                        subject: record.subject,
                        resolvedAt: record.resolvedAt,
                        actual: record.actual,
                        unit: record.unit,
                        hitBucket: record.hitBucket,
                        expected: record.expected,
                        indexReaction: record.indexReaction,
                    })
                    .onConflictDoNothing({
                        target: expectationOutcomes.subject,
                    })
                    .returning({ subject: expectationOutcomes.subject }),
            DB_TRANSIENT_RETRY
        );
        return written.length > 0;
    }

    async weekAgoMany(
        subjects: readonly string[],
        now: Date
    ): Promise<Readonly<Record<string, readonly ExpectationSnapshotRow[]>>> {
        const uniqueSubjects = [...new Set(subjects)];
        if (uniqueSubjects.length === 0) return {};
        const target = isoDate(
            new Date(now.getTime() - WEEK_DAYS * MS_PER_DAY)
        );
        const targetDay = dayNumber(target);
        const targetMs = new Date(`${target}T00:00:00Z`).getTime();
        const toleranceMs = WEEK_AGO_TOLERANCE_DAYS * MS_PER_DAY;
        const rows = await withRetry(
            () =>
                this.db
                    .select()
                    .from(expectationSnapshots)
                    .where(
                        and(
                            inArray(
                                expectationSnapshots.subject,
                                uniqueSubjects
                            ),
                            gte(
                                expectationSnapshots.asOfDate,
                                isoDate(new Date(targetMs - toleranceMs))
                            ),
                            lte(
                                expectationSnapshots.asOfDate,
                                isoDate(new Date(targetMs + toleranceMs))
                            )
                        )
                    )
                    .orderBy(
                        asc(expectationSnapshots.asOfDate),
                        asc(expectationSnapshots.source)
                    ),
            DB_TRANSIENT_RETRY
        );
        // 대상마다 기준 날짜에 가장 가까운 날짜를 고른다. 날짜 오름차순이라 같은 거리면 앞선(이른) 날짜가 먼저 만나 남는다.
        const closestDateBySubject = new Map<string, string>();
        for (const row of rows) {
            const best = closestDateBySubject.get(row.subject);
            if (
                best === undefined ||
                Math.abs(dayNumber(row.asOfDate) - targetDay) <
                    Math.abs(dayNumber(best) - targetDay)
            ) {
                closestDateBySubject.set(row.subject, row.asOfDate);
            }
        }
        return Object.fromEntries(
            uniqueSubjects.map(subject => [
                subject,
                rows
                    .filter(
                        row =>
                            row.subject === subject &&
                            row.asOfDate === closestDateBySubject.get(subject)
                    )
                    .map(toRow),
            ])
        );
    }

    async listRecentOutcomes(
        limit: number
    ): Promise<readonly ExpectationOutcomeRecord[]> {
        const count = Math.max(0, Math.floor(limit));
        if (count === 0) return [];
        const rows = await withRetry(
            () =>
                this.db
                    .select()
                    .from(expectationOutcomes)
                    .orderBy(
                        desc(expectationOutcomes.resolvedAt),
                        asc(expectationOutcomes.subject)
                    )
                    .limit(count),
            DB_TRANSIENT_RETRY
        );
        return rows.map(toOutcomeRecord);
    }
}
