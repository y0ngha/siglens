import 'server-only';
import type { AnalysisMarketContext, AssetClass } from '@y0ngha/siglens-core';
import { resolveAnalysisMarketContext } from '@/entities/market-expectations/api/resolveAnalysisMarketContext';
import { resolveMarketProfileStatic } from '@/entities/ticker/lib/resolveMarketProfileStatic';
import { isAnalysisMarketContextEnabled } from '@/shared/api/analysisMarketContextEnabled';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';

/** core `peekAnalysisCache`·`peekOverallAnalysisCache` 옵션 중 시장 기대 맥락에 관한 부분. */
export interface PeekMarketOptions {
    readonly marketContext?: AnalysisMarketContext;
    readonly assetClass?: AssetClass;
}

/**
 * peek(읽기 전용)이 writer와 같은 캐시 키(`:mctx=`)를 맞히도록 writer가 쓴 시장 기대 맥락을 같은 입구
 * (`resolveAnalysisMarketContext`)로 다시 만든다. 스위치가 꺼져 있거나 맥락을 못 만들면 빈 객체라 옵션이 모두 생략되고,
 * peek 키는 이 기능이 없을 때와 같다(실패해도 peek을 막지 않는다 — `resolveAnalysisMarketContext`가 삼킨다).
 *
 * `now`는 넘기지 않아 writer와 같이 실제 시각을 쓴다. 입력은 writer와 같다(주식의 옵션 내재 변동폭은 맥락에 싣지 않는다 — 옵션 축이
 * 이미 말한다). 맥락의 일정 창은 core가 UTC 날짜에 고정하고, FOMC 선물 경로만 결정 시각(`fomcDecisionInstant`)과 `now`를
 * 비교한다. 그래서 writer와 peek이 결정 시각을 사이에 두고 갈리는 드문 순간(그리고 UTC 자정 직전·직후)에는 peek이 한 번 미스로
 * 보이다가 다음 writer가 쓰면 맞는다.
 *
 * @param marketProfile - 호출부가 이미 풀었으면 넘긴다. 없으면 24시간 캐시된 프로필을 읽는다(스위치가 꺼져 있으면 읽지 않는다).
 */
export async function resolvePeekMarketOptions(
    symbol: string,
    marketProfile?: MarketProfileId
): Promise<PeekMarketOptions> {
    if (!isAnalysisMarketContextEnabled()) return {};
    try {
        const profile =
            marketProfile ?? (await resolveMarketProfileStatic(symbol));
        const { assetClass } = getDescriptor(profile);
        const marketContext = await resolveAnalysisMarketContext({
            assetClass,
            symbol,
        });
        return marketContext === undefined ? {} : { marketContext, assetClass };
    } catch (error) {
        console.warn(
            '[peek-market-options] omitted, resolve failed:',
            redactDbErrorForLog(error)
        );
        return {};
    }
}
