import 'server-only';
import type { NewsCardAnalysis } from '@y0ngha/siglens-core';
import {
    and,
    desc,
    eq,
    gte,
    ilike,
    inArray,
    isNotNull,
    isNull,
    max,
    or,
    sql,
    type SQL,
} from 'drizzle-orm';
import { cache } from 'react';
import { displayOutletOfArticle } from '@/entities/market-issue/lib/normalizeOutlet';
import { getDatabaseClient } from '@/shared/db/client';
import { TRANSLATABLE_ENTITY } from '@/shared/db/contentTranslationFields';
import { DB_TRANSIENT_RETRY } from '@/shared/db/isTransientDbError';
import { escapeLikePattern } from '@/shared/db/likePattern';
import { marketNews } from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';
import { DEFAULT_LOCALE, type Locale } from '@/shared/i18n/locales';
import {
    toLocalizedDisplayItems,
    type NewsCardDbRow,
} from '@/shared/lib/news/toLocalizedDisplayItems';
import { readErrorCode } from '@/shared/lib/readErrorCode';
import { withRetry } from '@/shared/lib/withRetry';
import { KR_NEWS_SENTINEL } from '../lib/categoryConfig';
import { dedupeStories } from '../lib/dedupeStories';
import { dropSolicitations } from '../lib/dropSolicitations';
import { krTickersInTitle } from '../lib/krTickersInTitle';
import type { MarketNewsItem } from '../lib/marketNewsClientPort';
import { MARKET_NEWS_LOOKBACK_MS } from '../lib/marketNewsConstants';
import { normalizeClassification } from '../lib/normalizeClassification';
import type { MarketNewsCardItem } from '../lib/toCardItem';
import { toMarketNewsRow } from '../lib/toMarketNewsRow';
import type { MarketNewsClassification, MarketNewsRow } from '../model';

/** Postgres `check_violation` SQLSTATE. */
const CHECK_VIOLATION_SQLSTATE = '23514';

/** 센티널 버킷의 조회 창(`cutoff` 이후 발행) 조건. 목록·카드 읽기가 공유한다. */
function inBucketWindow(sentinel: string, cutoff: Date): SQL | undefined {
    return and(
        eq(marketNews.symbol, sentinel),
        gte(marketNews.publishedAt, cutoff)
    );
}

/**
 * 최신순 정렬 + 동률 tie-break. `/news/[category]`가 앞에서 N개를 잘라 쓰므로 같은
 * 시각 행들의 상대 순서가 정해지지 않으면 경계에 걸친 행이 재생성마다 바뀌어 ISR
 * 블롭이 흔들린다.
 */
const NEWEST_FIRST = [desc(marketNews.publishedAt), desc(marketNews.id)];

/**
 * 검색이 요청 건수에 더해 읽는 행 수. 읽은 뒤 빠지는 행(로펌 원고 모집 광고, 여러 피드에 실린 같은 기사)을 메운다.
 */
const SEARCH_SPARE_ROWS = 40;
/** 빠지는 행이 여유분보다 많을 때 한 번 더 읽는 행 수. 그래도 모자라면 모자란 대로 답한다. */
const SEARCH_RETRY_ROWS = 200;
/** 검색이 쓰는 낱말 수. 낱말마다 조건이 세 개씩 붙는다. */
const SEARCH_MAX_WORDS = 10;

/**
 * 읽은 행을 카드로 만든다. 카드 투영·해석은 종목 뉴스와 같은 함수를 쓴다 — 컬럼도 소비자도 같은데 슬라이스마다 따로
 * 구현하면 한쪽만 고쳐진다. 두 배열의 길이·순서가 같아야 하므로 거르는 일은 이 함수 앞에서 끝낸다.
 */
async function toCardItems(
    rows: readonly (NewsCardDbRow & { symbol: string; tickers: string[] })[],
    locale: Locale
): Promise<MarketNewsCardItem[]> {
    const localized = await toLocalizedDisplayItems(
        rows,
        locale,
        TRANSLATABLE_ENTITY.marketNews
    );
    return localized.map((item, index) => {
        const row = rows[index];
        if (row === undefined) {
            throw new Error(
                `localized item ${index} has no matching market news row`
            );
        }
        // 한국어 화면은 영어 브랜드(`Naver News`) 대신 실제 매체 이름을 보인다. 다른 로케일은 원본 그대로다.
        const source =
            locale === DEFAULT_LOCALE
                ? displayOutletOfArticle(item.source, item.url)
                : item.source;
        // 한국 피드는 관련 종목을 주지 않는다 — 원문 제목에서 이름이 나온 종목을 찾아 채운다.
        const tickers =
            row.symbol === KR_NEWS_SENTINEL && row.tickers.length === 0
                ? krTickersInTitle(row.titleKo ?? row.titleEn)
                : row.tickers;
        return { ...item, source, tickers };
    });
}

