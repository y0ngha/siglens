import 'server-only';
import {
    runMacroBriefing,
    type EconomySnapshot,
    type RunMacroBriefingResult,
} from '@y0ngha/siglens-core';
import type { GenerationLease } from '@/shared/cache/generationSlot';
import {
    assertBriefingSummary,
    withUsableBriefingCache,
} from '@/shared/cache/usableBriefing';
import type { BriefingMarketContextOption } from '@/shared/lib/types';

/**
 * 거시 브리핑을 만든다. 방문자 경로와 허브 프리웜이 함께 쓴다.
 *
 * `lease`는 `macroBriefingSlot`에서 받은 허락이다. 성공하면 자리를 비우고, 실패하면(요약이 빈 브리핑 포함) 대기로 바꾼 뒤
 * 예외를 그대로 올린다. 남의 진행 중인 생성에 합치는 호출은 `null`이고 자리를 건드리지 않는다.
 */
export async function runUsableMacroBriefing(
    snapshot: EconomySnapshot,
    options: BriefingMarketContextOption & { readonly signal?: AbortSignal },
    lease: GenerationLease | null
): Promise<RunMacroBriefingResult> {
    try {
        const result = await runMacroBriefing(
            snapshot,
            withUsableBriefingCache(options)
        );
        assertBriefingSummary(result.briefing);
        await lease?.complete();
        return result;
    } catch (error) {
        await lease?.fail();
        throw error;
    }
}
