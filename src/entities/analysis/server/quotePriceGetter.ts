import 'server-only';
import { fetchQuotePriceForAnalysis } from './fetchQuotePriceForAnalysis';

/**
 * core 펀더멘털 분석의 `currentPrice`에 넘기는 지연 getter. 프롬프트의 가격 기준 줄(목표가 대비 여력)을 채운다. core는 캐시
 * 미스 뒤에만 부르므로 캐시 적중은 시세를 조회하지 않고, 조회에 실패하면 `null`이라 분석을 막지 않는다.
 *
 * 현재가는 캐시 키에 들어가지 않는다. 단독 펀더멘털 분석과 종합 분석의 펀더멘털 축은 같은 캐시 자리를 쓰므로 모두 이
 * 함수로 만든 getter를 넘긴다. 한쪽이 빠뜨리면 그쪽이 먼저 만든 분석이 그 줄 없이 양쪽에 나간다.
 */
export function quotePriceGetter(symbol: string): () => Promise<number | null> {
    return async () => (await fetchQuotePriceForAnalysis(symbol)) ?? null;
}