/** 낱말이 제목이나 요약에 들어 있는 행. 낱말은 글자 그대로 찾는다. */
function mentionsWord(word: string): SQL | undefined {
    const pattern = `%${escapeLikePattern(word)}%`;
    return or(
        ilike(marketNews.titleEn, pattern),
        ilike(marketNews.titleKo, pattern),
        ilike(marketNews.summaryKo, pattern)
    );
}

/** {@link DrizzleMarketNewsRepository.searchCards}의 입력. */
export interface MarketNewsSearch {
    /** 찾을 버킷들. */
    sentinels: readonly string[];
    /** 모두 들어 있어야 하는 낱말. 겹치는 낱말을 뺀 앞의 {@link SEARCH_MAX_WORDS}개만 쓴다. */
    words: readonly string[];
    sinceMs: number;
    /** 돌려줄 최대 건수. */
    limit: number;
    locale: Locale;
}

export interface MarketNewsSearchResult {
    /** 최신순. 원문이든 번역이든 본문이 없다. */
    items: MarketNewsCardItem[];
    /** 읽은 행이 나온 버킷(중복 제거). 같은 기사가 여러 버킷에 있으면 모두 담는다. */
    sentinels: string[];
}

/**
 * `market_news` 테이블 접근. 적재 경로(`ingestMarketNewsCategory`)와 읽기 경로
 * (`getMarketNewsList` / `getMarketNewsCards`)가 공유한다. 모든 쿼리는 일시적 DB 오류에
 * 한해 재시도한다(`DB_TRANSIENT_RETRY`).
 */
export class DrizzleMarketNewsRepository {
    constructor(private readonly db: SiglensDatabase) {}

    /**
     * 기사를 upsert하고, 행이 실제로 새로 들어갔거나 내용이 바뀌었는지 돌려준다.
     * 재수신한 내용이 같으면 `false`라 호출부가 `revalidateTag`를 건너뛸 수 있다.
     *
     * 피드끼리 URL이 겹치지 않으므로 `id = hashUrlToId(url)`만으로 충분하다 —
     * 복합 id가 필요 없다. 충돌 시 `set`은 `symbol`을 **의도적으로 제외**한다: 먼저
     * 쓴 쪽이 버킷을 차지하고, 카테고리 적재가 다른 버킷의 행을 가져오지 못하게 한다.
     */
    async upsertMarketNewsItem(item: MarketNewsItem): Promise<boolean> {
        const changed = await withRetry(
            () =>
                this.db
                    .insert(marketNews)
                    .values({
                        id: item.id,
                        symbol: item.symbol,
                        source: item.source,
                        url: item.url,
                        publishedAt: new Date(item.publishedAt),
                        titleEn: item.titleEn,
                        bodyEn: item.bodyEn ?? null,
                        tickers: item.tickers,
                    })
                    /**
                     * `symbol`은 `set`과 `setWhere` 둘 다에서 의도적으로 뺀다 — 버킷
                     * 센티널은 첫 insert에서 고정되므로 동시 카테고리 적재가 기사를
                     * 버킷 사이로 옮길 수 없다.
                     *
                     * 분석 컬럼(titleKo/bodyKo/summaryKo/sentiment/category/
                     * priceImpact/analyzedAt)은 `attachAnalysis()`로 한 번만 쓰이며,
                     * LLM 번역 결과를 지키려고 `set`에서도 뺀다.
                     *
                     * `setWhere IS DISTINCT FROM` + `.returning({id})`이라 내용이
                     * 실제로 바뀐 경우에만 UPDATE가 나가고, 호출부는 바뀌지 않았을 때
                     * `revalidateTag`를 건너뛴다.
                     */
                    .onConflictDoUpdate({
                        target: marketNews.id,
                        set: {
                            source: sql`excluded.source`,
                            publishedAt: sql`excluded.published_at`,
                            titleEn: sql`excluded.title_en`,
                            bodyEn: sql`excluded.body_en`,
                            tickers: sql`excluded.tickers`,
                        },
                        setWhere: sql`
                            ${marketNews.source} IS DISTINCT FROM excluded.source OR
                            ${marketNews.publishedAt} IS DISTINCT FROM excluded.published_at OR
                            ${marketNews.titleEn} IS DISTINCT FROM excluded.title_en OR
                            ${marketNews.bodyEn} IS DISTINCT FROM excluded.body_en OR
                            ${marketNews.tickers} IS DISTINCT FROM excluded.tickers
                        `,
                    })
                    .returning({ id: marketNews.id }),
            DB_TRANSIENT_RETRY
        );
        return changed.length > 0;
    }

