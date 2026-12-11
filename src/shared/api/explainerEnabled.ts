/** 플래그를 켜는 값. 그 밖의 값(빈 문자열 포함)과 미설정은 꺼짐이다. */
const TRUTHY_FLAG_VALUES: readonly string[] = ['true', '1', 'on', 'yes'];

/**
 * `EXPLAINER_ENABLED` — `explainer` 크론(이슈 해설 생성, 매시간)을 켜는 스위치. **기본 꺼짐**이다.
 * `true`/`1`/`on`/`yes`(대소문자·앞뒤 공백 무관)만 켠다. 꺼지면 크론은 락만 잡았다 풀고 아무것도 읽거나 부르지 않는다.
 * 이미 붙은 해설은 그대로 보인다. 거시 용어 해설은 이 스위치와 무관하다(일괄 생성 스크립트가 한 번에 쓴다).
 *
 * 꺼 두는 이유: 이슈 해설의 공식 근거 주소가 실제로 받아지는지, 감사 모델 키(`DEEPSEEK_API_KEY`)가 있는지를 운영자가
 * 한 번 확인한 뒤에 켠다. 모델 호출이 비용이고, 글이 사이트에 실리는 기능이라 확인 없이 켜지 않는다.
 */
export function isExplainerEnabled(): boolean {
    const raw = process.env.EXPLAINER_ENABLED?.trim().toLowerCase();
    // Stryker disable next-line ConditionalExpression: 결과가 같음 — `includes(undefined)`도 거짓이다. 이 분기는 `raw`를 문자열로 좁히기 위한 것이다
    if (raw === undefined) return false;
    return TRUTHY_FLAG_VALUES.includes(raw);
}
