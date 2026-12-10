import 'server-only';
import {
    and,
    desc,
    eq,
    gte,
    inArray,
    like,
    lt,
    sql,
    type SQL,
} from 'drizzle-orm';
import { MS_PER_HOUR } from '@/shared/config/time';
import { DB_TRANSIENT_RETRY } from '@/shared/db/isTransientDbError';
import { escapeLikePattern } from '@/shared/db/likePattern';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import {
    marketIssueArticles,
    marketIssueEvents,
    marketIssues,
} from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';
import { withRetry } from '@/shared/lib/withRetry';
import { toIssueRecord, toIssueRecords } from '../lib/mapIssueRow';
import { MarketIssueRowError } from '../lib/parseIssueJson';
import {
    MARKET_ISSUE_ACTIVE_LIMIT,
    MARKET_ISSUE_QUIET_HOURS,
    type MarketIssueReactionEntry,
    type MarketIssueRecord,
    type MarketIssueStage,
    type MarketIssueUpsertInput,
} from '../model';

export interface MarketIssueRepository {
    /**
     * `slug`가 같은 이슈가 있으면 갱신한다(크론 재시도·같은 사건의 새 기사에 한 행).
     *
     * 병합 열: `first_seen`은 더 이른 쪽, `last_seen`·`article_count`·`outlet_count`는 더 큰 쪽(역행하지 않는다),
     * `summary_ko`·`event_key`는 새 값이 null이면 기존 값을 두고, `scheduled`는 한 번 true면 유지한다.
     *
     * 상태 열(`status`·`stage`·`reaction`·`verification`·`indexable`·`market`·`topic`·`title_ko`)은 **하나의 규칙**을
     * 따른다. 아래 중 하나라도 참이면 저장된 값을 두고, 아니면 들어온 값으로 바꾼다.
     *   1. 저장된 행이 `published`이고 들어온 값이 `candidate`다(늦은 후보 판정이 발행된 이슈를 내리지 않는다).
     *   2. 들어온 `last_seen`이 저장된 `last_seen`보다 이전이다(늦게 도착한 재시도가 되돌리지 않는다).
     *   3. 저장된 행이 `retired`이고 들어온 `last_seen`이 저장된 값 이하다(지난 재시도가 내린 이슈를 되살리지 않는다).
     * 되살아나는 경우(`retired`에 더 최근 `last_seen`)는 위가 모두 거짓이라 들어온 값을 그대로 쓴다.
     *
     * 호출자 책임: 되살리는 호출(내려간 이슈에 새 기사가 붙은 경우)은 core `evaluateMarketIssue` 게이트를 **다시
     * 돌려** 통과한 `status`·`verification`·`indexable`을 넘겨야 한다. 한 번 끝난 이슈는 저장소가 판정을 재사용하지
     * 않는다.
     */
    upsertIssue(input: MarketIssueUpsertInput): Promise<MarketIssueRecord>;
    /** 이슈에 기사를 잇는다. 이미 이어진 기사는 건너뛰고(멱등), 새로 이은 수를 돌려준다. 없는 기사 id는 FK로 던진다. */
    attachArticles(
        issueId: string,
        newsIds: readonly string[]
    ): Promise<number>;
    /** 국면 변경을 남긴다. 같은 (이슈, 국면, 시각)이면 건너뛰고 `false`다(멱등). */
    recordStageEvent(
        issueId: string,
        stage: MarketIssueStage,
        at: Date,
        reaction: MarketIssueReactionEntry[] | null
    ): Promise<boolean>;
    /** 같은 시장의 열린 이슈(`candidate`·`published`, 마지막 기사가 48시간 안). 최근 순. 묶기 후보다. 깨진 행은 건너뛰고 로그를 남긴다. */
    findOpen(market: string, now?: Date): Promise<MarketIssueRecord[]>;
    /** 단건 읽기: 행이 깨졌으면 `MarketIssueRowError`를 던진다(목록과 달리 건너뛰지 않는다). */
    findBySlug(slug: string): Promise<MarketIssueRecord | null>;
    /** 화면에 올릴 활성 이슈: `published`이고 마지막 기사가 48시간 안, 최근 순, 기본 3건. 깨진 행은 건너뛰고 로그를 남긴다. */
    listActive(limit?: number, now?: Date): Promise<MarketIssueRecord[]>;
    /** 마지막 기사가 `quietHours`보다 오래된 `candidate`·`published`를 `retired`로 내린다. 내린 수를 돌려준다. */
    retireQuiet(now: Date, quietHours?: number): Promise<number>;
    /** `prefix`로 시작하는 슬러그 전부. 슬러그 충돌을 `uniqueIssueSlug`로 풀 때 쓴다. */
    listSlugsWithPrefix(prefix: string): Promise<string[]>;
}