    /**
     * 기존 행에 LLM 분석을 붙인다. DB 층에서 write-once다: UPDATE가
     * `analyzedAt IS NULL`로 거르므로 동시에 온 두 번째 쓰기는 덮어쓰지 않고 no-op이 된다.
     *
     * 카드의 `scope`·`topic`·`eventKey`(core 3.7.0)도 같은 UPDATE로 쓴다 — 분석과 분류가 따로 쓰이면 분석은 됐는데
     * 분류가 비는 행이 생기고, write-once 가드 때문에 그 행은 다시 채울 길이 없다. 값이 없는 옛 카드는 `null`로
     * 둔다(주요 이슈 묶기는 `scope = 'market'`만 읽는다). 사건 키는 `normalizeClassification`이 모양을 거른다.
     *
     * 배포 순서 안전장치: 코드가 마이그레이션 0077(`topic`에 `crypto` 허용)보다 먼저 운영에 나가면 `crypto` 주제 행의
     * UPDATE가 CHECK(23514)로 거부된다. 그러면 분석 전체가 날아가고 write-once 때문에 다시 쓰이지도 않으므로,
     * `topic`만 `null`로 비워 한 번 더 쓴다(분석은 남고 그 행만 이슈 묶기에서 빠진다). 로그를 남긴다.
     */
    async attachAnalysis(
        id: string,
        analysis: NewsCardAnalysis,
        analyzedAt: Date = new Date()
    ): Promise<void> {
        const classification = normalizeClassification({
            scope: analysis.scope ?? null,
            topic: analysis.topic ?? null,
            eventKey: analysis.eventKey ?? null,
        });
        try {
            await this.writeAnalysis(id, analysis, analyzedAt, classification);
        } catch (error) {
            if (
                classification.topic === null ||
                readErrorCode(error) !== CHECK_VIOLATION_SQLSTATE
            ) {
                throw error;
            }
            console.warn(
                `[market-news] topic CHECK rejected the analysis; retrying without topic (migration pending?): id=${id} topic=${classification.topic}`
            );
            await this.writeAnalysis(id, analysis, analyzedAt, {
                ...classification,
                topic: null,
            });
        }
    }

    private async writeAnalysis(
        id: string,
        analysis: NewsCardAnalysis,
        analyzedAt: Date,
        { scope, topic, eventKey }: MarketNewsClassification
    ): Promise<void> {
        await withRetry(
            () =>
                this.db
                    .update(marketNews)
                    .set({
                        titleKo: analysis.titleKo,
                        bodyKo: analysis.bodyKo ?? null,
                        summaryKo: analysis.summaryKo,
                        sentiment: analysis.sentiment,
                        category: analysis.category,
                        priceImpact: analysis.priceImpact,
                        scope,
                        topic,
                        eventKey,
                        analyzedAt,
                    })
                    .where(
                        and(
                            eq(marketNews.id, id),
                            isNull(marketNews.analyzedAt)
                        )
                    ),
            DB_TRANSIENT_RETRY
        );
    }

    /**
     * 센티널 버킷에서 `sinceMs` 안에 발행된 기사를 최신순으로 읽는다. 로펌 원고 모집
     * 광고(`dropSolicitations`)는 숨긴다.
     */
    async listByCategory(
        sentinel: string,
        sinceMs: number
    ): Promise<MarketNewsRow[]> {
        const cutoff = new Date(Date.now() - sinceMs);

        const rows = await withRetry(
            () =>
                this.db
                    .select({
                        id: marketNews.id,
                        symbol: marketNews.symbol,
                        source: marketNews.source,
                        url: marketNews.url,
                        publishedAt: marketNews.publishedAt,
                        titleEn: marketNews.titleEn,
                        titleKo: marketNews.titleKo,
                        bodyKo: marketNews.bodyKo,
                        summaryKo: marketNews.summaryKo,
                        sentiment: marketNews.sentiment,
                        category: marketNews.category,
                        priceImpact: marketNews.priceImpact,
                        tickers: marketNews.tickers,
                        analyzedAt: marketNews.analyzedAt,
                    })
                    .from(marketNews)
                    .where(inBucketWindow(sentinel, cutoff))
                    .orderBy(...NEWEST_FIRST),
            DB_TRANSIENT_RETRY
        );

        return dropSolicitations(rows).map(toMarketNewsRow);
    }

