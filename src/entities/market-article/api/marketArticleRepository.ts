import 'server-only';
import {
    and,
    asc,
    desc,
    eq,
    gt,
    gte,
    inArray,
    isNull,
    lt,
    lte,
    or,
    sql,
} from 'drizzle-orm';
import type {
    MarketArticleKindValue,
    MarketArticleMarketValue,
    MarketArticleStatusValue,
} from '@/shared/db/constants';
import { DB_TRANSIENT_RETRY } from '@/shared/db/isTransientDbError';
import { marketArticles } from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';
import { withRetry } from '@/shared/lib/withRetry';
import {
    toArticleListItem,
    toArticleRecord,
    toIndexEntry,
    toKrCloseArticleRecord,
    toKrPreopenArticleRecord,
    toPreopenArticleRecord,
} from '../lib/mapArticleRow';
import {
    US_CLOSE_KO_SCOPE,
    type KrCloseArticleRecord,
    type KrPreopenArticleRecord,
    type MarketArticleAdjacent,
    type MarketArticleIndexEntry,
    type MarketArticleKey,
    type MarketArticleListItem,
    type MarketArticleMonthCount,
    type MarketArticleRecord,
    type MarketArticleScope,
    type MarketArticleUpsertInput,
    type PreopenArticleRecord,
    type UsCloseSnapshot,
} from '../model';

/**
 * 주간 운영 메일(spec §14-6)이 읽는 글 한 건의 최소 열. 서술·표 스냅샷은 빼고 검증 기록(`verification`)만 가져와 SEO 점검
 * 이유와 시도 횟수를 센다. jsonb라 모양을 믿지 않고 읽는 쪽(`summarizeArticleWeek`)이 좁힌다.
 */
export interface MarketArticleWeeklyRow {
    kind: MarketArticleKindValue;
    market: MarketArticleMarketValue;
    sessionDate: string;
    status: MarketArticleStatusValue;
    indexable: boolean;
    /** 서술을 시도했으면 모델 이름, 표만 낸 글이면 `null`. */
    model: string | null;
    verification: unknown;
}