const OPEN_STATUSES = ['candidate', 'published'] as const;

/**
 * 저장된 값을 두어야 하는 단일 조건. 상태 열 전부가 이것 하나를 따른다(`upsertIssue` JSDoc 참고):
 * (저장 published AND 들어온 candidate) OR (들어온 last_seen < 저장 last_seen) OR
 * (저장 retired AND 들어온 last_seen <= 저장 last_seen).
 */
const KEEPS_STORED = sql`((${marketIssues.status} = 'published' and excluded.status = 'candidate') or excluded.last_seen < ${marketIssues.lastSeen} or (${marketIssues.status} = 'retired' and excluded.last_seen <= ${marketIssues.lastSeen}))`;

/** 저장된 값을 두어야 하면 두고, 아니면 새 값을 쓴다. */
function keepStoredOr(column: SQL, excluded: SQL): SQL {
    return sql`case when ${KEEPS_STORED} then ${column} else ${excluded} end`;
}

function logSkippedRow(error: MarketIssueRowError): void {
    console.error(
        '[market-issue] skipped corrupt row',
        redactDbErrorForLog(error)
    );
}

function cutoff(now: Date, hours: number): Date {
    return new Date(now.getTime() - hours * MS_PER_HOUR);
}

export class DrizzleMarketIssueRepository implements MarketIssueRepository {
    constructor(private readonly db: SiglensDatabase) {}

    async upsertIssue(
        input: MarketIssueUpsertInput
    ): Promise<MarketIssueRecord> {
        const [row] = await withRetry(
            () =>
                this.db
                    .insert(marketIssues)
                    .values({
                        slug: input.slug,
                        market: input.market,
                        topic: input.topic,
                        eventKey: input.eventKey,
                        titleKo: input.titleKo,
                        summaryKo: input.summaryKo,
                        stage: input.stage,
                        status: input.status,
                        scheduled: input.scheduled,
                        firstSeen: input.firstSeen,
                        lastSeen: input.lastSeen,
                        articleCount: input.articleCount,
                        outletCount: input.outletCount,
                        reaction: input.reaction,
                        verification: input.verification,
                        indexable: input.indexable,
                    })
                    .onConflictDoUpdate({
                        target: marketIssues.slug,
                        set: {
                            market: keepStoredOr(
                                sql`${marketIssues.market}`,
                                sql`excluded.market`
                            ),
                            topic: keepStoredOr(
                                sql`${marketIssues.topic}`,
                                sql`excluded.topic`
                            ),
                            eventKey: sql`coalesce(excluded.event_key, ${marketIssues.eventKey})`,
                            titleKo: keepStoredOr(
                                sql`${marketIssues.titleKo}`,
                                sql`excluded.title_ko`
                            ),
                            summaryKo: sql`coalesce(excluded.summary_ko, ${marketIssues.summaryKo})`,
                            stage: keepStoredOr(
                                sql`${marketIssues.stage}`,
                                sql`excluded.stage`
                            ),
                            status: keepStoredOr(
                                sql`${marketIssues.status}`,
                                sql`excluded.status`
                            ),
                            scheduled: sql`${marketIssues.scheduled} or excluded.scheduled`,
                            firstSeen: sql`least(${marketIssues.firstSeen}, excluded.first_seen)`,
                            lastSeen: sql`greatest(${marketIssues.lastSeen}, excluded.last_seen)`,
                            articleCount: sql`greatest(${marketIssues.articleCount}, excluded.article_count)`,
                            outletCount: sql`greatest(${marketIssues.outletCount}, excluded.outlet_count)`,
                            reaction: keepStoredOr(
                                sql`${marketIssues.reaction}`,
                                sql`excluded.reaction`
                            ),
                            verification: keepStoredOr(
                                sql`${marketIssues.verification}`,
                                sql`excluded.verification`
                            ),
                            indexable: keepStoredOr(
                                sql`${marketIssues.indexable}`,
                                sql`excluded.indexable`
                            ),
                            updatedAt: sql`now()`,
                        },
                    })
                    .returning(),
            DB_TRANSIENT_RETRY
        );
        if (row === undefined) {
            throw new Error(
                `[market-issue] upsert returned no row: slug=${input.slug}`
            );
        }
        return toIssueRecord(row);
    }

