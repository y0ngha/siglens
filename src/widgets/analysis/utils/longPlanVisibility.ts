import type { Trend } from '@y0ngha/siglens-core';

/**
 * 화면이 매수 계획의 가격(진입·목표·손절)을 보여 줘도 되는 추세인가 — 약세면 아니다.
 *
 * core 프롬프트는 방향과 무관하게 **매수 계획**만 세운다(관망·회피 판정에도 진입 구간 아래 손절을
 * 둔다). 약세 판단 옆에 진입점·청산점·손절점을 그리면 "지금 사라"는 신호로 읽혀 헤드라인과
 * 모순된다. 그래서 표시 지점(요약 카드의 무효화 기준, 차트 가격선, 매매 전략의 상태 배지·보정 레벨·계획
 * 점검, 복사 리포트의 레벨 줄과 대응 관점)이 모두 이 판정 하나를 거친다.
 *
 * 표시 규칙이라 entity `lib`가 아니라 이 위젯의 `utils`에 둔다(`src/entities/CLAUDE.md#EN-1`). 차트 가격선을
 * 만드는 `views/symbol/hooks/useAnalysisDerivedData`도 여기서 읽는다(views → widgets 방향). 채점·이력·에이전트
 * 도구처럼 값을 **읽는** 경로에는 쓰지 않는다 — 계획 자체는 그대로 있고, 숨기는 것은 화면뿐이다.
 */
export function showsLongPlanLevels(trend: Trend | null | undefined): boolean {
    return trend !== 'bearish';
}
