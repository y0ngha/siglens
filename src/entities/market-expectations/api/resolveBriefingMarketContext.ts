import 'server-only';
import { resolveAnalysisMarketContext } from '@/entities/market-expectations/api/resolveAnalysisMarketContext';
import type { BriefingMarketContextOption } from '@/shared/lib/types';

/**
 * 브리핑 호출부가 부르는 입구. 스위치(`ANALYSIS_MARKET_CONTEXT_ENABLED`)가 꺼져 있거나 읽기가 실패하면 `{}`다 — 키 `marketContext`가
 * 아예 없어서 프롬프트와 캐시 키가 이 기능이 없을 때와 같다(`resolveAnalysisMarketContext`가 그 둘을 `undefined`로 접는다).
 * 브리핑은 종목이 아니라 시장 전체라 자산 종류는 주식, 종목은 없다.
 */
export async function resolveBriefingMarketContext(
    now: Date = new Date()
): Promise<BriefingMarketContextOption> {
    const marketContext = await resolveAnalysisMarketContext({
        assetClass: 'equity',
        now,
    });
    return marketContext === undefined ? {} : { marketContext };
}
