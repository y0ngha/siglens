import type { ModelId, Timeframe } from '@y0ngha/siglens-core';
import { runOverallAnalysisAction } from '@/entities/analysis/actions/runOverallAnalysisAction';
import { tryAcquireReanalyzeCooldown } from '@/entities/analysis/actions/tryAcquireReanalyzeCooldown';
import { loadOverallPromptInputs } from '@/entities/analysis/server/overallPromptInputs';
import { resolveMarketProfile } from '@/entities/ticker/lib/resolveMarketProfile';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import type { Locale } from '@/shared/i18n/locales';
import { shouldAttemptReanalyze } from '../generationQuota';
import { releaseCooldownQuietly } from './releaseCooldown';
import type { DispatchParams, DispatchQuotaContext } from './types';

/**
 * `overall` 종류의 `DISPATCH` 핸들러. technical과 같은 규칙으로 재분석 의도를 쿨다운 획득으로
 * 판정한다 — 키 namespace를 분리해(`<tf>:overall`) 기술적 분석 재분석이 종합 분석 재분석을 막지 않게 한다.
 *
 * 쿨다운 중이면 `reanalyze_cooldown` 봉투를 돌려주고, 분석이 실패하면 획득한 쿨다운을 되돌린다.
 * 결과는 이력으로 저장하지 않는다: `OverallAnalysisResponse`에는 trend/riskLevel이 없어 저장해도
 * `toPriorAnalysis`가 전부 버리고 사문 행과 프롬프트 블롭만 남는다. 이 축이 참고하는 이력은 technical 쪽이다.
 */
export async function runOverallDispatch(
    params: DispatchParams,
    signal: AbortSignal | undefined,
    locale: Locale,
    quota: DispatchQuotaContext
): Promise<unknown> {
    const symbol = params.symbol as string;
    const timeframe = params.timeframe as Timeframe;
    const cooldownTimeframe = `${timeframe}:overall` as Timeframe;

    const cooldown = shouldAttemptReanalyze(params.reanalyze, quota.rateLimited)
        ? await tryAcquireReanalyzeCooldown(symbol, cooldownTimeframe)
        : null;
    if (cooldown !== null && !cooldown.ok) {
        return {
            status: 'reanalyze_cooldown' as const,
            remainingMs: cooldown.remainingMs,
        };
    }

    const inputs = await loadOverallPromptInputs({
        symbol,
        timeframe,
        // `runOverallAnalysisAction`이 technical 축에 넘기는 것과 같은 프로필에서 만든 세션.
        session: sessionSpecFor(await resolveMarketProfile(symbol)),
    });

    return runOverallAnalysisAction(
        symbol,
        params.companyName as string,
        timeframe,
        params.modelId as ModelId,
        locale,
        {
            force: cooldown?.ok === true,
            reasoning: params.reasoning as boolean | undefined,
            priorAnalyses: inputs.overallPriorAnalyses,
            technicalPriorAnalyses: inputs.technicalPriorAnalyses,
            marketEvents: inputs.marketEvents,
            freshMarketEvents: inputs.freshMarketEvents,
            cacheOnly: quota.cacheOnly,
            onPromptAssembled: quota.onPromptAssembled,
        },
        signal
    ).catch(async (err: unknown) => {
        if (cooldown?.ok === true) {
            await releaseCooldownQuietly(
                symbol,
                cooldownTimeframe,
                '[streamAnalysisRoute] overall cooldown release failed:'
            );
        }
        throw err;
    });
}