    /**
     * 카드 표시에 필요한 컬럼만 읽는다 — `bodyEn`을 select에서 뺀다.
     *
     * 3초 폴링과 목록 렌더는 본문을 받아서 버린다. 받은 **뒤** 거르면 Neon 전송과
     * S3 ISR 블롭에는 그대로 남으므로 투영은 SELECT가 한다(종목 뉴스의
     * `listCardsBySymbol`과 같은 이유). `listByCategory`와의 차이는 `symbol`/
     * `analyzedAt` 유무뿐이고 필터·정렬·창은 같다.
     */
    async listCardsByCategory(
        sentinel: string,
        sinceMs: number,
        locale: Locale
    ): Promise<MarketNewsCardItem[]> {
        const cutoff = new Date(Date.now() - sinceMs);

        const rows = await withRetry(
            () =>
                this.db
                    .select({
                        id: marketNews.id,
                        source: marketNews.source,
                        url: marketNews.url,
                        publishedAt: marketNews.publishedAt,
                        titleEn: marketNews.titleEn,
                        titleKo: marketNews.titleKo,
                        bodyKo: marketNews.bodyKo,
                        summaryKo: marketNews.summaryKo,
                        sentiment: marketNews.sentiment,
                        category: marketNews.category,
                        priceImpact: marketNews.priceImpact,
                        tickers: marketNews.tickers,
                    })
                    .from(marketNews)
                    .where(inBucketWindow(sentinel, cutoff))
                    .orderBy(...NEWEST_FIRST),
            DB_TRANSIENT_RETRY
        );

        // 거른 **뒤** 지역화한다 — `visibleRows[index]`로 tickers를 되붙이므로 두 배열의
        // 길이·순서가 같아야 한다.
        const visibleRows = dropSolicitations(rows);

        return toCardItems(
            visibleRows.map(row => ({ ...row, symbol: sentinel })),
            locale
        );
    }

    /**
     * 여러 버킷에서 모든 낱말이 제목이나 요약에 있는 기사를 최신순으로 찾는다.
     *
     * 낱말 비교와 건수 상한을 SQL이 맡고 본문 컬럼은 읽지 않는다. 버킷마다 창 전체를 받아 메모리에서 거르면 한 번의 검색이
     * 최대 30일치 여섯 피드를 본문까지 옮긴다. 광고와 중복 기사를 뺀 뒤 남은 `limit`건만 지역화한다.
     */
    async searchCards({
        sentinels,
        words,
        sinceMs,
        limit,
        locale,
    }: MarketNewsSearch): Promise<MarketNewsSearchResult> {
        if (sentinels.length === 0 || words.length === 0 || limit <= 0)
            return { items: [], sentinels: [] };
        const cutoff = new Date(Date.now() - sinceMs);
        const conditions = [...new Set(words)]
            .slice(0, SEARCH_MAX_WORDS)
            .map(mentionsWord);
        const read = (maxRows: number) =>
            withRetry(
                () =>
                    this.db
                        .select({
                            id: marketNews.id,
                            symbol: marketNews.symbol,
                            source: marketNews.source,
                            url: marketNews.url,
                            publishedAt: marketNews.publishedAt,
                            titleEn: marketNews.titleEn,
                            titleKo: marketNews.titleKo,
                            summaryKo: marketNews.summaryKo,
                            sentiment: marketNews.sentiment,
                            category: marketNews.category,
                            priceImpact: marketNews.priceImpact,
                            tickers: marketNews.tickers,
                        })
                        .from(marketNews)
                        .where(
                            and(
                                inArray(marketNews.symbol, [...sentinels]),
                                gte(marketNews.publishedAt, cutoff),
                                ...conditions
                            )
                        )
                        .orderBy(...NEWEST_FIRST)
                        .limit(maxRows),
                DB_TRANSIENT_RETRY
            );
        const firstRows = await read(limit + SEARCH_SPARE_ROWS);
        const isShort =
            firstRows.length === limit + SEARCH_SPARE_ROWS &&
            dedupeStories(dropSolicitations(firstRows)).length < limit;
        const visibleRows = dropSolicitations(
            isShort ? await read(SEARCH_RETRY_ROWS) : firstRows
        );
        const items = await toCardItems(
            dedupeStories(visibleRows)
                .slice(0, limit)
                .map(row => ({ ...row, bodyKo: null })),
            locale
        );
        return {
            // 번역 저장소는 읽지 않은 본문의 번역도 붙인다.
            items: items.map(item => ({ ...item, bodyLocalized: undefined })),
            sentinels: [...new Set(visibleRows.map(row => row.symbol))],
        };
    }

