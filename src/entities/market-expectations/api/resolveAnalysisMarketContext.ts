import 'server-only';
import type { AnalysisMarketContext } from '@y0ngha/siglens-core';
import {
    buildAnalysisMarketContext,
    type BuildAnalysisMarketContextParams,
} from '@/entities/market-expectations/api/buildAnalysisMarketContext';
import { narrowToNewsContext } from '@/entities/market-expectations/lib/deriveAnalysisMarketContext';
import { isAnalysisMarketContextEnabled } from '@/shared/api/analysisMarketContextEnabled';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';

/**
 * 분석 호출부가 부르는 입구. 스위치(`ANALYSIS_MARKET_CONTEXT_ENABLED`)가 꺼져 있으면 읽지 않고 `undefined`이고, 읽기가 어떻게
 * 실패해도 `undefined`다 — 시장 기대가 없다고 분석을 실패시키지 않는다. `undefined`면 호출부가 옵션을 생략해 프롬프트와
 * 캐시 키가 이 기능이 없을 때와 같다.
 */
export async function resolveAnalysisMarketContext(
    params: Omit<BuildAnalysisMarketContextParams, 'now'> & { now?: Date }
): Promise<AnalysisMarketContext | undefined> {
    if (!isAnalysisMarketContextEnabled()) return undefined;
    try {
        return await buildAnalysisMarketContext({
            ...params,
            now: params.now ?? new Date(),
        });
    } catch (error) {
        console.warn(
            '[analysis-market-context] omitted, build failed:',
            redactDbErrorForLog(error)
        );
        return undefined;
    }
}

/**
 * 뉴스 분석용 맥락 — {@link resolveAnalysisMarketContext}의 결과에서 기사가 다룰 만한 가까운 일정만 남긴다
 * (`narrowToNewsContext`). 단독 뉴스 분석과 종합 분석의 뉴스 축이 같은 값을 만들어야 같은 캐시 키를 쓴다.
 */
export async function resolveNewsMarketContext(
    params: Omit<BuildAnalysisMarketContextParams, 'now'> & { now?: Date }
): Promise<AnalysisMarketContext | undefined> {
    const now = params.now ?? new Date();
    return narrowToNewsContext(
        await resolveAnalysisMarketContext({ ...params, now }),
        now
    );
}
