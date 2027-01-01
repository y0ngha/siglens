import 'server-only';
import type {
    MarketSessionSpec,
    PriorAnalysis,
    Timeframe,
} from '@y0ngha/siglens-core';
import type { PromptMarketEvents } from '@/entities/news-article/marketEventsRepository';
import {
    readPriorAnalyses,
    readPromptMarketEvents,
} from './technicalPromptInputs';

/** 종합 분석의 이력·이벤트 입력. */
export interface OverallPromptInputs extends Readonly<PromptMarketEvents> {
    /** core의 technical 축(`technical.priorAnalyses`)에 넘길 이력. 단독 기술적 분석이 읽는 것과 같다. */
    readonly technicalPriorAnalyses: readonly PriorAnalysis[];
    /** 종합 자신의 top-level `priorAnalyses`. 종합의 recency 윈도우로 읽는다. */
    readonly overallPriorAnalyses: readonly PriorAnalysis[];
}

/**
 * 종합 분석의 이력·이벤트 입력을 한 번에 읽는다. 스트림, 에이전트, 공개 API, 프리웜이 모두 이 함수를 쓰고, 읽기 하나하나는 단독
 * 기술적 분석의 로더(`loadTechnicalPromptInputs`)와 같은 함수다. 그래야 종합의 technical 축이 차트 탭의 캐시 키(`:hist=`,
 * `:evt=`)를 맞혀 그 분석을 재사용한다. 상품 종류, 실적 발표일, 시장 기대 맥락은 종합의 다른 축도 쓰므로 실행기와 프리웜이 읽는다.
 *
 * core가 `priorAnalyses`·`marketEvents` 지문을 캐시 키에 접으므로 **무조건, core 호출 전에** 읽는다. 미스 때로 미루면 키 계산과
 * 프롬프트 렌더가 같은 요청에 서로 다른 이력을 본다. 봇 요청도 건너뛰지 않는다 — 봇의 캐시 미스도 사람과 똑같이 생성하므로
 * 건너뛰면 같은 캐시 키에 프롬프트 입력만 다른 두 벌의 본문이 생긴다.
 *
 * 이력은 두 벌을 따로 읽는다 — technical 탭과 종합은 recency 윈도우가 다르다(`ANALYSIS_CACHE_TTL[timeframe]` vs
 * `OVERALL_CACHE_TTL_SECONDS`, `analysisHistoryQuery`의 axis 인자). 한 배열을 두 곳에 흘리면 한쪽은 틀린 창으로 읽은 이력을 갖는다.
 *
 * 단독 기술적 분석의 로더와 다른 점: 읽기가 던지면 이 로더도 던져 종합 분석이 실패한다(그쪽은 없는 것으로 두고 이어 간다).
 * 이력 없이 만든 종합은 생성 비용을 쓰고도 평소 방문자가 읽는 키에 들어가지 않는다. 저장소가 스스로 삼키고 빈 배열로 돌려준 조회
 * 오류는 두 로더 모두 구별하지 못한다.
 */
export async function loadOverallPromptInputs(input: {
    readonly symbol: string;
    readonly timeframe: Timeframe;
    /** `technical.session`으로 core에 넘기는 것과 **같은 값**이어야 한다. 이력 경계와 이벤트 창이 core 캐시 키 경계와 맞는다. */
    readonly session: MarketSessionSpec;
}): Promise<OverallPromptInputs> {
    const read = { ...input, onFailure: 'reject' } as const;
    const [technicalPriorAnalyses, overallPriorAnalyses, events] =
        await Promise.all([
            readPriorAnalyses(read),
            readPriorAnalyses({ ...read, axis: 'overall' }),
            readPromptMarketEvents(read),
        ]);
    return { technicalPriorAnalyses, overallPriorAnalyses, ...events };
}
