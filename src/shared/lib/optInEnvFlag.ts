/** 플래그를 켜는 값(trim·소문자 비교). 그 밖의 값(빈 문자열 포함)과 미설정은 꺼짐이다. */
const TRUTHY_FLAG_VALUES: readonly string[] = ['true', '1', 'on', 'yes'];

/**
 * **기본 꺼짐** env 플래그의 해석 — `true`/`1`/`on`/`yes`(대소문자·앞뒤 공백 무관)만 켠다.
 * `MARKET_ISSUES_ENABLED`와 같은 규칙이다. 아직 배포 전인 크론(`market-pulse`)의 스위치들이 쓴다.
 */
export function isOptInFlagEnabled(raw: string | undefined): boolean {
    return TRUTHY_FLAG_VALUES.includes(raw?.trim().toLowerCase() ?? '');
}
