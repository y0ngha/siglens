import { SECONDS_PER_DAY, SECONDS_PER_HOUR } from '@/shared/config/time';
import { isMailAlertLaunched } from './mailAlertConstants';

/** 구독자당 살아 있는 가격대 알림 상한. 저장·남용 상한이지 등급 정책이 아니라서 모든 등급이 같다. */
export const PRICE_ALERT_MAX_ACTIVE = 10;

/**
 * 알림 유효 기간(일). 카드·설정 화면·개인정보처리방침의 "30일"과 같은 값이다. 만료일(`expiresOn`)은 만든 날로부터
 * 이만큼 뒤 날짜의 마지막 마감 세션 — 종가를 판정하는 마지막 세션이다(`priceAlertExpiry.ts`).
 */
export const PRICE_ALERT_TTL_DAYS = 30;

/** 알린 뒤 설정 화면 기록으로 남기는 기간(일). 개인정보처리방침의 보존 문구와 같은 값이어야 한다. */
export const PRICE_ALERT_FIRED_RETENTION_DAYS = 30;

/** 서명된 제안 토큰의 수명(초). 이 안에 만들기 버튼을 눌러야 한다. */
export const PRICE_ALERT_PROPOSAL_TTL_SECONDS = SECONDS_PER_DAY;

/** 남용 방지 한도. 키에는 IP 해시만 담긴다. */
export const PRICE_ALERT_RATE_LIMIT = {
    /** IP(해시)당 알림 만들기. */
    createPerIp: { limit: 20, windowSeconds: SECONDS_PER_HOUR },
    /**
     * IP(해시)당 분석 카드 패널의 옵션 읽기. 패널을 여는 것마다 한 번 쓰므로 만들기보다 훨씬 자주 불린다 — 한 사람이 종목을 옮겨
     * 가며 열어도, 회사·학교처럼 한 IP를 여럿이 써도 막히지 않게 만들기 한도(20)의 6배로 둔다. 읽기는 아무것도 저장하지 않아
     * 남용의 값은 시세 조회뿐이고, 만들기는 따로 만들기 한도가 막는다.
     */
    optionsPerIp: { limit: 120, windowSeconds: SECONDS_PER_HOUR },
} as const;

/** 직접 말한 가격이 시세의 ×0.5~×2 밖이면 오타·오해로 보고 거절한다. */
export const PRICE_ALERT_LEVEL_BAND = { min: 0.5, max: 2 } as const;

/**
 * 알림을 만든 기준 세션(`startsAfterSession`)의 종가를 지금 읽은 일봉에서 찾아 만들 때의 가격과 견줘 ×0.6~×1.67
 * (≈ 1/0.6) 밖이면 분할·재상장으로 가격 기준이 달라진 것으로 보고 알림을 끝낸다. 봉은 분할이 소급 반영되지만
 * 저장된 가격대는 반영되지 않아 그대로 비교하면 엉뚱한 알림이 나간다. 같은 날의 종가를 견주므로 분할 뒤의
 * 실제 급등락은 걸리지 않는다.
 */
export const PRICE_ALERT_SCALE_GUARD = { min: 0.6, max: 1.67 } as const;

/** 공개 스위치. 알림 메일이 켜져 있어야 하므로 공개 판정은 `isPriceAlertLaunched()`로 한다. */
export const PRICE_ALERT_LAUNCHED = true;

export function isPriceAlertLaunched(): boolean {
    return PRICE_ALERT_LAUNCHED && isMailAlertLaunched();
}
