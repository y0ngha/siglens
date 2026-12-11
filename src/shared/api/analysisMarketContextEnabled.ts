/** 플래그를 켜는 값. 그 밖의 값(빈 문자열 포함)과 미설정은 꺼짐이다. */
const TRUTHY_FLAG_VALUES: readonly string[] = ['true', '1', 'on', 'yes'];

/**
 * `ANALYSIS_MARKET_CONTEXT_ENABLED` — 종목 분석(차트·종합·뉴스)의 프롬프트에 시장 기대 블록(다음 FOMC·지표 확률,
 * 옵션 내재 변동폭; 코인 DVOL·펀딩비는 `CRYPTO_DERIVS_ENABLED`가 꺼져 있어 들어가지 않는다)을 넣는 스위치. **기본 꺼짐**이다: 켜면 블록이 찍히는 날(분석 창 안에 큰 일정이
 * 있는 날)부터 분석 캐시 키가 바뀌고 본문이 달라지므로, 실모델 A/B와 출시 판단을 거친 뒤에만 켠다.
 *
 * `true`/`1`/`on`/`yes`(대소문자·앞뒤 공백 무관)만 켠다. 요청마다 읽어 런타임 env를 즉시 따른다.
 */
export function isAnalysisMarketContextEnabled(): boolean {
    const value =
        process.env.ANALYSIS_MARKET_CONTEXT_ENABLED?.trim().toLowerCase();
    return value !== undefined && TRUTHY_FLAG_VALUES.includes(value);
}
