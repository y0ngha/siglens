import type { IChartApi } from 'lightweight-charts';

/**
 * 시간축 오른쪽 여백(px)을 적용한다 — 레벨선 제목이 마지막 캔들을 덮지 않게 비우는 폭(`useRightGutter`).
 * 종목 페이지(`useChartSync`)와 답변 안 차트(`useChartRightOffset`)가 같은 방식으로 적용한다.
 *
 * 이 옵션은 시간축을 마지막 봉으로 되돌린다. 지난 봉을 보는 중이면(마지막 봉이 화면 밖) 보던 자리로 다시 옮긴다 — 분석을 기다리며
 * 차트를 밀어 둔 사람의 화면이 분석 도착에 튀지 않게 한다. 마지막 봉이 보이면 되돌려서 이름 자리를 만든다.
 */
export function applyRightOffsetPixels(chart: IChartApi, pixels: number): void {
    const position = chart.timeScale().scrollPosition();
    chart.applyOptions({ timeScale: { rightOffsetPixels: pixels } });
    if (position < 0) chart.timeScale().scrollToPosition(position, false);
}
