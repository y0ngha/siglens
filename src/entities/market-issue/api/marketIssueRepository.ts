import 'server-only';
import {
    and,
    asc,
    desc,
    eq,
    gte,
    inArray,
    isNotNull,
    like,
    lt,
    lte,
    ne,
    sql,
    type SQL,
} from 'drizzle-orm';
import type { MarketIssueMarket } from '@/shared/config/marketIssues';
import { HOURS_PER_DAY, MS_PER_HOUR } from '@/shared/config/time';
import { DB_TRANSIENT_RETRY } from '@/shared/db/isTransientDbError';
import { escapeLikePattern } from '@/shared/db/likePattern';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import {
    marketIssueArticles,
    marketIssueEvents,
    marketIssues,
    marketNews,
} from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';
import { withRetry } from '@/shared/lib/withRetry';
import {
    ISSUE_EXPLAINER_MAX_ATTEMPTS,
    ISSUE_EXPLAINER_RETRY_GAP_MS,
} from '../lib/issueExplainer';
import { toIssueRecord, toIssueRecords } from '../lib/mapIssueRow';
import { outletOfArticle } from '../lib/normalizeOutlet';
import { MarketIssueRowError } from '../lib/parseIssueJson';
import {
    MARKET_ISSUE_ACTIVE_LIMIT,
    MARKET_ISSUE_QUIET_HOURS,
    type IssueClusterArticle,
    type IssueTimelineArticle,
    type MarketIssueBriefSave,
    type MarketIssueClusterSaveInput,
    type MarketIssueClusterSaveResult,
    type MarketIssueExplainer,
    type MarketIssueExplainerAttempt,
    type MarketIssueReactionEntry,
    type MarketIssueRecord,
    type MarketIssueStage,
    type MarketIssueTopic,
    type MarketIssueUpsertInput,
    type MarketIssueVerification,
} from '../model';

