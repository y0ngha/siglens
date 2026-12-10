/**
 * `/market/expectations`를 읽는 모든 데이터 캐시의 태그. 5%p 구간이 바뀐 tick만 이 태그를 무효화한다
 * (`api/revalidateMarketExpectations.ts`) — 수집은 한 시간마다지만 화면은 5%p 단위로만 말하므로 구간이
 * 같으면 새로 굽지 않는다.
 */
export const MARKET_EXPECTATIONS_CACHE_TAG = 'market-expectations';
