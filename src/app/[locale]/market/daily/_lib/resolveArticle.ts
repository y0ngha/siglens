import { notFound } from 'next/navigation';
import {
    loadMarketArticleStatic,
    loadMarketPreopenArticleStatic,
    type MarketArticleLoad,
} from '@/entities/market-article/api/marketArticleStaticCache';
import { parseArticleDateParam } from '@/entities/market-article/lib/articlePaths';
import type {
    MarketArticleRecord,
    PreopenArticleRecord,
} from '@/entities/market-article/model';

export type ResolvedArticleOf<Article> =
    | { readonly kind: 'found'; readonly article: Article }
    /** 읽지 못했다(DB 오류·마이그레이션 전·오프라인 빌드). 404가 아니다 — 글이 있을 수 있다. */
    | { readonly kind: 'degraded'; readonly sessionDate: string };

export type ResolvedArticle = ResolvedArticleOf<MarketArticleRecord>;
export type ResolvedPreopenArticle = ResolvedArticleOf<PreopenArticleRecord>;

/**
 * 경로의 날짜로 글을 찾는다. `generateMetadata`와 페이지가 **같은 판정**을 보도록 한 곳에 둔다.
 *
 * - 날짜 조각은 **DB를 읽기 전에** 검증한다(`parseArticleDateParam`: 달력·미래·가장 이른 날짜). 추측한 주소가 DB 읽기로
 *   번지지 않는다.
 * - 잘못된 날짜, 없는 글, `failed` 글은 `notFound()`다. 빈 화면 200은 없다(spec §14-2).
 * - 읽기 실패는 `degraded`다 — 일시적인 DB 오류가 24시간 동안 404로 굳지 않게 한다.
 *
 * 읽기는 `react.cache`로 감싼 정적 캐시라 한 요청 안에서 두 번 불러도 DB를 한 번만 친다.
 */
export async function resolveArticle(
    dateParam: string
): Promise<ResolvedArticle> {
    return resolveWith(dateParam, loadMarketArticleStatic);
}

/** 장 시작 전 글(`/market/daily/us/[date]/preopen`)용 `resolveArticle`. 판정은 같다. */
export async function resolvePreopenArticle(
    dateParam: string
): Promise<ResolvedPreopenArticle> {
    return resolveWith(dateParam, loadMarketPreopenArticleStatic);
}

async function resolveWith<Article extends { status: string }>(
    dateParam: string,
    load: (sessionDate: string) => Promise<MarketArticleLoad<Article>>
): Promise<ResolvedArticleOf<Article>> {
    const sessionDate = parseArticleDateParam(dateParam, new Date());
    if (sessionDate === null) notFound();
    const loaded = await load(sessionDate);
    if (loaded.status === 'missing') notFound();
    if (loaded.status === 'degraded') return { kind: 'degraded', sessionDate };
    if (loaded.value.status === 'failed') notFound();
    return { kind: 'found', article: loaded.value };
}