export interface MarketArticleRepository {
    /**
     * 키가 가리키는 **장 마감 글** 한 건. 없으면 `null`. 상태(`failed` 포함)와 무관하게 돌려준다. 장 시작 전 글은
     * 표 스냅샷의 모양이 달라 `findPreopenBySlug`로 읽는다(`key.kind`가 `preopen`이면 던진다).
     */
    findBySlug(key: MarketArticleKey): Promise<MarketArticleRecord | null>;
    /** 장 시작 전 글 한 건(`kind: 'preopen'`). 없으면 `null`. 상태와 무관하게 돌려준다. */
    findPreopenBySlug(
        key: Pick<MarketArticleKey, 'market' | 'slug' | 'locale'>
    ): Promise<PreopenArticleRecord | null>;
    /** 한국 장 마감 글 한 건(`market: 'kr'`, `kind: 'close'`, 한국어). 없으면 `null`. 상태와 무관하게 돌려준다. */
    findKrCloseBySlug(slug: string): Promise<KrCloseArticleRecord | null>;
    /** 한국 장 시작 전 글 한 건(`market: 'kr'`, `kind: 'preopen'`, 한국어). 없으면 `null`. */
    findKrPreopenBySlug(slug: string): Promise<KrPreopenArticleRecord | null>;
    /**
     * `sessionDate`보다 **앞선** 세션의 가장 최근 `published` 글. 전일 국채 금리처럼 "직전 발행분의 값"이 필요한
     * 수집 단계가 쓴다. 없으면 `null`.
     */
    findPreviousPublished(
        sessionDate: string,
        scope?: MarketArticleScope
    ): Promise<MarketArticleRecord | null>;
    /**
     * 허브와 직전 글 유사도 비교용 최근 글(`published`·`data_only`, 세션 날짜 역순). 표 스냅샷을 뺀 가벼운 행이다.
     * `failed`는 글이 아니므로 뺀다.
     */
    listRecent(
        limit: number,
        scope?: MarketArticleScope,
        options?: MarketArticleReadOptions
    ): Promise<MarketArticleListItem[]>;
    /**
     * 발행 시각이 `since` 이후인 `published` 글의 가벼운 행(한국어, **종류·시장 무관**, 발행 시각 역순, 최대 `limit`건). 다른
     * 종류·다른 시장 글과의 근접 중복 점검이 읽는다. 발행하지 않은 글(`data_only`)은 색인 대상이 아니라 뺀다.
     */
    listRecentPublishedAcrossKinds(
        since: Date,
        limit: number,
        options?: MarketArticleReadOptions
    ): Promise<MarketArticleListItem[]>;
    /**
     * 세션 날짜가 `sinceDate` 이상인 `published`·`data_only` 글의 주간 점검용 행(한국어, 미국·한국, 종류 무관). `failed`는 글이
     * 아니라 뺀다.
     */
    listWeeklyRows(sinceDate: string): Promise<MarketArticleWeeklyRow[]>;
    /** 사이트맵 대상: `published`이고 `indexable`인 글 중 세션 날짜가 `sinceDate` 이상인 것(역순). */
    listIndexableSince(
        sinceDate: string,
        scope?: MarketArticleScope
    ): Promise<MarketArticleIndexEntry[]>;
    /**
     * 같은 시장·같은 종류에서 `sessionDate` 바로 앞과 바로 뒤의 **색인 대상** 글(`published`이고 `indexable`). 글 페이지의
     * "이전·다음 시황" 링크가 읽는다 — 색인 대상이 아닌 글(표만 있는 글, 실패)은 건너뛰고 그다음 글을 잇는다. `scope`의 언어
     * (한국어)만 본다. 없는 쪽은 `null`이다.
     */
    findAdjacentIndexable(
        scope: MarketArticleScope,
        sessionDate: string
    ): Promise<MarketArticleAdjacent>;
    /**
     * 한 시장의 세션 날짜가 `[startDate, endDate)`인 한국어 `published`·`data_only` 글(마감·개장 전 모두, 세션 날짜 역순, 같은
     * 날이면 마감 글이 먼저). 표 스냅샷을 뺀 가벼운 행이다. 월별 보관함이 읽는다.
     */
    listByDateRange(
        market: MarketArticleMarketValue,
        startDate: string,
        endDate: string
    ): Promise<MarketArticleListItem[]>;
    /**
     * 한 시장의 달별 글 수(최근 달이 먼저). 월별 보관함 링크와 사이트맵이 읽는다. 한국어 `published`·`data_only` 글만 센다.
     */
    listMonthCounts(
        market: MarketArticleMarketValue
    ): Promise<MarketArticleMonthCount[]>;
    /**
     * 같은 키가 있으면 갱신한다(크론이 두 번 불려도 한 행). **발행된 글을 `data_only`·`failed`로 되돌리지 않는다**:
     * 늦게 끝난 실패 경로가 성공을 덮으면 색인된 글이 사라진다. 쓰지 않았으면 `false`다.
     */
    upsert(input: MarketArticleUpsertInput): Promise<boolean>;
    /**
     * 장 마감 글의 표 스냅샷(`data`)만 바꾼다: 07시 메일 전 국채 표 갱신이 쓴다. 서술·상태·`published_at`·색인 여부는 건드리지 않는다.
     * 글이 **그 사이 다른 쓰기로 바뀌지 않았을 때만** 쓴다 — 저장된 국채 기준일(`data.treasury.asOf`, 없으면 `null`)이 호출부가 읽은
     * `expectedTreasuryAsOf`와 같을 때다. 두 실행이 겹치거나 이미 갱신된 글에 다시 오면 0행이라 `false`다(멱등).
     * `published`·`data_only` 글만 대상이다(`failed`는 글이 아니다).
     */
    updateCloseData(
        key: Pick<MarketArticleKey, 'slug'>,
        expectedTreasuryAsOf: string | null,
        data: UsCloseSnapshot
    ): Promise<boolean>;
}

