import type { NewsItem } from '@y0ngha/siglens-core';
import { toNaverNewsItem } from '@/entities/news-article/lib/toNaverNewsItem';
import { isNaverArticleUrl } from '@/shared/api/naver/naverArticleUrl';
import type { NaverNewsItem } from '@/shared/api/naver/naverSearch';
import type { MarketNewsItem } from './marketNewsClientPort';

/**
 * 네이버 기사 페이지(`link`)가 있으면 분석 직전에 본문을 읽을 수 있게 주소를 붙인다. 저장 주소(`url`)는 원문 링크를
 * 앞세우므로 네이버 페이지 주소는 여기서만 남는다.
 */
function withArticleBodyUrl(
    raw: NaverNewsItem,
    item: NewsItem | null
): (NewsItem & { articleBodyUrl?: string }) | null {
    // Stryker disable next-line ConditionalExpression: 결과가 같음 — 정규화하지 못한 기사는 발행 시각이 없어 아래 lookback 필터가 버린다
    if (item === null || !isNaverArticleUrl(raw.link)) return item;
    return { ...item, articleBodyUrl: raw.link };
}

/**
 * 질의별 네이버 결과를 하나의 시장 피드로 합친다 — 정규화 불가·lookback 밖 기사를
 * 버리고, URL 해시(id) 기준으로 중복을 걷어낸 뒤 최신순으로 정렬한다.
 *
 * 같은 기사가 `코스피`·`국내 증시` 양쪽에 잡히는 것이 정상이다. 앞선 질의의 기사가
 * 이긴다(삽입 순서 보존). 네이버는 기사에 붙은 종목코드를 주지 않고 추정으로 채우면
 * 무관한 종목 페이지에 기사가 걸리므로 `tickers`는 항상 비운다.
 */
export function mergeNaverNewsBatches(
    batches: readonly (readonly NaverNewsItem[])[],
    sentinel: string,
    cutoff: Date
): MarketNewsItem[] {
    return batches
        .flat()
        .map(raw => withArticleBodyUrl(raw, toNaverNewsItem(raw, sentinel)))
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .filter(item => new Date(item.publishedAt) >= cutoff)
        .filter(
            (item, index, items) =>
                items.findIndex(other => other.id === item.id) === index
        )
        .map((item): MarketNewsItem => ({ ...item, tickers: [] }))
        .toSorted((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