    /**
     * 센티널 버킷별 **최신 기사 `publishedAt`**. sitemap의 news lastmod가 유일한
     * 소비자다 — 행을 받아 와서 최댓값을 고르면 7일치를 통째로 전송하게 되므로
     * 집계를 SQL로 내린다(`listCardsByCategory`가 컬럼을 줄인 것과 같은 이유).
     *
     * 발표가 없는 버킷은 결과에서 빠진다(빈 `MAX`는 행 자체가 없다).
     *
     * **로펌 원고 모집 광고(`isLawFirmSolicitation`)는 거르지 않는다.** 읽기 경로는 화면에서
     * 그 행을 숨기지만 이 `MAX`는 숨겨진 행의 시각도 포함하므로, 광고가 가장 최신이면
     * sitemap `lastmod`가 실제 노출 기사보다 앞설 수 있다. 받아들이는 이유: lastmod는
     * 힌트일 뿐이고 어긋나도 해가 없으며(크롤러가 한 번 더 들를 뿐), 거르려면 정규식을
     * SQL로 내리거나 행을 받아 와야 해서 이 집계를 둔 목적(전송량 절감)과 충돌한다.
     */
    async listLatestPublishedAt(
        sentinels: readonly string[]
    ): Promise<Map<string, Date>> {
        if (sentinels.length === 0) return new Map();

        const rows = await withRetry(
            () =>
                this.db
                    .select({
                        symbol: marketNews.symbol,
                        latest: max(marketNews.publishedAt),
                    })
                    .from(marketNews)
                    .where(inArray(marketNews.symbol, [...sentinels]))
                    .groupBy(marketNews.symbol),
            DB_TRANSIENT_RETRY
        );

        return new Map(
            rows.flatMap(row =>
                row.latest === null ? [] : [[row.symbol, row.latest] as const]
            )
        );
    }

    /**
     * 이 창에서 이미 분석된 기사 id만 읽는다 — 필터를 SQL로 내려 id만 오게 한다
     * (종목 뉴스 `listAnalyzedIds`와 대칭).
     */
    async listAnalyzedIds(
        sentinel: string,
        sinceMs: number
    ): Promise<Set<string>> {
        const cutoff = new Date(Date.now() - sinceMs);

        const rows = await withRetry(
            () =>
                this.db
                    .select({ id: marketNews.id })
                    .from(marketNews)
                    .where(
                        and(
                            inBucketWindow(sentinel, cutoff),
                            isNotNull(marketNews.analyzedAt)
                        )
                    ),
            DB_TRANSIENT_RETRY
        );

        return new Set(rows.map(row => row.id));
    }
}

/**
 * 카드 표시용 목록(`React.cache`로 한 요청 안에서 메모이즈).
 *
 * 같은 렌더 트리·같은 Server Action 호출 안의 동시 호출을 합친다. 요청 간 캐싱은
 * 페이지 레이어(`staticSymbolCache` / `unstable_cache`)가 맡는다. 창은
 * `MARKET_NEWS_LOOKBACK_MS`(7일).
 *
 * `getMarketNewsList`와의 차이는 `symbol`/`analyzedAt` 유무뿐이다 — 둘 다 본문
 * (`body_en`)을 읽지 않는다(`toMarketNewsRow` 참조).
 */
export const getMarketNewsCards = cache(
    async (sentinel: string, locale: Locale): Promise<MarketNewsCardItem[]> => {
        const { db } = getDatabaseClient();
        return new DrizzleMarketNewsRepository(db).listCardsByCategory(
            sentinel,
            MARKET_NEWS_LOOKBACK_MS,
            locale
        );
    }
);

/**
 * 다이제스트 입력·집계·sitemap용 센티널 버킷 목록(`React.cache`로 한 요청 안에서
 * 메모이즈). 창은 `MARKET_NEWS_LOOKBACK_MS`(7일).
 */
export const getMarketNewsList = cache(
    async (sentinel: string): Promise<MarketNewsRow[]> => {
        const { db } = getDatabaseClient();
        return new DrizzleMarketNewsRepository(db).listByCategory(
            sentinel,
            MARKET_NEWS_LOOKBACK_MS
        );
    }
);
