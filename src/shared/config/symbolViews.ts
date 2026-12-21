/**
 * 종목 일자 조회수(`symbol_views_daily`) 보관 일수. 수집 라우트(`/api/presence/symbol`)가 오늘(KST)에서 이만큼 이전보다
 * 오래된 날을 지우고, 방침 §4가 같은 숫자를 적는다(`privacyRetention.test.ts`가 묶는다). 인기 목록 스크립트는 7일만
 * 읽고 나머지는 사후 검수용 여유다. 퍼널 리포트의 아하 도달률은 이보다 먼 날이 든 구간에서 분모가 비어 부푼다.
 */
export const SYMBOL_VIEW_RETENTION_DAYS = 90;