/** 이슈에 이어진 기사 한 건: 어느 이슈인지와 묶기가 읽는 기사 열. */
export interface IssueArticleLink {
    issueId: string;
    article: IssueClusterArticle;
}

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
    /**
     * 묶음 하나의 판정 결과를 **한 트랜잭션**으로 저장한다: 이슈 upsert + 기사 잇기 + 국면 변경 기록. 셋 중 하나가
     * 던지면 전부 되돌아간다 — 이슈 행만 남고 기사 연결·국면 기록이 빠진 채로 다음 tick이 `stageChanged`를 다시
     * 계산하지 못하는 반쯤 쓴 상태를 막는다. 트랜잭션 전체를 일시 오류 재시도로 감싼다(안쪽 쿼리는 재시도하지 않는다).
     * 각 부분의 규칙은 `upsertIssue`·`attachArticles`·`recordStageEvent`와 같다.
     */
    saveClusterDecision(
        input: MarketIssueClusterSaveInput
    ): Promise<MarketIssueClusterSaveResult>;
    /** 같은 시장의 열린 이슈(`candidate`·`published`, 마지막 기사가 48시간 안). 최근 순. 묶기 후보다. 깨진 행은 건너뛰고 로그를 남긴다. */
    findOpen(
        market: MarketIssueMarket,
        now?: Date
    ): Promise<MarketIssueRecord[]>;
    /** 단건 읽기: 행이 깨졌으면 `MarketIssueRowError`를 던진다(목록과 달리 건너뛰지 않는다). */
    findBySlug(slug: string): Promise<MarketIssueRecord | null>;
    /**
     * 활성 이슈: `published`이고 마지막 기사가 48시간 안, 최근 순, 기본 3건. 깨진 행은 건너뛰고 로그를 남긴다.
     *
     * 주의: `published`는 **판정**을 통과했다는 뜻일 뿐이다. 요약은 브리프 단계가 나중에 채우므로 이 목록에는
     * `summaryKo`가 `null`이고 `verification.briefVerified`가 `false`인 이슈가 들어 있다. 독자에게 보이는 읽기(화면·
     * sitemap·메타)는 `briefVerified`가 참인 이슈만(또는 `summaryKo`가 `null`이 아닌 이슈만) 올려야 한다.
     */
    listActive(
        market: MarketIssueMarket,
        limit?: number,
        now?: Date
    ): Promise<MarketIssueRecord[]>;
    /**
     * 독자에게 보일 활성 이슈: `listActive`와 같되 **브리프가 검증됐고 요약이 있는 것만** 거른 뒤 `limit`을 자른다(거름이
     * 자름보다 앞이라 미검증 이슈가 자리를 차지해 검증된 이슈가 밀려나지 않는다). 화면 띠·llms.txt가 읽는다.
     */
    listActivePublic(
        market: MarketIssueMarket,
        limit?: number,
        now?: Date
    ): Promise<MarketIssueRecord[]>;
    /**
     * 브리프가 아직 검증되지 않은 발행 이슈(마지막 기사가 48시간 안), 첫 보도가 빠른 순. 브리프 단계가 읽는다. 시도 간격·
     * 횟수 판정은 호출부(`isBriefDue`)가 한다.
     */
    listNeedingBrief(
        market: MarketIssueMarket,
        limit: number,
        now?: Date
    ): Promise<MarketIssueRecord[]>;
    /**
     * 해설을 쓸 수 있는 이슈: 발행됐고 브리프가 검증됐고 주제가 `topics`이며 해설이 아직 없는 것, 마지막 기사가 `sinceDays`일
     * 안, 최근 순. 시도 횟수가 상한 전이고 마지막 시도 뒤 재시도 간격이 지난 것만 읽는다(`isExplainerDue`와 같은 판정을
     * SQL에서 해 `limit`이 대상이 아닌 최근 이슈로 차지 않게 한다). 공식 문서 주소가 있는지는 호출부가 가른다.
     */
    listNeedingExplainer(
        market: MarketIssueMarket,
        topics: readonly MarketIssueTopic[],
        limit: number,
        now?: Date,
        sinceDays?: number
    ): Promise<MarketIssueRecord[]>;
    /**
     * 해설 결과를 `verification`에 **합쳐** 쓴다(`||`): 해설 단계가 브리프·SEO 기록을 덮지 않고, 판정 tick이 같은 JSON을
     * 다시 쓸 때 잃지 않도록 호출부가 이어 받는 키(`explainer`·`explainerAttempt`)만 건드린다. 쓴 행이 있으면 `true`.
     */
    saveExplainerResult(
        issueId: string,
        patch: {
            explainer?: MarketIssueExplainer;
            explainerAttempt: MarketIssueExplainerAttempt;
        }
    ): Promise<boolean>;
    /** 이슈에 이어진 기사(발행 시각 순). 브리프 입력과 페이지의 시간순 목록이 읽는다. */
    listIssueArticles(issueId: string): Promise<IssueTimelineArticle[]>;
    /**
     * 검증된 브리프를 저장한다: 제목, 요약, 검증 기록, 색인 대상 여부. 이미 검증된 이슈는 덮지 않는다(재실행·경합에서
     * 한 번만 쓴다). 쓴 행이 있으면 `true`.
     */
    saveBrief(issueId: string, save: MarketIssueBriefSave): Promise<boolean>;
    /** 거절·공급자 오류의 시도 기록만 저장한다(제목·요약은 그대로). 이미 검증된 이슈는 덮지 않는다. */
    saveBriefAttempt(
        issueId: string,
        verification: MarketIssueVerification
    ): Promise<boolean>;
    /**
     * 공개된 이슈(발행됐거나 발행 뒤 내려갔고 브리프가 검증됨) 중 마지막 기사가 `since` 이후인 것, 최근 순. 사이트맵이
     * 읽는다. 색인 조건(매체·기사 수)은 호출부가 `isIssueIndexable`로 가른다.
     */
    listPublicSince(
        market: MarketIssueMarket,
        since: Date,
        limit: number
    ): Promise<MarketIssueRecord[]>;
    /**
     * 공개된 이슈(`listPublicSince`와 같은 조건) 중 **처음 보도된 시각**(`first_seen`)이 `[start, end)`인 것, 최근 순. 월별 보관함이
     * 한 달씩 읽는다 — 전체 목록의 상한에 걸려 옛 달이 잘리지 않게 달마다 범위를 직접 묻는다.
     */
    listPublicFirstSeenBetween(
        market: MarketIssueMarket,
        start: Date,
        end: Date,
        limit: number
    ): Promise<MarketIssueRecord[]>;
    /**
     * `since` 이후에 만들어진 이슈 중 공개된 것(발행됐거나 발행 뒤 내려갔고 브리프가 검증됨)과, 그 기간에 내려간(`retired`
     * 로 바뀐) 이슈의 수. 주간 운영 메일이 읽는다.
     */
    listWeeklyActivity(
        market: MarketIssueMarket,
        since: Date
    ): Promise<{
        published: MarketIssueRecord[];
        retiredCount: number;
    }>;
    /**
     * 지금 공개 상태인 이슈의 슬러그 전부(발행됐거나 발행 뒤 내려갔고 브리프가 검증됨), 최근 순 최대 `limit`건. 이미 나간
     * 글이 가리키는 이슈 링크가 아직 열리는지 가르는 데 쓴다. 기간 제한이 없어서 오래된 글의 링크도 판정할 수 있다.
     */
    listPublicSlugs(
        market: MarketIssueMarket,
        limit: number
    ): Promise<string[]>;
    /** 마지막 기사가 `quietHours`보다 오래된 `candidate`·`published`를 `retired`로 내린다. 내린 수를 돌려준다. */
    retireQuiet(
        market: MarketIssueMarket,
        now: Date,
        quietHours?: number
    ): Promise<number>;
    /**
     * 이슈들에 이어진 기사(창 밖의 옛 기사까지 전부, 발행 시각 순). 묶기가 열린 이슈의 사건 키 목록·다수 주제를 만드는 데 쓴다.
     * 이슈 id 배열이 비면 DB를 부르지 않고 빈 배열이다.
     */
    listArticlesOfIssues(
        issueIds: readonly string[]
    ): Promise<IssueArticleLink[]>;
    /**
     * 새 이슈 후보 기사: `sentinel` 버킷에서 `[since, until]`에 발행됐고, 카드 분석이 `market` 범위·`other` 아닌 주제로
     * 분류한 기사. 발행 시각 순, 최대 `limit`건. 분류가 안 된 행·한국어 제목이 없는 행은 읽지 않는다.
     */
    listWindowArticles(
        sentinel: string,
        since: Date,
        until: Date,
        limit: number
    ): Promise<IssueClusterArticle[]>;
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

