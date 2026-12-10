import type { MarketIssueTopic } from '../model';

/**
 * 시장 기대 페이지(`/market/expectations`)가 같은 주제를 다루는 이슈 주제. 그 페이지의 주제는 정해져 있다(FOMC 금리,
 * CPI와 고용 발표 예상, 채권, 선물 포지션)라 이슈의 내용을 읽어 고르지 않고 주제 표로만 잇는다: 통화정책과 핵심 지표
 * 서프라이즈만 해당한다. 전쟁이나 관세 같은 주제에 엉뚱한 금리 확률을 붙이지 않는다.
 */
const TOPICS_WITH_EXPECTATIONS: ReadonlySet<MarketIssueTopic> = new Set([
    'monetary_policy',
    'macro_surprise',
]);

export function hasRelatedExpectations(topic: MarketIssueTopic): boolean {
    return TOPICS_WITH_EXPECTATIONS.has(topic);
}