/** 허브·유사도 비교에 보이는 상태. */
const LISTED_STATUSES = ['published', 'data_only'] as const;

/**
 * 발행 시각이 아직 오지 않은 글은 목록·RSS·사이트맵·이웃 링크에서 뺀다. 발행 시각이 없는 표만 있는 글(`data_only`)은 시각 비교에서
 * 빠지지 않게 같이 통과시킨다. 시계는 DB 시계(`now()`)다 — 앱 서버 시계와 어긋나도 목록과 사이트맵이 같은 기준을 쓴다.
 */
const PUBLISHED_BY_NOW = or(
    isNull(marketArticles.publishedAt),
    lte(marketArticles.publishedAt, sql`now()`)
);

/** 읽기 옵션. 기본은 공개 화면 기준이다(발행 시각이 아직 오지 않은 글을 뺀다). */
export interface MarketArticleReadOptions {
    /**
     * `true`면 발행 시각이 아직 오지 않은 글도 읽는다. 직전 글 유사도·근접 중복 점검처럼 **크론이 자기 이력을 보는** 읽기에만
     * 쓴다 — 로컬 하네스가 시계를 앞당겨 만든 글(`MARKET_REPORT_FAKE_NOW`)이 다음 실행의 비교 대상에서 빠지지 않게 한다.
     * 목록·피드·사이트맵·이웃 링크 같은 공개 화면에는 쓰지 않는다.
     */
    readonly includeScheduled?: boolean;
}

/** 옵션에 따라 발행 시각 조건을 낸다. `and()`는 `undefined` 조건을 건너뛴다. */
function publishedFilter(options: MarketArticleReadOptions | undefined) {
    return options?.includeScheduled === true ? undefined : PUBLISHED_BY_NOW;
}

/** 목록 행의 열: 표 스냅샷(`data`)과 검증 기록을 뺀 가벼운 행(`MarketArticleListItem`). */
const LIST_COLUMNS = {
    id: marketArticles.id,
    kind: marketArticles.kind,
    market: marketArticles.market,
    slug: marketArticles.slug,
    sessionDate: marketArticles.sessionDate,
    locale: marketArticles.locale,
    title: marketArticles.title,
    summary: marketArticles.summary,
    narrative: marketArticles.narrative,
    status: marketArticles.status,
    model: marketArticles.model,
    promptVersion: marketArticles.promptVersion,
    indexable: marketArticles.indexable,
    attempts: marketArticles.attempts,
    publishedAt: marketArticles.publishedAt,
    updatedAt: marketArticles.updatedAt,
} as const;

/** 달별 집계의 달 키(`YYYY-MM`). 형식을 `sql.raw`로 박아 select와 group by가 같은 식(같은 매개변수 없이)이 되게 한다. */
const MONTH_EXPRESSION = sql<string>`to_char(${marketArticles.sessionDate}, ${sql.raw("'YYYY-MM'")})`;

function scopeFilter(scope: MarketArticleScope) {
    return and(
        eq(marketArticles.kind, scope.kind),
        eq(marketArticles.market, scope.market),
        eq(marketArticles.locale, scope.locale)
    );
}

export class DrizzleMarketArticleRepository implements MarketArticleRepository {
    constructor(private readonly db: SiglensDatabase) {}

    private async selectByKey(key: MarketArticleKey) {
        const [row] = await withRetry(
            () =>
                this.db
                    .select()
                    .from(marketArticles)
                    .where(
                        and(
                            eq(marketArticles.kind, key.kind),
                            eq(marketArticles.market, key.market),
                            eq(marketArticles.slug, key.slug),
                            eq(marketArticles.locale, key.locale)
                        )
                    )
                    .limit(1),
            DB_TRANSIENT_RETRY
        );
        return row;
    }

