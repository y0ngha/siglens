import { notFound } from 'next/navigation';
import { loadMarketArticleStatic } from '@/entities/market-article/api/marketArticleStaticCache';
import { parseArticleDateParam } from '@/entities/market-article/lib/articlePaths';
import type { MarketArticleRecord } from '@/entities/market-article/model';

export type ResolvedArticle =
    | { readonly kind: 'found'; readonly article: MarketArticleRecord }
    /** 읽지 못했다(DB 오류·마이그레이션 전·오프라인 빌드). 404가 아니다 — 글이 있을 수 있다. */
    | { readonly kind: 'degraded'; readonly sessionDate: string };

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
    const sessionDate = parseArticleDateParam(dateParam, new Date());
    if (sessionDate === null) notFound();
    const load = await loadMarketArticleStatic(sessionDate);
    if (load.status === 'missing') notFound();
    if (load.status === 'degraded') return { kind: 'degraded', sessionDate };
    if (load.value.status === 'failed') notFound();
    return { kind: 'found', article: load.value };
}
