import 'server-only';
import type {
    MarketEvent,
    NewsCategory,
    NewsImpact,
    NewsSentiment,
} from '@y0ngha/siglens-core';
import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import { DB_TRANSIENT_RETRY } from '@/shared/db/isTransientDbError';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { news } from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';
import { withRetry } from '@/shared/lib/withRetry';
import type { CacheKeyedMarketEventsInput } from './lib/marketEventsLookback';

/**
 * 프롬프트에 실을 수 있는 영향도.
 *
 * core의 `selectMarketEvents`가 같은 기준으로 한 번 더 거르지만, 여기서 먼저
 * 좁히는 편이 싸다 — 운영 데이터에서 `negligible`이 60.8%, `low`가 13.5%라
 * 읽어 오지 않는 것만으로 대부분이 빠진다.
 */
const QUALIFYING_IMPACTS: NewsImpact[] = ['high', 'medium'];

/**
 * `category` / `sentiment` / `impact`의 허용 값 집합.
 *
 * `typeof === 'string'`만으로는 부족하다. 이 컬럼들은 몇 달 전 파이프라인이 쓴
 * 값일 수 있고, core 유니온에 없는 문자열이 들어 있으면 캐스트로는 걸러지지
 * 않은 채 **프롬프트에 사실처럼 주입된다.** `analysisHistoryRepository`의
 * `isTrend` / `isRiskLevel`이 같은 이유로 존재한다.
 */
const CATEGORIES: ReadonlySet<string> = new Set<NewsCategory>([
    'earnings',
    'm_and_a',
    'guidance',
    'regulation',
    'macro',
    'product',
    'other',
]);
const SENTIMENTS: ReadonlySet<string> = new Set<NewsSentiment>([
    'bullish',
    'neutral',
    'bearish',
]);
const IMPACTS: ReadonlySet<string> = new Set<NewsImpact>([
    'high',
    'medium',
    'low',
    'negligible',
]);

const isCategory = (value: unknown): value is NewsCategory =>
    typeof value === 'string' && CATEGORIES.has(value);
const isSentiment = (value: unknown): value is NewsSentiment =>
    typeof value === 'string' && SENTIMENTS.has(value);
const isImpact = (value: unknown): value is NewsImpact =>
    typeof value === 'string' && IMPACTS.has(value);

/** {@link findMarketEventsForPrompt} 입력. */
export interface FindMarketEventsInput {
    symbol: string;
    /** 조회 하한(포함). */
    from: Date;
    /** 조회 상한(포함). 발행 시각에 건다. */
    to: Date;
}

/** 원제목(`title_en`, 원문 언어 그대로). 길이 자르기와 방어는 core가 한다. */
function headlineOf(title: string): Pick<MarketEvent, 'headline'> {
    const headline = title.trim();
    return headline === '' ? {} : { headline };
}

/** 읽은 이벤트와, 캐시 키에 접을지 정하는 분류 시각. */
interface ClassifiedMarketEvent {
    event: MarketEvent;
    analyzedAt: Date | null;
}

/**
 * 구간에 발행된 고영향 뉴스를 core의 `MarketEvent`로 투영해 최신순으로 읽는다.
 *
 * **본문과 요약을 읽지 않는다.** 프롬프트에 실리는 것은 분류와 원제목 한 줄뿐이고 기사 텍스트는
 * news / overall 축의 몫이다. 컬럼을 명시적으로 나열하는 것도 그래서다 —
 * `SELECT *`면 `body_en` / `summary_ko`가 딸려 와 요청마다 수십 KB를 낭비한다.
 *
 * **best-effort다.** 뉴스를 못 읽는다고 분석이 실패하면 안 되므로 모든 에러를
 * 흡수하고 빈 배열을 돌려준다 — 이벤트가 없으면 core가 섹션을 생략하고 캐시
 * 키도 이 기능 도입 전과 같아진다(`findRecentForPrompt`와 같은 계약).
 *
 * 인덱스: `news_symbol_published_at_idx`.
 */
