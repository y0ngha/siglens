'use client';

import { createContext, useContext } from 'react';
import type { ChartAlertLevel } from '@/entities/mail-alert/lib/chartPriceAlert';

const NO_LEVELS: readonly ChartAlertLevel[] = [];

const ChartAlertLevelsContext =
    createContext<readonly ChartAlertLevel[]>(NO_LEVELS);

/**
 * 결론 카드가 보여 주는 가격대를 다음 행동 줄(`ChartAnalysisNextActions`)의 "이 가격대 알림 받기"에 전한다. 그 줄은
 * `SymbolPageClient`가 만든 요소라 분석 값을 모르고, 데스크톱 패널과 모바일 시트(다른 트리)에 같은 요소가 놓이므로
 * `ChartContent`가 두 곳의 내용을 이 공급자로 감싼다.
 */
export const ChartAlertLevelsProvider = ChartAlertLevelsContext.Provider;

export function useChartAlertLevels(): readonly ChartAlertLevel[] {
    return useContext(ChartAlertLevelsContext);
}