    async findBySlug(
        key: MarketArticleKey
    ): Promise<MarketArticleRecord | null> {
        const row = await this.selectByKey(key);
        return row === undefined ? null : toArticleRecord(row);
    }

    async findPreopenBySlug(
        key: Pick<MarketArticleKey, 'market' | 'slug' | 'locale'>
    ): Promise<PreopenArticleRecord | null> {
        const row = await this.selectByKey({ ...key, kind: 'preopen' });
        return row === undefined ? null : toPreopenArticleRecord(row);
    }

    async findKrCloseBySlug(
        slug: string
    ): Promise<KrCloseArticleRecord | null> {
        const row = await this.selectByKey({
            kind: 'close',
            market: 'kr',
            slug,
            locale: 'ko',
        });
        return row === undefined ? null : toKrCloseArticleRecord(row);
    }

    async findKrPreopenBySlug(
        slug: string
    ): Promise<KrPreopenArticleRecord | null> {
        const row = await this.selectByKey({
            kind: 'preopen',
            market: 'kr',
            slug,
            locale: 'ko',
        });
        return row === undefined ? null : toKrPreopenArticleRecord(row);
    }

    async findPreviousPublished(
        sessionDate: string,
        scope: MarketArticleScope = US_CLOSE_KO_SCOPE
    ): Promise<MarketArticleRecord | null> {
        const [row] = await withRetry(
            () =>
                this.db
                    .select()
                    .from(marketArticles)
                    .where(
                        and(
                            scopeFilter(scope),
                            eq(marketArticles.status, 'published'),
                            lt(marketArticles.sessionDate, sessionDate)
                        )
                    )
                    .orderBy(desc(marketArticles.sessionDate))
                    .limit(1),
            DB_TRANSIENT_RETRY
        );
        return row === undefined ? null : toArticleRecord(row);
    }

