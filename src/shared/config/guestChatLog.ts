import { PRIVACY_POLICY_V17_EFFECTIVE_AT } from './privacyPolicyV17';
import { SECONDS_PER_DAY } from './time';

/**
 * 비회원 시그렌즈 AI 대화 저장(`guest_chat_turns`)을 시작하는 시각 — 개인정보처리방침이 이 저장을 적은 판(v17)의
 * 시행일과 같다. 환경 값이 아니라 코드 상수로 둔다: 코드가 방침보다 먼저 켜질 수 없게 한다
 * (`guestChatLogPrivacy.test.ts`가 방침 원문의 시행일과 같은지 묶는다). 방침 판을 바꿔 시행일이 달라지면
 * `privacyPolicyV17.ts`의 값을 고친다(이 상수는 그 값을 그대로 쓴다).
 */
export const GUEST_CHAT_LOG_EFFECTIVE_AT = PRIVACY_POLICY_V17_EFFECTIVE_AT;

/** 비회원 대화 기록 보관 일수. 방침 §4가 같은 숫자를 적고(`privacyRetention.test.ts`가 묶는다) 보존 크론이 지운다. */
export const GUEST_CHAT_LOG_RETENTION_DAYS = 90;

export const GUEST_CHAT_LOG_RETENTION_SECONDS =
    GUEST_CHAT_LOG_RETENTION_DAYS * SECONDS_PER_DAY;
