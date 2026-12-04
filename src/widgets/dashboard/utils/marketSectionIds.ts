/**
 * `/market`·`/market/kr` 본문 구역의 앵커 id. 페이지 위 구역 칩("지수 / 브리핑 / 신호 종목")과
 * 홈 "오늘의 시장"의 "전체 보기" 링크가 이 id로 해당 구역에 바로 내려간다. 패널과 그 스켈레톤이 같은 id를
 * 달아야 데이터가 늦게 와도 점프가 빗나가지 않는다.
 */
export const MARKET_SECTION_IDS = {
    indices: 'market-indices',
    briefing: 'market-briefing',
    signals: 'market-signals',
} as const;