    async listRecent(
        limit: number,
        scope: MarketArticleScope = US_CLOSE_KO_SCOPE,
        options?: MarketArticleReadOptions
    ): Promise<MarketArticleListItem[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select(LIST_COLUMNS)
                    .from(marketArticles)
                    .where(
                        and(
                            scopeFilter(scope),
                            inArray(marketArticles.status, [
                                ...LISTED_STATUSES,
                            ]),
                            publishedFilter(options)
                        )
                    )
                    .orderBy(desc(marketArticles.sessionDate))
                    .limit(limit),
            DB_TRANSIENT_RETRY
        );
        return rows.map(toArticleListItem);
    }

    async findAdjacentIndexable(
        scope: MarketArticleScope,
        sessionDate: string
    ): Promise<MarketArticleAdjacent> {
        const columns = {
            kind: marketArticles.kind,
            market: marketArticles.market,
            slug: marketArticles.slug,
            sessionDate: marketArticles.sessionDate,
        };
        const indexable = and(
            scopeFilter(scope),
            eq(marketArticles.status, 'published'),
            eq(marketArticles.indexable, true),
            PUBLISHED_BY_NOW
        );
        const [[previous], [next]] = await Promise.all([
            withRetry(
                () =>
                    this.db
                        .select(columns)
                        .from(marketArticles)
                        .where(
                            and(
                                indexable,
                                lt(marketArticles.sessionDate, sessionDate)
                            )
                        )
                        .orderBy(desc(marketArticles.sessionDate))
                        .limit(1),
                DB_TRANSIENT_RETRY
            ),
            withRetry(
                () =>
                    this.db
                        .select(columns)
                        .from(marketArticles)
                        .where(
                            and(
                                indexable,
                                gt(marketArticles.sessionDate, sessionDate)
                            )
                        )
                        .orderBy(asc(marketArticles.sessionDate))
                        .limit(1),
                DB_TRANSIENT_RETRY
            ),
        ]);
        return { previous: previous ?? null, next: next ?? null };
    }

    async listByDateRange(
        market: MarketArticleMarketValue,
        startDate: string,
        endDate: string
    ): Promise<MarketArticleListItem[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select(LIST_COLUMNS)
                    .from(marketArticles)
                    .where(
                        and(
                            eq(marketArticles.market, market),
                            eq(marketArticles.locale, 'ko'),
                            inArray(marketArticles.status, [
                                ...LISTED_STATUSES,
                            ]),
                            gte(marketArticles.sessionDate, startDate),
                            lt(marketArticles.sessionDate, endDate),
                            PUBLISHED_BY_NOW
                        )
                    )
                    // `kind`의 사전순이 곧 마감(`close`)이 개장 전(`preopen`)보다 앞이다(같은 날 마감 글이 나중에 나온 글).
                    .orderBy(
                        desc(marketArticles.sessionDate),
                        asc(marketArticles.kind)
                    ),
            DB_TRANSIENT_RETRY
        );
        return rows.map(toArticleListItem);
    }

    async listRecentPublishedAcrossKinds(
        since: Date,
        limit: number,
        options?: MarketArticleReadOptions
    ): Promise<MarketArticleListItem[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select({
                        id: marketArticles.id,
                        kind: marketArticles.kind,
                        market: marketArticles.market,
                        slug: marketArticles.slug,
                        sessionDate: marketArticles.sessionDate,
                        locale: marketArticles.locale,
                        title: marketArticles.title,
                        summary: marketArticles.summary,
                        narrative: marketArticles.narrative,
                        status: marketArticles.status,
                        model: marketArticles.model,
                        promptVersion: marketArticles.promptVersion,
                        indexable: marketArticles.indexable,
                        attempts: marketArticles.attempts,
                        publishedAt: marketArticles.publishedAt,
                        updatedAt: marketArticles.updatedAt,
                    })
                    .from(marketArticles)
                    .where(
                        and(
                            eq(marketArticles.locale, 'ko'),
                            eq(marketArticles.status, 'published'),
                            gte(marketArticles.publishedAt, since),
                            publishedFilter(options)
                        )
                    )
                    .orderBy(desc(marketArticles.publishedAt))
                    .limit(limit),
            DB_TRANSIENT_RETRY
        );
        return rows.map(toArticleListItem);
    }

    async listMonthCounts(
        market: MarketArticleMarketValue
    ): Promise<MarketArticleMonthCount[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select({
                        month: MONTH_EXPRESSION,
                        total: sql<number>`count(*)::int`,
                        indexable: sql<number>`(count(*) filter (where ${marketArticles.status} = 'published' and ${marketArticles.indexable}))::int`,
                        lastChangedAt: sql<
                            Date | string | null
                        >`max(greatest(${marketArticles.publishedAt}, ${marketArticles.updatedAt})) filter (where ${marketArticles.status} = 'published' and ${marketArticles.indexable})`,
                    })
                    .from(marketArticles)
                    .where(
                        and(
                            eq(marketArticles.market, market),
                            eq(marketArticles.locale, 'ko'),
                            inArray(marketArticles.status, [
                                ...LISTED_STATUSES,
                            ]),
                            PUBLISHED_BY_NOW
                        )
                    )
                    .groupBy(MONTH_EXPRESSION)
                    .orderBy(desc(MONTH_EXPRESSION)),
            DB_TRANSIENT_RETRY
        );
        return rows.map(row => ({
            month: row.month,
            total: row.total,
            indexable: row.indexable,
            lastChangedAt:
                row.lastChangedAt === null
                    ? null
                    : new Date(row.lastChangedAt).toISOString(),
        }));
    }

    async listWeeklyRows(sinceDate: string): Promise<MarketArticleWeeklyRow[]> {
        return withRetry(
            () =>
                this.db
                    .select({
                        kind: marketArticles.kind,
                        market: marketArticles.market,
                        sessionDate: marketArticles.sessionDate,
                        status: marketArticles.status,
                        indexable: marketArticles.indexable,
                        model: marketArticles.model,
                        verification: marketArticles.verification,
                    })
                    .from(marketArticles)
                    .where(
                        and(
                            eq(marketArticles.locale, 'ko'),
                            inArray(marketArticles.status, [
                                ...LISTED_STATUSES,
                            ]),
                            gte(marketArticles.sessionDate, sinceDate),
                            PUBLISHED_BY_NOW
                        )
                    )
                    .orderBy(desc(marketArticles.sessionDate)),
            DB_TRANSIENT_RETRY
        );
    }

    async listIndexableSince(
        sinceDate: string,
        scope: MarketArticleScope = US_CLOSE_KO_SCOPE
    ): Promise<MarketArticleIndexEntry[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select({
                        kind: marketArticles.kind,
                        market: marketArticles.market,
                        slug: marketArticles.slug,
                        sessionDate: marketArticles.sessionDate,
                        publishedAt: marketArticles.publishedAt,
                        updatedAt: marketArticles.updatedAt,
                    })
                    .from(marketArticles)
                    .where(
                        and(
                            scopeFilter(scope),
                            eq(marketArticles.status, 'published'),
                            eq(marketArticles.indexable, true),
                            gte(marketArticles.sessionDate, sinceDate),
                            PUBLISHED_BY_NOW
                        )
                    )
                    .orderBy(desc(marketArticles.sessionDate)),
            DB_TRANSIENT_RETRY
        );
        return rows.map(toIndexEntry);
    }

    async upsert(input: MarketArticleUpsertInput): Promise<boolean> {
        const key = {
            kind: input.kind,
            market: input.market,
            slug: input.slug,
            locale: input.locale,
        };
        const mutable = {
            sessionDate: input.sessionDate,
            title: input.title,
            summary: input.summary,
            narrative: input.narrative,
            data: input.data,
            sources: input.sources,
            status: input.status,
            verification: input.verification,
            model: input.model,
            promptVersion: input.promptVersion,
            indexable: input.indexable,
            attempts: input.attempts,
            publishedAt: input.publishedAt,
        };
        const written = await withRetry(
            () =>
                this.db
                    .insert(marketArticles)
                    .values({ ...key, ...mutable })
                    .onConflictDoUpdate({
                        target: [
                            marketArticles.kind,
                            marketArticles.market,
                            marketArticles.slug,
                            marketArticles.locale,
                        ],
                        // 키 열과 id·created_at은 바꾸지 않는다.
                        // attempts는 늘기만 한다: 순서가 뒤바뀐 쓰기가 재시도 횟수를 낮추지 못하게 한다.
                        set: {
                            ...mutable,
                            attempts: sql`GREATEST(${marketArticles.attempts}, excluded.attempts)`,
                            updatedAt: sql`now()`,
                        },
                        // 발행된 행은 발행으로만 덮는다(DB-11과 같은 이유: 늦은 실패가 성공을 지우지 않는다).
                        setWhere: sql`${marketArticles.status} <> 'published' OR excluded.status = 'published'`,
                    })
                    .returning({ id: marketArticles.id }),
            DB_TRANSIENT_RETRY
        );
        return written.length > 0;
    }
    async updateCloseData(
        key: Pick<MarketArticleKey, 'slug'>,
        expectedTreasuryAsOf: string | null,
        data: UsCloseSnapshot
    ): Promise<boolean> {
        const updated = await withRetry(
            () =>
                this.db
                    .update(marketArticles)
                    .set({ data, updatedAt: sql`now()` })
                    .where(
                        and(
                            eq(marketArticles.kind, 'close'),
                            eq(marketArticles.market, 'us'),
                            eq(marketArticles.slug, key.slug),
                            eq(marketArticles.locale, 'ko'),
                            inArray(marketArticles.status, [
                                ...LISTED_STATUSES,
                            ]),
                            sql`(${marketArticles.data} #>> '{treasury,asOf}') IS NOT DISTINCT FROM ${expectedTreasuryAsOf}::text`
                        )
                    )
                    .returning({ id: marketArticles.id }),
            DB_TRANSIENT_RETRY
        );
        return updated.length > 0;
    }
}
