'use client';

import { createContext, useContext } from 'react';

/**
 * 차트 분석 패널 위쪽 "한눈에 보기" 카드가 지금 채움 버튼 "가입하고 가격대 보기"를 보이는가
 * (`useConclusionLockedNotice`). `ChartContent`가 정하고, 패널 끝의 다음 행동(`ChartAnalysisNextActions`)이 읽어
 * 그때는 "종합 분석 보기"를 테두리로 물린다 — 한 화면의 채움 버튼은 하나다(DESIGN.md#DS-20).
 *
 * 다음 행동은 `SymbolPageClient`가 미리 만들어 슬롯(`panelEndSlot`)으로 넘기는 요소라 prop으로는 이 값이 닿지 않는다.
 * 기본값 `false`는 카드가 없는 화면(공유 페이지 등)에서 채움을 유지한다.
 */
const ChartSignupCtaContext = createContext(false);

export const ChartSignupCtaProvider = ChartSignupCtaContext.Provider;

export function useChartSignupCtaShown(): boolean {
    return useContext(ChartSignupCtaContext);
}