/** 브리프가 검증됐고 요약이 있는 행. `verification.briefVerified`가 JSON `true`일 때만 참이다(키 없음·`false`는 거짓). */
const BRIEF_VERIFIED = sql`(${marketIssues.verification} ->> 'briefVerified') = 'true' and ${marketIssues.summaryKo} is not null`;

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

/** 최상위 DB와 트랜잭션 핸들이 같이 만족하는 최소 모양: 아래 쓰기 함수는 둘 다에서 돈다. */
type IssueWriter = Pick<SiglensDatabase, 'insert'>;

async function insertIssue(
    db: IssueWriter,
    input: MarketIssueUpsertInput
): Promise<MarketIssueRecord> {
    const [row] = await db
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
        .returning();
    if (row === undefined) {
        throw new Error(
            `[market-issue] upsert returned no row: slug=${input.slug}`
        );
    }
    return toIssueRecord(row);
}

async function insertArticleLinks(
    db: IssueWriter,
    issueId: string,
    newsIds: readonly string[]
): Promise<number> {
    const ids = [...new Set(newsIds)];
    if (ids.length === 0) return 0;
    const written = await db
        .insert(marketIssueArticles)
        .values(ids.map(newsId => ({ issueId, newsId })))
        .onConflictDoNothing({
            target: [marketIssueArticles.issueId, marketIssueArticles.newsId],
        })
        .returning({ newsId: marketIssueArticles.newsId });
    return written.length;
}

