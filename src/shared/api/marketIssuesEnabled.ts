import { isOptInFlagEnabled } from '@/shared/lib/optInEnvFlag';

/**
 * `MARKET_ISSUES_ENABLED` — `market-pulse`의 주요 이슈 단계(묶기·반응 측정·판정·저장)를 켜는 스위치. **기본 꺼짐**이다.
 * 다른 단계(`MARKET_EXPECTATIONS_ENABLED` 등)와 반대로 `true`/`1`/`on`/`yes`(대소문자 무관)만 켠다.
 *
 * 꺼 두는 이유: 이슈 판정은 카드 분석의 분류(`scope`·`topic`·`eventKey`)가 운영 데이터에 쌓이고, 재생 보고서의 기대 빈도
 * (주 2~5건)가 실제 뉴스로 맞는지 확인된 뒤에 켠다. 켜기 전에도 카드 분류 저장은 항상 돈다(분류는 이 스위치와 무관).
 * 꺼지면 이 단계는 DB·시세를 읽지 않고 건너뛴다. 이미 저장된 이슈는 그대로 두고 퇴장(48시간)도 돌지 않는다.
 */
export function isMarketIssuesEnabled(): boolean {
    return isOptInFlagEnabled(process.env.MARKET_ISSUES_ENABLED);
}

/**
 * `MARKET_ISSUES_KR_ENABLED` — 한국 시장 주요 이슈(코스피·코스닥·원달러 반응, 금통위 같은 예정 일정)를 켜는 스위치. **기본 꺼짐**이다.
 * 켜면 `market-pulse`가 한국 뉴스(`__NEWS_KR__`)를 15분마다 적재·보강하고(`seo-prewarm`은 그 카테고리 적재를 놓는다) 한국 묶음을
 * 판정·브리프·퇴장한다. 미국 단계(`MARKET_ISSUES_ENABLED`)가 꺼져 있으면 함께 꺼진다 — 이 스위치는 그 위에 얹는 추가 시장이다.
 * 꺼진 동안은 미국 단계·뉴스 적재 소유가 이전과 똑같다.
 */
export function isMarketIssuesKrEnabled(): boolean {
    if (!isMarketIssuesEnabled()) return false;
    return isOptInFlagEnabled(process.env.MARKET_ISSUES_KR_ENABLED);
}
