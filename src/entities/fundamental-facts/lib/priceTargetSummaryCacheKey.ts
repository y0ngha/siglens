/**
 * 목표가 요약 정적 캐시의 키. 펀더멘털 화면의 목표가 섹션(`FundamentalSections`)과 사실 블록(`getFundamentalFacts`)이 같은
 * 항목을 읽으므로 한 곳에서 정한다(SERVER.md#DC-2). 두 곳이 다른 키를 쓰면 같은 화면의 두 자리가 서로 다른 값을 보인다.
 * `-v2`는 공급자가 "그 기간에 나온 목표가 없음"을 0으로 채운 평균을 없음으로 읽게 된 뒤의 값만 담는다는 표시다.
 */
export const PRICE_TARGET_SUMMARY_CACHE_KEY = 'fundamental:pt-summary-v2';