async function insertStageEvent(
    db: IssueWriter,
    issueId: string,
    stage: MarketIssueStage,
    at: Date,
    reaction: MarketIssueReactionEntry[] | null
): Promise<boolean> {
    const written = await db
        .insert(marketIssueEvents)
        .values({ issueId, stage, at, reaction })
        .onConflictDoNothing({
            target: [
                marketIssueEvents.issueId,
                marketIssueEvents.stage,
                marketIssueEvents.at,
            ],
        })
        .returning({ id: marketIssueEvents.id });
    return written.length > 0;
}

export class DrizzleMarketIssueRepository implements MarketIssueRepository {
    constructor(private readonly db: SiglensDatabase) {}

    upsertIssue(input: MarketIssueUpsertInput): Promise<MarketIssueRecord> {
        return withRetry(() => insertIssue(this.db, input), DB_TRANSIENT_RETRY);
    }

    attachArticles(
        issueId: string,
        newsIds: readonly string[]
    ): Promise<number> {
        return withRetry(
            () => insertArticleLinks(this.db, issueId, newsIds),
            DB_TRANSIENT_RETRY
        );
    }

    recordStageEvent(
        issueId: string,
        stage: MarketIssueStage,
        at: Date,
        reaction: MarketIssueReactionEntry[] | null
    ): Promise<boolean> {
        return withRetry(
            () => insertStageEvent(this.db, issueId, stage, at, reaction),
            DB_TRANSIENT_RETRY
        );
    }

    saveClusterDecision(
        input: MarketIssueClusterSaveInput
    ): Promise<MarketIssueClusterSaveResult> {
        return withRetry(
            () =>
                this.db.transaction(async tx => {
                    const record = await insertIssue(tx, input.issue);
                    await insertArticleLinks(tx, record.id, input.newsIds);
                    const { stageEvent } = input;
                    const stageEventWritten =
                        stageEvent === null
                            ? false
                            : await insertStageEvent(
                                  tx,
                                  record.id,
                                  stageEvent.stage,
                                  stageEvent.at,
                                  stageEvent.reaction
                              );
                    return { record, stageEventWritten };
                }),
            DB_TRANSIENT_RETRY
        );
    }

