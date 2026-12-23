import 'server-only';
import type { FundamentalHandoffOptions } from '@y0ngha/siglens-core';
import { fetchQuotePriceForAnalysis } from '@/entities/analysis/server/fetchQuotePriceForAnalysis';
import { withKrValuation } from '@/entities/kr-valuation/server/withKrValuation';
import { getFundamentalDataProvider } from '@/shared/api/fmp/getFundamentalDataProvider';
import { currencyForSymbol } from '@/shared/config/marketProfile/registry';
import type { ClientAnalysisRequest } from './clientAnalysisRequest';

/**
 * 펀더멘털 분석의 프롬프트를 정하는 core 옵션. 사이트의 `runFundamentalAnalysisAction`과 같은 provider·통화·시세를 쓴다.
 * 시세는 지연 getter라 캐시만 읽을 때는 조회하지 않는다.
 */
export function fundamentalPromptOptions({
    symbol,
    locale,
    principal,
}: ClientAnalysisRequest): FundamentalHandoffOptions {
    return {
        symbol,
        locale,
        tier: principal.tier,
        dataProvider: withKrValuation(
            getFundamentalDataProvider(symbol),
            symbol
        ),
        currency: currencyForSymbol(symbol),
        currentPrice: async () =>
            (await fetchQuotePriceForAnalysis(symbol)) ?? null,
    };
}
