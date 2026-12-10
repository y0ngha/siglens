/**
 * 주요 이슈를 읽는 데이터 캐시의 목록 태그: 활성 이슈 띠(`/news`·홈·`/market`), 사이트맵. 이슈가 공개되거나 내려갈 때
 * 무효화한다. 띠가 놓인 페이지의 ISR HTML도 이 태그가 달린 캐시를 읽었으므로 같이 새로 구워진다.
 */
export const MARKET_ISSUES_CACHE_TAG = 'market-issues';

/** 이슈 한 건의 페이지 태그. 그 이슈의 브리프가 검증될 때 무효화한다. */
export function marketIssueCacheTag(slug: string): string {
    return `market-issue:${slug}`;
}
