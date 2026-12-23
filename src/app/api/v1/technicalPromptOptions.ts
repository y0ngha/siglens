import 'server-only';
import type {
    AnalysisHandoffOptions,
    KrxTickTable,
    Timeframe,
} from '@y0ngha/siglens-core';
import type { ApiKeyPrincipal } from '@/entities/siglens-api-key/model';
import { loadTechnicalAnalysisInputs } from '@/features/agent-tools/server/freshAnalysis/freshAnalysisInputs';
import { getCachedMarketDataProvider } from '@/shared/api/market/getCachedMarketDataProvider';
import { benchmarkFor } from '@/shared/config/marketProfile/benchmark';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import type { Locale } from '@/shared/i18n/locales';

/** `loadTechnicalPromptOptions`의 입력. 종목 정보는 호출부가 이미 찾아 둔 값이다. */
export interface TechnicalPromptRequest {
    readonly symbol: string;
    readonly timeframe: Timeframe;
    readonly locale: Locale;
    readonly principal: ApiKeyPrincipal;
    readonly profile: MarketProfileId;
    readonly fmpSymbol: string | undefined;
    readonly krxTickTable: KrxTickTable | undefined;
    /** 보유종목 조회 실패 로그의 머리말. */
    readonly logTag: string;
}

/**
 * 기술적 분석의 프롬프트를 정하는 core 옵션을 모은다. 서버가 모델을 부르는 `run_fresh_analysis`와 클라이언트 모델이 쓰는
 * `prepare_analysis`가 같이 써서, 같은 요청이면 두 길이 같은 프롬프트를 받는다. 모델·키·캐시 옵션은 여기 없다.
 */
export async function loadTechnicalPromptOptions(
    request: TechnicalPromptRequest
): Promise<AnalysisHandoffOptions> {
    const { symbol, timeframe, locale, principal, profile, fmpSymbol } =
        request;
    const { session, marketContext, ...history } =
        await loadTechnicalAnalysisInputs({
            symbol,
            timeframe,
            profile,
            fmpSymbol,
            userId: principal.userId,
            tier: principal.tier,
            positionBucketLogTag: `${request.logTag} position bucket resolution failed, degrading to no-bucket:`,
        });
    const { assetClass, priceFormat } = getDescriptor(profile);
    return {
        ...history,
        ...(marketContext === undefined ? {} : { marketContext }),
        marketDataProvider: getCachedMarketDataProvider(session),
        session,
        assetClass,
        currency: priceFormat.currency,
        krxTickTable: request.krxTickTable,
        benchmark: benchmarkFor(profile, symbol),
        tierContext: { userId: principal.userId, tier: principal.tier },
        locale,
    };
}
