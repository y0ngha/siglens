import type { FinancialsSnapshot } from '@y0ngha/siglens-core';

/** annual 조회 기본 limit(5년). 연간 SSR 경로와 `getFinancialsSnapshot` 기본값이 공유한다. */
export const ANNUAL_LIMIT = 5;

/** quarter 조회 limit(8분기 ≈ 2년). quarter Server Action이 사용한다. */
export const QUARTER_LIMIT = 8;

/**
 * statement 3섹션(income/balance/cashFlow)이 모두 비어 있으면 true.
 *
 * `CachedFinancialStatementsProvider`가 FMP 장애를 swallow해 `[]`를 반환하면 정규화
 * 결과도 all-empty가 된다. 호출 측(page RSC / quarter 토글)은 이 값으로 "데이터 없음/
 * 일시 실패"를 판정해 degrade UI로 전환하고 색인을 막는다(scorecard가 전 축 F로
 * 오인 렌더되어 색인되는 것을 방지).
 */
export function isEmptyFinancialsSnapshot(
    snapshot: FinancialsSnapshot
): boolean {
    return (
        snapshot.income.length === 0 &&
        snapshot.balance.length === 0 &&
        snapshot.cashFlow.length === 0
    );
}

/** 색인에 필요한 손익계산서 최소 기간 수. 한 기간뿐이면 추이·전년 대비 비교가 없다. */
export const MIN_INDEXABLE_INCOME_PERIODS = 2;

/**
 * 재무제표 탭을 색인할 만큼 종목 고유 데이터가 있는지(2026-12-18, 사용자 결정).
 *
 * 손익계산서 {@link MIN_INDEXABLE_INCOME_PERIODS}개 기간 이상, 그리고 재무상태표나 현금흐름표 중 하나가
 * 한 기간 이상 있어야 한다. 손익이 한 기간뿐이면 표가 숫자 한 줄이라 추이도 성장 점수도 없고, 손익만
 * 있으면 점수표의 안정성·현금창출력 축이 데이터 없이 그려진다. 그런 페이지는 렌더는 하되 noindex다.
 * `isEmptyFinancialsSnapshot`보다 엄격하다 — 그쪽은 안내 화면으로 바꿀지, 이쪽은 색인할지를 정한다.
 */
export function hasIndexableFinancialStatements(
    snapshot: FinancialsSnapshot
): boolean {
    return (
        snapshot.income.length >= MIN_INDEXABLE_INCOME_PERIODS &&
        (snapshot.balance.length > 0 || snapshot.cashFlow.length > 0)
    );
}
