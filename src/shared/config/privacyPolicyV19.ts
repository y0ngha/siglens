/**
 * 개인정보처리방침 v19의 시행 시각. 이 판이 적은 처리를 코드가 시작하는 시각의 단일 출처다: 분석 결과가 화면에 보인
 * 사실(`analysis_seen`)과 화면 사이 이동 클릭(`path_clicked`)의 기록(`shared/lib/funnel/usageEvents.ts`). 가드가 방침
 * 원문(`db/seeds/terms/privacy/v19.md`)의 `effectiveDate`와 같은지 묶는다. 배포가 이 날짜 뒤로 밀리면 원문의 시행일과
 * 함께 배포 다음 날 00:00 KST로 옮긴다.
 */
export const PRIVACY_POLICY_V19_EFFECTIVE_AT = '2026-12-22T00:00:00+09:00';
