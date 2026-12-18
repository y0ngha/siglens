import { PRIVACY_POLICY_V18_EFFECTIVE_AT } from './privacyPolicyV18';
import { MS_PER_HOUR, MS_PER_MINUTE } from './time';

/**
 * 비회원이 같은 브라우저에서 마지막 대화를 다시 보는 기능을 시작하는 시각 — 방침 v18 시행일. 코드 상수라 방침보다
 * 먼저 켜질 수 없다(브라우저에 대화 키를 남기는 일도 이 시각 전에는 하지 않는다).
 */
export const GUEST_CHAT_RESUME_EFFECTIVE_AT = PRIVACY_POLICY_V18_EFFECTIVE_AT;

/** 마지막으로 쓴 뒤 이만큼 지난 비회원 대화는 다시 열지 않고 새 화면으로 시작한다. 방침 v18이 같은 시간을 적는다. */
export const GUEST_CHAT_RESUME_WINDOW_MS = 24 * MS_PER_HOUR;

/**
 * 끊긴 답을 기다리는 최대 시간. 턴 락(720초: 턴 상한 600초 + 여유)보다 짧지 않게 잡는다 — 이보다 늦게 끝나는 턴은 없다.
 */
export const AGENT_RESUME_WAIT_MS = 12 * MS_PER_MINUTE;

/** 끊긴 답을 기다리는 동안 저장본을 다시 읽는 간격. */
export const AGENT_RESUME_POLL_MS = 3_000;

/** `now`(ms)에 비회원 대화 다시 보기가 켜져 있는가(방침 v18 시행 뒤). */
export function isGuestChatResumeEffective(now: number): boolean {
    return now >= Date.parse(GUEST_CHAT_RESUME_EFFECTIVE_AT);
}
