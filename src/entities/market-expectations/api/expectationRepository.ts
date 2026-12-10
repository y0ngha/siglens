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
}
