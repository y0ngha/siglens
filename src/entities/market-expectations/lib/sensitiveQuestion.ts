/**
 * 화면에 올리지 않을 질문의 낱말. 지정학 시장에는 폭력·인명 사건을 확률로 묻는 질문이 섞여 있는데, 그 확률을 "시장 기대"로
 * 보이는 것은 정보보다 해가 크다. 이슈 이음(`issueOddsMatch`)이 1차 방어선이고 이 목록은 2차 안전망이다 — 이음이 없어도,
 * 이음이 잘못 맞아도 이 낱말이 들어간 질문은 사건 구역과 이슈 이음 어디에도 오르지 않는다.
 *
 * 보수적으로 적었다: 낱말 하나가 아니라 폭력을 뜻하는 구(`nuclear strike`)나 어근(`assassinat`)만 잡아, 평범한 질문
 * (`nuclear energy deal`)을 막지 않는다. 영어 질문 문장에만 적용한다(출처가 준 원문이 영어다).
 */
const SENSITIVE_PATTERNS: readonly RegExp[] = [
    /\bassassinat/i,
    /\bkill(?:ed|ing|s)?\b/i,
    /\bmurder/i,
    /\bdie[sd]?\b/i,
    /\bdeath of\b/i,
    /\bnuclear (?:strike|attack|weapon|bomb|detonation|war|test|launch|missile)/i,
    /\b(?:nuke|nukes|nuked|atomic bomb)\b/i,
    /\binva(?:de|des|ded|sion)\b/i,
    /\b(?:military|air|missile|drone|terror(?:ist)?) (?:strike|attack|assault)/i,
    /\bterror(?:ism|ist|ists)?\b/i,
    /\bgenocide\b/i,
    /\bwar crimes?\b/i,
    /\bbomb(?:ing|ed|s)?\b/i,
    /\bcoup\b/i,
    /\bmassacre\b/i,
    /\bhostages?\b/i,
];

/** 폭력·인명 사건을 묻는 질문인가. 비어 있거나 모르면 `false`. */
export function isSensitiveQuestion(question: string | null): boolean {
    return (
        question !== null &&
        SENSITIVE_PATTERNS.some(pattern => pattern.test(question))
    );
}
