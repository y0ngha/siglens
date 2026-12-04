/**
 * 문항 목록의 정답 요약을 화면 문장으로 다듬는다.
 *
 * 공개 데이터(`release-*.json`)의 요약 문구는 그대로 두고, 화면에서만 줄표(` — `)를 쌍점으로 바꾼다 —
 * "해석 문항 — 수치 주장은…"처럼 이름과 설명을 줄표로 잇던 문장이 서비스 문구 규칙(줄표 금지)에 어긋났다.
 * `close=237.32` 같은 정답 값 표기는 공개 정답 시트의 형식이라 바꾸지 않는다.
 */
export function displayTruthSummary(summary: string): string {
    return summary.replaceAll(' — ', ': ');
}