async function readClassifiedMarketEvents(
    db: SiglensDatabase,
    input: FindMarketEventsInput
): Promise<ClassifiedMarketEvent[]> {
    try {
        const rows = await withRetry(
            () =>
                db
                    .select({
                        publishedAt: news.publishedAt,
                        category: news.category,
                        sentiment: news.sentiment,
                        impact: news.priceImpact,
                        headline: news.titleEn,
                        analyzedAt: news.analyzedAt,
                    })
                    .from(news)
                    .where(
                        and(
                            eq(news.symbol, input.symbol),
                            gte(news.publishedAt, input.from),
                            lte(news.publishedAt, input.to),
                            inArray(news.priceImpact, QUALIFYING_IMPACTS)
                        )
                    )
                    .orderBy(desc(news.publishedAt)),
            DB_TRANSIENT_RETRY
        );

        return rows.flatMap(row =>
            isCategory(row.category) &&
            isSentiment(row.sentiment) &&
            isImpact(row.impact)
                ? [
                      {
                          event: {
                              publishedAt: row.publishedAt,
                              category: row.category,
                              sentiment: row.sentiment,
                              impact: row.impact,
                              ...headlineOf(row.headline),
                          },
                          analyzedAt: row.analyzedAt,
                      },
                  ]
                : []
        );
    } catch (err) {
        console.error(
            '[marketEventsRepository] read failed:',
            redactDbErrorForLog(err)
        );
        return [];
    }
}

/** 구간의 고영향 뉴스 전부. 캐시 키가 없는 경로(에이전트 도구의 눌림목 주석)가 쓴다. */
export async function findMarketEventsForPrompt(
    db: SiglensDatabase,
    input: FindMarketEventsInput
): Promise<MarketEvent[]> {
    const rows = await readClassifiedMarketEvents(db, input);
    return rows.map(row => row.event);
}

/** core 분석에 넘기는 두 이벤트 묶음. 이름은 core 옵션과 같다. */
export interface PromptMarketEvents {
    /** 캐시 키에 접히는 묶음. 한 캐시 창 안에서 고정이다. */
    marketEvents: MarketEvent[];
    /** 프롬프트에만 실리는 나머지(창이 시작된 뒤 발행됐거나 분류된 기사). */
    freshMarketEvents: MarketEvent[];
}

/**
 * core 분석이 쓰는 이벤트를 조회 하한부터 `now`까지 **한 번** 읽어, 캐시 키에 접히는 것과 렌더에만 쓰는 것으로 나눈다.
 *
 * - `marketEvents`: 창 시작(`to`)까지 발행되고 `classifiedBy`까지 분류된 기사(분류 시각이 비었으면 오래전에 분류된
 *   것으로 보고 넣는다). core는 이 집합을 캐시 키에 접는다. 창 안에서 늦게 적재되거나 분류된 기사(뉴스 탭의 온디맨드
 *   적재, 프리웜이 technical 뒤에 돌리는 news)가 여기 들어오면 같은 창에서 분석을 다시 만든다. 카드 분석은 기사당 한
 *   번만 찍히므로 한 기사가 창 중간에 빠지는 일도 없다.
 * - `freshMarketEvents`: 나머지 전부. 장중 기사와 주말·휴장일 기사가 여기 든다. core는 키에 접지 않으므로 분석을 실제로
 *   만드는 요청만 그 시점까지의 뉴스를 싣는다. **이 묶음을 `marketEvents`로 옮기지 않는다** — 새 기사마다 키가 바뀐다.
 */
export async function findPromptMarketEvents(
    db: SiglensDatabase,
    input: CacheKeyedMarketEventsInput,
    now: Date
): Promise<PromptMarketEvents> {
    const { symbol, from, to, classifiedBy } = input;
    const rows = await readClassifiedMarketEvents(db, {
        symbol,
        from,
        to: now,
    });
    const isKeyed = ({ event, analyzedAt }: ClassifiedMarketEvent): boolean =>
        event.publishedAt.getTime() <= to.getTime() &&
        (analyzedAt === null || analyzedAt.getTime() <= classifiedBy.getTime());
    return {
        marketEvents: rows.filter(isKeyed).map(row => row.event),
        freshMarketEvents: rows
            .filter(row => !isKeyed(row))
            .map(row => row.event),
    };
}
