import 'server-only';
import {
    runBriefing,
    type MarketBriefingContext,
    type MarketSummaryData,
    type RunBriefingResult,
} from '@y0ngha/siglens-core';
import type { GenerationLease } from '@/shared/cache/generationSlot';
import {
    assertBriefingSummary,
    withUsableBriefingCache,
} from '@/shared/cache/usableBriefing';
import type { DashboardScope } from '@/shared/config/dashboardScope';
import type { BriefingMarketContextOption } from '@/shared/lib/types';
import { writeLatestMarketBriefing } from './latestMarketBriefing';

/**
 * 시장 브리핑을 만들고, 실제로 생성됐으면(`done`) 쿨다운에 막힌 방문자가 받을 마지막 생성본으로 남긴다. 방문자 경로와 허브
 * 프리웜이 함께 쓴다.
 *
 * `lease`는 `marketBriefingSlot`에서 받은 허락이다. 성공하면 쿨다운, 실패하면 대기로 바꾸고 예외를 그대로 올린다. 캐시 hit을
 * 읽으러 왔거나 남의 진행 중인 생성에 합치는 호출은 `null`이고 자리를 건드리지 않는다. 요약이 빈 브리핑도 실패다.
 */
export async function generateMarketBriefing(
    scope: DashboardScope,
    summary: MarketSummaryData,
    context: MarketBriefingContext,
    options: BriefingMarketContextOption & { readonly signal?: AbortSignal },
    lease: GenerationLease | null
): Promise<RunBriefingResult> {
    try {
        const result = await runBriefing(
            summary,
            context,
            withUsableBriefingCache(options)
        );
        assertBriefingSummary(result.briefing);
        if (result.status === 'done') {
            await writeLatestMarketBriefing(scope, {
                briefing: result.briefing,
                generatedAt: result.generatedAt,
            });
        }
        await lease?.complete();
        return result;
    } catch (error) {
        await lease?.fail();
        throw error;
    }
}