    async findOpen(
        market: MarketIssueMarket,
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
        market: MarketIssueMarket,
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
                            eq(marketIssues.market, market),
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

    async listActivePublic(
        market: MarketIssueMarket,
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
                            eq(marketIssues.market, market),
                            eq(marketIssues.status, 'published'),
                            gte(
                                marketIssues.lastSeen,
                                cutoff(now, MARKET_ISSUE_QUIET_HOURS)
                            ),
                            BRIEF_VERIFIED
                        )
                    )
                    .orderBy(desc(marketIssues.lastSeen))
                    .limit(limit),
            DB_TRANSIENT_RETRY
        );
        return toIssueRecords(rows, logSkippedRow);
    }

    async listNeedingBrief(
        market: MarketIssueMarket,
        limit: number,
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
                            eq(marketIssues.status, 'published'),
                            gte(
                                marketIssues.lastSeen,
                                cutoff(now, MARKET_ISSUE_QUIET_HOURS)
                            ),
                            sql`not coalesce((${marketIssues.verification} ->> 'briefVerified') = 'true', false)`
                        )
                    )
                    .orderBy(asc(marketIssues.firstSeen), asc(marketIssues.id))
                    .limit(limit),
            DB_TRANSIENT_RETRY
        );
        return toIssueRecords(rows, logSkippedRow);
    }

    async listNeedingExplainer(
        market: MarketIssueMarket,
        topics: readonly MarketIssueTopic[],
        limit: number,
        now: Date = new Date(),
        sinceDays = 7
    ): Promise<MarketIssueRecord[]> {
        if (topics.length === 0) return [];
        const retryBefore = new Date(
            now.getTime() - ISSUE_EXPLAINER_RETRY_GAP_MS
        );
        const rows = await withRetry(
            () =>
                this.db
                    .select()
                    .from(marketIssues)
                    .where(
                        and(
                            eq(marketIssues.market, market),
                            eq(marketIssues.status, 'published'),
                            inArray(marketIssues.topic, [...topics]),
                            gte(
                                marketIssues.lastSeen,
                                cutoff(now, sinceDays * HOURS_PER_DAY)
                            ),
                            BRIEF_VERIFIED,
                            sql`not (${marketIssues.verification} ? 'explainer')`,
                            // 시도 상한·재시도 간격을 SQL에서 가른다. 호출부에서만 거르면 상한에 닿았거나 간격 안인 최근 이슈가
                            // limit을 채워 더 오래된 대상이 영영 읽히지 않는다.
                            // 값이 손으로 고쳐져 모양이 깨진 행이 하나라도 있으면 캐스트가 쿼리 전체를 실패시킨다. 캐스트는 모양이
                            // 맞을 때만 하고(CASE는 순서대로 평가한다), 깨진 값은 `parseExplainerAttempt`처럼 시도 기록이 없는 것으로
                            // 보아 대상에 넣는다.
                            sql`case
                                when (${marketIssues.verification} -> 'explainerAttempt' ->> 'attempts') ~ '^[0-9]{1,9}$'
                                    and (${marketIssues.verification} -> 'explainerAttempt' ->> 'lastAttemptAt') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\\.[0-9]+)?Z$'
                                then (${marketIssues.verification} -> 'explainerAttempt' ->> 'attempts')::int < ${ISSUE_EXPLAINER_MAX_ATTEMPTS}
                                    and (${marketIssues.verification} -> 'explainerAttempt' ->> 'lastAttemptAt')::timestamptz <= ${retryBefore.toISOString()}::timestamptz
                                else true
                            end`
                        )
                    )
                    .orderBy(desc(marketIssues.lastSeen), asc(marketIssues.id))
                    .limit(limit),
            DB_TRANSIENT_RETRY
        );
        return toIssueRecords(rows, logSkippedRow);
    }

    async saveExplainerResult(
        issueId: string,
        patch: {
            explainer?: MarketIssueExplainer;
            explainerAttempt: MarketIssueExplainerAttempt;
        }
    ): Promise<boolean> {
        const written = await withRetry(
            () =>
                this.db
                    .update(marketIssues)
                    .set({
                        verification: sql`${marketIssues.verification} || ${JSON.stringify(patch)}::jsonb`,
                        updatedAt: new Date(),
                    })
                    .where(
                        and(
                            eq(marketIssues.id, issueId),
                            // 해설은 한 번만 쓴다 — 경합·재실행이 검증된 글을 덮지 않는다.
                            sql`not (${marketIssues.verification} ? 'explainer')`
                        )
                    )
                    .returning({ id: marketIssues.id }),
            DB_TRANSIENT_RETRY
        );
        return written.length > 0;
    }

    async listIssueArticles(issueId: string): Promise<IssueTimelineArticle[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select({
                        id: marketNews.id,
                        source: marketNews.source,
                        publishedAt: marketNews.publishedAt,
                        titleKo: marketNews.titleKo,
                        titleEn: marketNews.titleEn,
                        summaryKo: marketNews.summaryKo,
                        url: marketNews.url,
                    })
                    .from(marketIssueArticles)
                    .innerJoin(
                        marketNews,
                        eq(marketNews.id, marketIssueArticles.newsId)
                    )
                    .where(eq(marketIssueArticles.issueId, issueId))
                    .orderBy(asc(marketNews.publishedAt), asc(marketNews.id)),
            DB_TRANSIENT_RETRY
        );
        return rows.map(row => ({
            id: row.id,
            outlet: outletOfArticle(row.source, row.url),
            publishedAt: row.publishedAt.toISOString(),
            // 번역 열이 비게 된 행도 목록에서 빠지지 않게 영어 제목으로 받친다(`listArticlesOfIssues`와 같다).
            titleKo: row.titleKo ?? row.titleEn,
            url: row.url,
            summaryKo: row.summaryKo,
        }));
    }

    async saveBrief(
        issueId: string,
        save: MarketIssueBriefSave
    ): Promise<boolean> {
        const written = await withRetry(
            () =>
                this.db
                    .update(marketIssues)
                    .set({
                        titleKo: save.titleKo,
                        summaryKo: save.summaryKo,
                        verification: save.verification,
                        indexable: save.indexable,
                        updatedAt: new Date(),
                    })
                    .where(
                        and(
                            eq(marketIssues.id, issueId),
                            sql`not coalesce((${marketIssues.verification} ->> 'briefVerified') = 'true', false)`
                        )
                    )
                    .returning({ id: marketIssues.id }),
            DB_TRANSIENT_RETRY
        );
        return written.length > 0;
    }

    async saveBriefAttempt(
        issueId: string,
        verification: MarketIssueVerification
    ): Promise<boolean> {
        const written = await withRetry(
            () =>
                this.db
                    .update(marketIssues)
                    .set({ verification, updatedAt: new Date() })
                    .where(
                        and(
                            eq(marketIssues.id, issueId),
                            sql`not coalesce((${marketIssues.verification} ->> 'briefVerified') = 'true', false)`
                        )
                    )
                    .returning({ id: marketIssues.id }),
            DB_TRANSIENT_RETRY
        );
        return written.length > 0;
    }

    async listPublicSince(
        market: MarketIssueMarket,
        since: Date,
        limit: number
    ): Promise<MarketIssueRecord[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select()
                    .from(marketIssues)
                    .where(
                        and(
                            eq(marketIssues.market, market),
                            inArray(marketIssues.status, [
                                'published',
                                'retired',
                            ]),
                            gte(marketIssues.lastSeen, since),
                            BRIEF_VERIFIED
                        )
                    )
                    .orderBy(desc(marketIssues.lastSeen))
                    .limit(limit),
            DB_TRANSIENT_RETRY
        );
        return toIssueRecords(rows, logSkippedRow);
    }

    async listPublicFirstSeenBetween(
        market: MarketIssueMarket,
        start: Date,
        end: Date,
        limit: number
    ): Promise<MarketIssueRecord[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select()
                    .from(marketIssues)
                    .where(
                        and(
                            eq(marketIssues.market, market),
                            inArray(marketIssues.status, [
                                'published',
                                'retired',
                            ]),
                            gte(marketIssues.firstSeen, start),
                            lt(marketIssues.firstSeen, end),
                            BRIEF_VERIFIED
                        )
                    )
                    .orderBy(desc(marketIssues.firstSeen))
                    .limit(limit),
            DB_TRANSIENT_RETRY
        );
        return toIssueRecords(rows, logSkippedRow);
    }

    async listWeeklyActivity(
        market: MarketIssueMarket,
        since: Date
    ): Promise<{
        published: MarketIssueRecord[];
        retiredCount: number;
    }> {
        const [rows, [retired]] = await Promise.all([
            withRetry(
                () =>
                    this.db
                        .select()
                        .from(marketIssues)
                        .where(
                            and(
                                eq(marketIssues.market, market),
                                inArray(marketIssues.status, [
                                    'published',
                                    'retired',
                                ]),
                                gte(marketIssues.createdAt, since),
                                BRIEF_VERIFIED
                            )
                        )
                        .orderBy(desc(marketIssues.createdAt)),
                DB_TRANSIENT_RETRY
            ),
            withRetry(
                () =>
                    this.db
                        .select({ count: sql<number>`count(*)::int` })
                        .from(marketIssues)
                        .where(
                            and(
                                eq(marketIssues.market, market),
                                eq(marketIssues.status, 'retired'),
                                gte(marketIssues.updatedAt, since)
                            )
                        ),
                DB_TRANSIENT_RETRY
            ),
        ]);
        return {
            published: toIssueRecords(rows, logSkippedRow),
            retiredCount: retired?.count ?? 0,
        };
    }

    async listPublicSlugs(
        market: MarketIssueMarket,
        limit: number
    ): Promise<string[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select({ slug: marketIssues.slug })
                    .from(marketIssues)
                    .where(
                        and(
                            eq(marketIssues.market, market),
                            inArray(marketIssues.status, [
                                'published',
                                'retired',
                            ]),
                            BRIEF_VERIFIED
                        )
                    )
                    .orderBy(desc(marketIssues.lastSeen))
                    .limit(limit),
            DB_TRANSIENT_RETRY
        );
        return rows.map(row => row.slug);
    }

    async retireQuiet(
        market: MarketIssueMarket,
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
                            eq(marketIssues.market, market),
                            inArray(marketIssues.status, [...OPEN_STATUSES]),
                            lt(marketIssues.lastSeen, cutoff(now, quietHours))
                        )
                    )
                    .returning({ id: marketIssues.id }),
            DB_TRANSIENT_RETRY
        );
        return retired.length;
    }

    async listArticlesOfIssues(
        issueIds: readonly string[]
    ): Promise<IssueArticleLink[]> {
        if (issueIds.length === 0) return [];
        const rows = await withRetry(
            () =>
                this.db
                    .select({
                        issueId: marketIssueArticles.issueId,
                        id: marketNews.id,
                        source: marketNews.source,
                        publishedAt: marketNews.publishedAt,
                        titleKo: marketNews.titleKo,
                        titleEn: marketNews.titleEn,
                        url: marketNews.url,
                        topic: marketNews.topic,
                        eventKey: marketNews.eventKey,
                    })
                    .from(marketIssueArticles)
                    .innerJoin(
                        marketNews,
                        eq(marketNews.id, marketIssueArticles.newsId)
                    )
                    .where(inArray(marketIssueArticles.issueId, [...issueIds]))
                    .orderBy(asc(marketNews.publishedAt), asc(marketNews.id)),
            DB_TRANSIENT_RETRY
        );
        return rows.map(row => ({
            issueId: row.issueId,
            article: {
                id: row.id,
                outlet: outletOfArticle(row.source, row.url),
                publishedAt: row.publishedAt,
                // 이어질 때는 한국어 제목이 있었지만, 번역 열이 비게 된 행도 묶기에서 빠지지 않게 영어 제목으로 받친다.
                titleKo: row.titleKo ?? row.titleEn,
                topic: row.topic ?? 'other',
                eventKey: row.eventKey,
            },
        }));
    }

    async listWindowArticles(
        sentinel: string,
        since: Date,
        until: Date,
        limit: number
    ): Promise<IssueClusterArticle[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select({
                        id: marketNews.id,
                        source: marketNews.source,
                        publishedAt: marketNews.publishedAt,
                        titleKo: marketNews.titleKo,
                        url: marketNews.url,
                        topic: marketNews.topic,
                        eventKey: marketNews.eventKey,
                    })
                    .from(marketNews)
                    .where(
                        and(
                            eq(marketNews.symbol, sentinel),
                            eq(marketNews.scope, 'market'),
                            isNotNull(marketNews.topic),
                            ne(marketNews.topic, 'other'),
                            isNotNull(marketNews.titleKo),
                            gte(marketNews.publishedAt, since),
                            lte(marketNews.publishedAt, until)
                        )
                    )
                    .orderBy(asc(marketNews.publishedAt), asc(marketNews.id))
                    .limit(limit),
            DB_TRANSIENT_RETRY
        );
        return rows.flatMap(row =>
            row.titleKo === null || row.topic === null
                ? []
                : [
                      {
                          id: row.id,
                          outlet: outletOfArticle(row.source, row.url),
                          publishedAt: row.publishedAt,
                          titleKo: row.titleKo,
                          topic: row.topic,
                          eventKey: row.eventKey,
                      },
                  ]
        );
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
