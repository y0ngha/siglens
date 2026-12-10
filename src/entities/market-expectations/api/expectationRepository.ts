import 'server-only';
import { and, asc, desc, eq, gte, isNull, lte, sql } from 'drizzle-orm';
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

/** 1주 전 값을 찾는 폭: 7~10일 전 중 가장 최근 날짜(주말·수집 공백으로 정확히 7일 전이 비어도 이어 가려는 여유). */
const WEEK_AGO_MIN_DAYS = 7;
const WEEK_AGO_MAX_DAYS = 10;
const ISO_DATE_LENGTH = 10;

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
    /** 한 대상의 최근 `days`일(오늘 포함) 스냅샷, 날짜 오름차순. 한 날짜에 출처가 여럿이면 모두 돌려준다. */
    readSeries(
        subject: string,
        days: number,
        now: Date
    ): Promise<ExpectationSnapshotRow[]>;
    /** 약 1주 전(7~10일 전 중 가장 최근 날짜)의 스냅샷. 없으면 빈 배열. */
    weekAgo(subject: string, now: Date): Promise<ExpectationSnapshotRow[]>;
    /**
     * 결과 기록이 아직 없는 `macro_print` 대상의 가장 최근 스냅샷(대상마다 하나). `resolvesAt`이 `[from, to]`인 것만 본다.
     */
    listPendingOutcomeCandidates(
        from: Date,
        to: Date
    ): Promise<ExpectationSnapshotRow[]>;
    /** 결과를 기록한다. 이미 있으면 첫 기록을 두고 `false`. */
    recordOutcome(record: ExpectationOutcomeRecord): Promise<boolean>;
    /** 기록된 결과. 없으면 `null`. */
    readOutcome(subject: string): Promise<ExpectationOutcomeRecord | null>;
}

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

const utcDateOffset = (now: Date, days: number): string =>
    new Date(now.getTime() - days * MS_PER_DAY)
        .toISOString()
        .slice(0, ISO_DATE_LENGTH);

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

    async readSeries(
        subject: string,
        days: number,
        now: Date
    ): Promise<ExpectationSnapshotRow[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select()
                    .from(expectationSnapshots)
                    .where(
                        and(
                            eq(expectationSnapshots.subject, subject),
                            gte(
                                expectationSnapshots.asOfDate,
                                utcDateOffset(now, days - 1)
                            )
                        )
                    )
                    .orderBy(
                        asc(expectationSnapshots.asOfDate),
                        asc(expectationSnapshots.source)
                    ),
            DB_TRANSIENT_RETRY
        );
        return rows.map(toRow);
    }

    async weekAgo(
        subject: string,
        now: Date
    ): Promise<ExpectationSnapshotRow[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select()
                    .from(expectationSnapshots)
                    .where(
                        and(
                            eq(expectationSnapshots.subject, subject),
                            gte(
                                expectationSnapshots.asOfDate,
                                utcDateOffset(now, WEEK_AGO_MAX_DAYS)
                            ),
                            lte(
                                expectationSnapshots.asOfDate,
                                utcDateOffset(now, WEEK_AGO_MIN_DAYS)
                            )
                        )
                    )
                    .orderBy(
                        desc(expectationSnapshots.asOfDate),
                        asc(expectationSnapshots.source)
                    ),
            DB_TRANSIENT_RETRY
        );
        const [latest] = rows;
        if (latest === undefined) return [];
        return rows.filter(row => row.asOfDate === latest.asOfDate).map(toRow);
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
        // 날짜 내림차순이라 대상마다 처음 만나는 행이 가장 최근 스냅샷이다.
        const latestBySubject = new Map<string, SnapshotDbRow>();
        for (const { snapshot } of rows) {
            if (!latestBySubject.has(snapshot.subject)) {
                latestBySubject.set(snapshot.subject, snapshot);
            }
        }
        return [...latestBySubject.values()].map(toRow);
    }

    async readOutcome(
        subject: string
    ): Promise<ExpectationOutcomeRecord | null> {
        const [row] = await withRetry(
            () =>
                this.db
                    .select()
                    .from(expectationOutcomes)
                    .where(eq(expectationOutcomes.subject, subject))
                    .limit(1),
            DB_TRANSIENT_RETRY
        );
        if (row === undefined) return null;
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
}
