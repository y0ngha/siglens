/**
 * 개인정보처리방침 v17의 시행 시각. 이 판이 적은 저장·수집을 코드가 시작하는 시각의 단일 출처다: 비회원 대화 저장
 * (`GUEST_CHAT_LOG_EFFECTIVE_AT`). 가드가 방침
 * 원문(`db/seeds/terms/privacy/v17.md`)의 `effectiveDate`와 같은지 묶는다.
 *
 * 2026-12-12 운영자 결정: v17의 시행일(원래 12-17)을 앞당기고, 시행 전이던 v18(종목별 알림 선택)을 v17에 합쳤다. 방침 판을
 * 바꿔 시행일이 달라지면 이 값을 한 곳에서 고친다.
 */
export const PRIVACY_POLICY_V17_EFFECTIVE_AT = '2026-12-12T00:00:00+09:00';
