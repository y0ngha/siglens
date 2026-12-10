import { isDefaultOnFlagEnabled } from '@/shared/lib/defaultOnEnvFlag';

/**
 * `MARKET_WRAP_MAIL_ENABLED` — 아침 미국 증시 마감 요약 메일(`market_wrap` 항목)을 한 번에 끄는 스위치. 비우면 켜짐이고
 * `false`/`0`/`off`/`no`만 끈다(`isDefaultOnFlagEnabled`). 꺼지면 알림 메일 패스는 마감 글을 읽지 않고 그 섹션 없이
 * 나머지 항목만 보낸다.
 */
export function isMarketWrapMailEnabled(): boolean {
    return isDefaultOnFlagEnabled(process.env.MARKET_WRAP_MAIL_ENABLED);
}

/**
 * 아침 시장 요약 메일이 열리는 시각(`MARKET_WRAP_MAIL_POLICY_EFFECTIVE_AT`, 날짜·시각 문자열). 개인정보처리방침이 이
 * 항목(수집·보유·위탁)을 적은 버전의 시행일과 같게 둔다. 비어 있거나 읽을 수 없으면 `null`이다.
 */
function marketWrapMailEffectiveAt(): number | null {
    const raw = process.env.MARKET_WRAP_MAIL_POLICY_EFFECTIVE_AT?.trim();
    if (raw === undefined || raw === '') return null;
    const time = Date.parse(raw);
    return Number.isNaN(time) ? null : time;
}

/**
 * 아침 시장 요약 메일을 받을 수 있게 열렸는가. **닫힘이 기본**이다: 값이 없거나 읽을 수 없거나 미래면 닫힌다 —
 * 방침 개정 전에 새 항목을 신청받거나 보내지 않으려는 문(gate)이라, 설정이 잘못되면 열리지 않는 쪽으로 실패한다.
 * 발송기(`collectAlertSources`)와 신청 흐름(`confirmMailAlertFlow`·`addMailAlertTopicFlow`, `createMailAlertDeps`의
 * `marketWrapOpen`)이 같은 이 함수를 본다. 신청 화면의 선택지 노출은 별도로 정한다.
 */
export function isMarketWrapMailOpen(now: Date): boolean {
    const effectiveAt = marketWrapMailEffectiveAt();
    return effectiveAt !== null && now.getTime() >= effectiveAt;
}