    async attachArticles(
        issueId: string,
        newsIds: readonly string[]
    ): Promise<number> {
        const ids = [...new Set(newsIds)];
        if (ids.length === 0) return 0;
        const written = await withRetry(
            () =>
                this.db
                    .insert(marketIssueArticles)
                    .values(ids.map(newsId => ({ issueId, newsId })))
                    .onConflictDoNothing({
                        target: [
                            marketIssueArticles.issueId,
                            marketIssueArticles.newsId,
                        ],
                    })
                    .returning({ newsId: marketIssueArticles.newsId }),
            DB_TRANSIENT_RETRY
        );
        return written.length;
    }

    async recordStageEvent(
        issueId: string,
        stage: MarketIssueStage,
        at: Date,
        reaction: MarketIssueReactionEntry[] | null
    ): Promise<boolean> {
        const written = await withRetry(
            () =>
                this.db
                    .insert(marketIssueEvents)
                    .values({ issueId, stage, at, reaction })
                    .onConflictDoNothing({
                        target: [
                            marketIssueEvents.issueId,
                            marketIssueEvents.stage,
                            marketIssueEvents.at,
                        ],
                    })
                    .returning({ id: marketIssueEvents.id }),
            DB_TRANSIENT_RETRY
        );
        return written.length > 0;
    }

    async findOpen(
        market: string,
        now: Date = new Date()
    ): Promise<MarketIssueRecord[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select()
                    .from(marketIssues)
                    .where(
                        and(
                            eq(marketIssues.market, market),
                            inArray(marketIssues.status, [...OPEN_STATUSES]),
                            gte(
                                marketIssues.lastSeen,
                                cutoff(now, MARKET_ISSUE_QUIET_HOURS)
                            )
                        )
                    )
                    .orderBy(desc(marketIssues.lastSeen)),
            DB_TRANSIENT_RETRY
        );
        return toIssueRecords(rows, logSkippedRow);
    }

    async findBySlug(slug: string): Promise<MarketIssueRecord | null> {
        const [row] = await withRetry(
            () =>
                this.db
                    .select()
                    .from(marketIssues)
                    .where(eq(marketIssues.slug, slug))
                    .limit(1),
            DB_TRANSIENT_RETRY
        );
        return row === undefined ? null : toIssueRecord(row);
    }

    async listActive(
        limit: number = MARKET_ISSUE_ACTIVE_LIMIT,
        now: Date = new Date()
    ): Promise<MarketIssueRecord[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select()
                    .from(marketIssues)
                    .where(
                        and(
                            eq(marketIssues.status, 'published'),
                            gte(
                                marketIssues.lastSeen,
                                cutoff(now, MARKET_ISSUE_QUIET_HOURS)
                            )
                        )
                    )
                    .orderBy(desc(marketIssues.lastSeen))
                    .limit(limit),
            DB_TRANSIENT_RETRY
        );
        return toIssueRecords(rows, logSkippedRow);
    }

    async retireQuiet(
        now: Date,
        quietHours: number = MARKET_ISSUE_QUIET_HOURS
    ): Promise<number> {
        const retired = await withRetry(
            () =>
                this.db
                    .update(marketIssues)
                    .set({ status: 'retired', updatedAt: now })
                    .where(
                        and(
                            inArray(marketIssues.status, [...OPEN_STATUSES]),
                            lt(marketIssues.lastSeen, cutoff(now, quietHours))
                        )
                    )
                    .returning({ id: marketIssues.id }),
            DB_TRANSIENT_RETRY
        );
        return retired.length;
    }

    async listSlugsWithPrefix(prefix: string): Promise<string[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select({ slug: marketIssues.slug })
                    .from(marketIssues)
                    .where(
                        like(marketIssues.slug, `${escapeLikePattern(prefix)}%`)
                    ),
            DB_TRANSIENT_RETRY
        );
        return rows.map(row => row.slug);
    }
}
